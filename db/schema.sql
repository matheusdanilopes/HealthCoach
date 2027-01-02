-- Schema consolidado do HealthCoach no Neon (equivalente às migrations 001–018 do Supabase,
-- mais as limpezas de db/migrations).
-- Agendamentos (pg_cron/pg_net/Vault) continuam no Supabase; ver README.

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  birth_date date,
  sex text CHECK (sex = ANY (ARRAY['male','female'])),
  height_cm numeric(5,1),
  current_weight numeric(5,2),
  activity_level text CHECK (activity_level = ANY (ARRAY['sedentary','light','moderate','active','very_active'])),
  tdee integer,
  target_calories integer,
  target_water_ml integer,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  target_protein_g numeric(5,1),
  custom_tmb integer
);

-- TMB informada manualmente no Perfil (NULL = calculada pela fórmula com o peso atual).
ALTER TABLE users ADD COLUMN IF NOT EXISTS custom_tmb integer;

-- Dias analisados pela projeção de peso do dashboard (NULL = padrão de 14).
ALTER TABLE users ADD COLUMN IF NOT EXISTS projection_days integer
  CHECK (projection_days BETWEEN 3 AND 90);

-- % do gasto do treino que volta para a meta do dia (NULL = 50% estimado, 100% medido).
ALTER TABLE users ADD COLUMN IF NOT EXISTS exercise_credit_estimated smallint
  CHECK (exercise_credit_estimated BETWEEN 0 AND 100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS exercise_credit_measured smallint
  CHECK (exercise_credit_measured BETWEEN 0 AND 100);

-- Participa do ranking entre usuários (opt-in; só nome curto, nível, XP e sequência).
ALTER TABLE users ADD COLUMN IF NOT EXISTS ranking_opt_in boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS users_ranking_opt_in_idx ON users (ranking_opt_in) WHERE ranking_opt_in;

CREATE TABLE IF NOT EXISTS food_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  food_name text NOT NULL,
  meal_type text NOT NULL CHECK (meal_type = ANY (ARRAY['breakfast','morning_snack','lunch','afternoon_snack','dinner','supper','pre_workout','post_workout','other','snack'])),
  calories integer NOT NULL CHECK (calories >= -5000 AND calories <= 5000),
  protein numeric(6,2) CHECK (protein >= 0),
  carbs numeric(6,2) CHECK (carbs >= 0),
  fat numeric(6,2) CHECK (fat >= 0),
  log_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz DEFAULT now(),
  hydration_ml integer NOT NULL DEFAULT 0 CHECK (hydration_ml >= 0 AND hydration_ml <= 5000),
  hydration_source text CHECK (hydration_source = ANY (ARRAY['meal','manual'])),
  hydration_confidence text CHECK (hydration_confidence = ANY (ARRAY['high','medium','low']))
);
-- Origem do gasto de um treino (calorias negativas): relógio/FC = 'measured';
-- IA/MET, passos etc. = 'estimated'; NULL = registro antigo (conta como estimado).
ALTER TABLE food_logs ADD COLUMN IF NOT EXISTS exercise_source text
  CHECK (exercise_source = ANY (ARRAY['measured','estimated']));
CREATE INDEX IF NOT EXISTS idx_food_logs_user_date ON food_logs (user_id, log_date);
CREATE INDEX IF NOT EXISTS idx_food_logs_hydration ON food_logs (user_id, log_date) WHERE hydration_ml > 0;

CREATE TABLE IF NOT EXISTS water_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_ml integer NOT NULL CHECK (amount_ml > 0 AND amount_ml <= 2000),
  log_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_water_logs_user_date ON water_logs (user_id, log_date);

-- Todo registro de peso fica aqui: registro rápido do dashboard e tela Pesagem
-- (um por dia, composição corporal é opcional).
CREATE TABLE IF NOT EXISTS body_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date date NOT NULL DEFAULT CURRENT_DATE,
  weight numeric(5,2) NOT NULL CHECK (weight > 0 AND weight < 500),
  muscle_mass numeric(5,2) CHECK (muscle_mass >= 0 AND muscle_mass < 200),
  body_fat numeric(5,2) CHECK (body_fat >= 0 AND body_fat <= 100),
  visceral_fat numeric(5,2) CHECK (visceral_fat >= 0 AND visceral_fat <= 30),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE (user_id, date)
);

CREATE TABLE IF NOT EXISTS body_measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date date NOT NULL DEFAULT CURRENT_DATE,
  waist numeric(6,2) CHECK (waist > 0 AND waist < 300),
  neck numeric(6,2) CONSTRAINT body_measurements_abdomen_check CHECK (neck > 0 AND neck < 300),
  hips numeric(6,2) CHECK (hips > 0 AND hips < 300),
  chest numeric(6,2) CHECK (chest > 0 AND chest < 300),
  right_arm numeric(6,2) CHECK (right_arm > 0 AND right_arm < 150),
  left_arm numeric(6,2) CHECK (left_arm > 0 AND left_arm < 150),
  right_thigh numeric(6,2) CHECK (right_thigh > 0 AND right_thigh < 150),
  left_thigh numeric(6,2) CHECK (left_thigh > 0 AND left_thigh < 150),
  right_calf numeric(6,2) CHECK (right_calf > 0 AND right_calf < 100),
  left_calf numeric(6,2) CHECK (left_calf > 0 AND left_calf < 100),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE (user_id, date)
);

CREATE TABLE IF NOT EXISTS meal_prep_recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  meal_count integer NOT NULL DEFAULT 10,
  goal text NOT NULL DEFAULT 'emagrecimento',
  budget text NOT NULL DEFAULT 'economico',
  plan_label text DEFAULT 'A',
  avg_calories integer,
  avg_protein integer,
  avg_carbs integer,
  avg_fat integer,
  estimated_cost numeric(10,2),
  cost_per_meal numeric(10,2),
  ingredients jsonb NOT NULL DEFAULT '[]'::jsonb,
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  shopping_list jsonb NOT NULL DEFAULT '[]'::jsonb,
  ai_explanation text,
  is_favorite boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(),
  porcoes integer,
  tempo_preparo_min integer,
  tempo_cozimento_min integer,
  meals jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS meal_prep_recipes_user_idx ON meal_prep_recipes (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hydration boolean NOT NULL DEFAULT true,
  meals boolean NOT NULL DEFAULT true,
  workouts boolean NOT NULL DEFAULT true,
  goals boolean NOT NULL DEFAULT true,
  quiet_start integer NOT NULL DEFAULT 22,
  quiet_end integer NOT NULL DEFAULT 7,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category = ANY (ARRAY['hydration','meal','workout','insight','goal','system','test'])),
  title text NOT NULL,
  body text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  opened_at timestamptz,
  status text NOT NULL DEFAULT 'sent' CHECK (status = ANY (ARRAY['sent','failed','expired','retrying'])),
  error_msg text,
  ref text
);
CREATE INDEX IF NOT EXISTS idx_notification_logs_user_sent ON notification_logs (user_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_notification_logs_status ON notification_logs (status) WHERE status = ANY (ARRAY['failed','retrying']);
CREATE INDEX IF NOT EXISTS idx_notification_logs_user_ref ON notification_logs (user_id, ref, sent_at DESC) WHERE ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS telegram_links (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  chat_id bigint UNIQUE,
  username text,
  linked_at timestamptz,
  link_token text UNIQUE,
  link_token_expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS telegram_messages (
  chat_id bigint NOT NULL,
  message_id integer NOT NULL,
  kind text NOT NULL,
  delete_after timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_telegram_messages_due ON telegram_messages (delete_after);

CREATE TABLE IF NOT EXISTS training_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  experience text NOT NULL DEFAULT 'iniciante' CHECK (experience = ANY (ARRAY['iniciante','intermediario','avancado'])),
  days_per_week integer NOT NULL DEFAULT 3 CHECK (days_per_week >= 2 AND days_per_week <= 6),
  session_minutes integer NOT NULL DEFAULT 50 CHECK (session_minutes >= 20 AND session_minutes <= 120),
  home_equipment text[] NOT NULL DEFAULT '{}'::text[],
  limitations text,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workout_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  goal text NOT NULL,
  location text NOT NULL CHECK (location = ANY (ARRAY['casa','academia'])),
  days_per_week integer NOT NULL,
  session_minutes integer NOT NULL,
  overview text,
  schedule text,
  progression text,
  safety jsonb NOT NULL DEFAULT '[]'::jsonb,
  days jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workout_plans_user_idx ON workout_plans (user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS workout_plans_one_active_idx ON workout_plans (user_id) WHERE is_active;

CREATE TABLE IF NOT EXISTS workout_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES workout_plans(id) ON DELETE SET NULL,
  day_label text NOT NULL,
  session_date date NOT NULL,
  duration_min integer CHECK (duration_min >= 1 AND duration_min <= 300),
  rpe integer CHECK (rpe >= 1 AND rpe <= 10),
  calories integer,
  food_log_id uuid REFERENCES food_logs(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workout_sessions_user_idx ON workout_sessions (user_id, session_date DESC);

CREATE TABLE IF NOT EXISTS workout_sets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_key text NOT NULL,
  exercise_name text NOT NULL,
  exercise_order integer NOT NULL DEFAULT 0,
  set_number integer NOT NULL CHECK (set_number >= 1 AND set_number <= 20),
  reps integer CHECK (reps >= 0 AND reps <= 200),
  seconds integer CHECK (seconds >= 0 AND seconds <= 3600),
  load_kg numeric(6,2) CHECK (load_kg >= 0 AND load_kg <= 1000),
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workout_sets_session_idx ON workout_sets (session_id);
CREATE INDEX IF NOT EXISTS workout_sets_user_exercise_idx ON workout_sets (user_id, exercise_key, created_at DESC);

-- Chat do Coach. Gravado para que a resposta não se perca quando a conexão cai
-- (o app a busca aqui), e para registrar como cada resposta foi produzida.
-- meta: { "provider": "gemini", "model": "...", "rounds": 2, "durationMs": 8200,
--         "usage": { "input": 9100, "output": 420, "thinking": 800 },
--         "tools": [{ "name": "log_food", "args": {...}, "result": "...", "ms": 40 }],
--         "intent": "food_logging", "fallback": "follow_up" }
-- rating: 👍 (1) / 👎 (-1) dado pelo usuário no chat, com comentário opcional.
CREATE TABLE IF NOT EXISTS chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL,
  role text NOT NULL CHECK (role = ANY (ARRAY['user','assistant'])),
  content text NOT NULL,
  food_log_id uuid REFERENCES food_logs(id) ON DELETE SET NULL,
  meta jsonb,
  rating smallint CHECK (rating IN (-1, 1)),
  rating_comment text,
  rated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_conversation_idx ON chat_messages (user_id, conversation_id, created_at);
-- Busca dos 👎 para revisar respostas ruins.
CREATE INDEX IF NOT EXISTS chat_messages_rated_idx ON chat_messages (rated_at DESC) WHERE rating IS NOT NULL;

-- Resumo diário para análise (IA, SQL ad hoc). Ver db/migrations/002_daily_summary.sql.

CREATE OR REPLACE VIEW daily_summary AS
WITH days AS (
  SELECT user_id, log_date AS date FROM food_logs
  UNION SELECT user_id, log_date FROM water_logs
  UNION SELECT user_id, date FROM body_metrics
  UNION SELECT user_id, session_date FROM workout_sessions
),
food AS (
  SELECT user_id, log_date AS date,
    SUM(calories)     FILTER (WHERE calories > 0)  AS kcal_consumed,
    SUM(protein)      FILTER (WHERE calories > 0)  AS protein_g,
    SUM(carbs)        FILTER (WHERE calories > 0)  AS carbs_g,
    SUM(fat)          FILTER (WHERE calories > 0)  AS fat_g,
    COUNT(*)          FILTER (WHERE calories > 0)  AS food_entries,
    COUNT(DISTINCT meal_type) FILTER (WHERE calories > 0) AS meals,
    -SUM(calories)    FILTER (WHERE calories < 0)  AS kcal_burned,
    SUM(hydration_ml) FILTER (WHERE calories >= 0) AS water_from_food_ml
  FROM food_logs
  GROUP BY user_id, log_date
),
water AS (
  SELECT user_id, log_date AS date, SUM(amount_ml) AS water_manual_ml
  FROM water_logs
  GROUP BY user_id, log_date
),
training AS (
  SELECT user_id, session_date AS date,
    COUNT(*)                AS workout_sessions,
    SUM(duration_min)       AS workout_minutes,
    ROUND(AVG(rpe), 1)      AS workout_avg_rpe
  FROM workout_sessions
  GROUP BY user_id, session_date
)
SELECT
  d.user_id,
  d.date,
  COALESCE(f.kcal_consumed, 0)::int                                AS kcal_consumed,
  ROUND(COALESCE(f.protein_g, 0), 1)                               AS protein_g,
  ROUND(COALESCE(f.carbs_g, 0), 1)                                 AS carbs_g,
  ROUND(COALESCE(f.fat_g, 0), 1)                                   AS fat_g,
  COALESCE(f.food_entries, 0)::int                                 AS food_entries,
  COALESCE(f.meals, 0)::int                                        AS meals,
  COALESCE(f.kcal_burned, 0)::int                                  AS kcal_burned,
  (COALESCE(f.kcal_consumed, 0) - COALESCE(f.kcal_burned, 0))::int AS kcal_net,
  (COALESCE(w.water_manual_ml, 0) + COALESCE(f.water_from_food_ml, 0))::int AS water_ml,
  COALESCE(w.water_manual_ml, 0)::int                              AS water_manual_ml,
  COALESCE(f.water_from_food_ml, 0)::int                           AS water_from_food_ml,
  COALESCE(t.workout_sessions, 0)::int                             AS workout_sessions,
  t.workout_minutes::int                                           AS workout_minutes,
  t.workout_avg_rpe,
  b.weight                                                         AS weight_kg,
  b.body_fat                                                       AS body_fat_pct,
  b.muscle_mass                                                    AS muscle_mass_kg,
  b.visceral_fat,
  u.target_calories,
  u.target_protein_g,
  u.target_water_ml
FROM days d
JOIN users u          ON u.id = d.user_id
LEFT JOIN food f      ON f.user_id = d.user_id AND f.date = d.date
LEFT JOIN water w     ON w.user_id = d.user_id AND w.date = d.date
LEFT JOIN training t  ON t.user_id = d.user_id AND t.date = d.date
LEFT JOIN body_metrics b ON b.user_id = d.user_id AND b.date = d.date;

COMMENT ON VIEW daily_summary IS
  'Uma linha por usuário e dia (data no fuso de Brasília) com qualquer registro. Ponto de partida para análises.';
COMMENT ON COLUMN daily_summary.kcal_consumed IS 'kcal ingeridas (food_logs com calories > 0)';
COMMENT ON COLUMN daily_summary.kcal_burned IS 'kcal gastas em treino, positivo (food_logs com calories < 0)';
COMMENT ON COLUMN daily_summary.kcal_net IS 'kcal_consumed - kcal_burned';
COMMENT ON COLUMN daily_summary.meals IS 'Refeições distintas (meal_type) com comida registrada';
COMMENT ON COLUMN daily_summary.water_ml IS 'Água total: water_manual_ml + water_from_food_ml';
COMMENT ON COLUMN daily_summary.water_manual_ml IS 'Água registrada manualmente (water_logs)';
COMMENT ON COLUMN daily_summary.water_from_food_ml IS 'Água de bebidas/refeições (food_logs.hydration_ml)';
COMMENT ON COLUMN daily_summary.workout_sessions IS 'Treinos registrados pelo Treinos IA (workout_sessions)';
COMMENT ON COLUMN daily_summary.weight_kg IS 'Peso do dia (body_metrics), NULL se não pesou';
COMMENT ON COLUMN daily_summary.target_calories IS 'Meta ATUAL do usuário (não histórica)';
COMMENT ON COLUMN daily_summary.target_protein_g IS 'Meta ATUAL do usuário (não histórica)';
COMMENT ON COLUMN daily_summary.target_water_ml IS 'Meta ATUAL do usuário (não histórica)';

-- Convenções das tabelas de origem, para quem consulta direto.
COMMENT ON COLUMN food_logs.calories IS 'kcal. Positivo = comida, NEGATIVO = treino (gasto calórico)';
COMMENT ON COLUMN food_logs.hydration_ml IS 'Água contida na bebida/refeição, soma com water_logs para a água do dia';
COMMENT ON COLUMN food_logs.log_date IS 'Data no fuso de Brasília';
COMMENT ON TABLE body_metrics IS 'Todo registro de peso (dashboard e Pesagem), um por dia, composição corporal opcional';

-- ── Hábitos (db/migrations/006_habits.sql) ──

ALTER TABLE food_logs ADD COLUMN IF NOT EXISTS fiber numeric(6,2) CHECK (fiber >= 0);
ALTER TABLE food_logs ADD COLUMN IF NOT EXISTS food_group text
  CHECK (food_group = ANY (ARRAY['vegetable','fruit','protein','legume','grain','dairy','fat','sweet','drink','mixed','other']));
ALTER TABLE food_logs ADD COLUMN IF NOT EXISTS ultra_processed boolean;

ALTER TABLE users ADD COLUMN IF NOT EXISTS target_weight numeric(5,2)
  CHECK (target_weight > 0 AND target_weight < 500);
ALTER TABLE users ADD COLUMN IF NOT EXISTS motivation text CHECK (char_length(motivation) <= 160);

-- Refeições favoritas: repetidas em um toque. items = lista de alimentos com macros.
CREATE TABLE IF NOT EXISTS favorite_meals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  meal_type text NOT NULL,
  items jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS favorite_meals_user_idx ON favorite_meals (user_id, created_at DESC);

-- Check-in opcional depois de registrar: um por refeição do dia.
CREATE TABLE IF NOT EXISTS meal_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date date NOT NULL,
  meal_type text NOT NULL,
  hunger smallint CHECK (hunger BETWEEN 1 AND 3),   -- antes: 1 pouca, 2 média, 3 muita
  satiety smallint CHECK (satiety BETWEEN 1 AND 3), -- depois: 1 ainda com fome, 2 satisfeito, 3 cheio demais
  mood text CHECK (mood = ANY (ARRAY['calm','happy','tired','bored','anxious','stressed','sad'])),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, log_date, meal_type)
);

-- Foto enviada ao bot: análise à espera de confirmação.
CREATE TABLE IF NOT EXISTS telegram_pending_meals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  meal_type text NOT NULL,
  log_date date NOT NULL,
  items jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Chave pessoal do Atalho do iPhone. Só o hash é guardado.
CREATE TABLE IF NOT EXISTS health_sync_tokens (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);

COMMENT ON COLUMN food_logs.fiber IS 'Fibras em gramas. NULL = desconhecido';
COMMENT ON COLUMN food_logs.food_group IS 'Grupo principal do alimento. NULL = desconhecido';
COMMENT ON COLUMN food_logs.ultra_processed IS 'Ultraprocessado (NOVA 4). NULL = desconhecido';

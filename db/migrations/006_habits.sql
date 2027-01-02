-- Qualidade da refeição, favoritas, meta de peso, check-in de fome/emoção,
-- foto pelo Telegram e sincronização com o Apple Health (Atalhos).
--  • food_logs.fiber / food_group / ultra_processed: NULL = desconhecido
--    (registros antigos e manuais). O feedback só comenta o que é conhecido.
--  • users.target_weight / motivation: meta de peso e motivo pessoal, opcionais.
-- Rode ANTES do deploy do código que usa essas colunas. Idempotente.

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

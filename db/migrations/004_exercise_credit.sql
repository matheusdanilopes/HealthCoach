-- Crédito do treino no saldo do dia (Perfil → "Treinos na meta").
--  • food_logs.exercise_source: origem do gasto de um treino (calorias negativas):
--    'measured' = kcal do relógio ou FC média; 'estimated' = IA/MET, passos etc.
--    NULL = registros antigos, contados como estimados.
--  • users.exercise_credit_estimated / exercise_credit_measured: % do gasto que
--    volta para a meta. NULL = padrão (50% estimado, 100% medido).
-- Rode ANTES do deploy do código que usa essas colunas. Idempotente.

ALTER TABLE food_logs ADD COLUMN IF NOT EXISTS exercise_source text
  CHECK (exercise_source = ANY (ARRAY['measured','estimated']));

ALTER TABLE users ADD COLUMN IF NOT EXISTS exercise_credit_estimated smallint
  CHECK (exercise_credit_estimated BETWEEN 0 AND 100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS exercise_credit_measured smallint
  CHECK (exercise_credit_measured BETWEEN 0 AND 100);

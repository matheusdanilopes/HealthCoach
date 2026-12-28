-- Avaliação da Nina para cada alimento registrado (Diário e aviso ao salvar).
--  • food_logs.review_rating: selo do alimento — 'good' (boa escolha), 'ok'
--    ou 'attention' (atenção). NULL = ainda não avaliado.
--  • food_logs.review_note: frase da Nina sobre a refeição, gravada só no último
--    alimento de cada registro.
-- Pode rodar antes ou depois do deploy: sem as colunas a avaliação fica
-- desligada (e não gasta IA). Idempotente.

ALTER TABLE food_logs ADD COLUMN IF NOT EXISTS review_rating text
  CHECK (review_rating = ANY (ARRAY['good','ok','attention']));
ALTER TABLE food_logs ADD COLUMN IF NOT EXISTS review_note text;

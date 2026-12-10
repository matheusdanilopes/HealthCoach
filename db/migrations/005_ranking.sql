-- Ranking entre usuários por XP total (tela Ranking e card no Dashboard).
--  • users.ranking_opt_in: o usuário escolheu aparecer no ranking (padrão: não).
--    Só nome curto, nível, XP e sequência são exibidos — nunca peso ou dieta.
-- Rode ANTES do deploy do código que usa essa coluna. Idempotente.

ALTER TABLE users ADD COLUMN IF NOT EXISTS ranking_opt_in boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS users_ranking_opt_in_idx ON users (ranking_opt_in) WHERE ranking_opt_in;

-- Integração externa (API /api/deals). Só adiciona colunas e tabela: não apaga nem altera dado existente.
-- Antes de aplicar, confirme que as colunas ainda não existem:
--   wrangler d1 execute flowcrm --remote --command "PRAGMA table_info(deals)"
ALTER TABLE deals ADD COLUMN segmento TEXT;
ALTER TABLE deals ADD COLUMN porta1 TEXT;
ALTER TABLE deals ADD COLUMN porta2 TEXT;
ALTER TABLE deals ADD COLUMN porta3 TEXT;
ALTER TABLE deals ADD COLUMN proximo_passo TEXT;
ALTER TABLE deals ADD COLUMN data_followup TEXT;

CREATE TABLE IF NOT EXISTS deal_notas (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  criado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_deal_notas_deal ON deal_notas (deal_id, criado_em);

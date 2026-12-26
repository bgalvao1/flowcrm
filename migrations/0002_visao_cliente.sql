-- Visão cliente enxuta. Só adiciona colunas (não apaga nem altera dado existente).
-- Clientes sem status_acesso (NULL) mantêm exatamente o comportamento atual.
-- Antes de aplicar, confirme que as colunas ainda não existem:
--   npx wrangler d1 execute flowcrm --remote --command "PRAGMA table_info(crm_leads)"
--   npx wrangler d1 execute flowcrm --remote --command "PRAGMA table_info(crm_empresas)"
ALTER TABLE crm_leads ADD COLUMN origem TEXT;
ALTER TABLE crm_leads ADD COLUMN proximo_passo TEXT;
ALTER TABLE crm_empresas ADD COLUMN status_acesso TEXT;
ALTER TABLE crm_empresas ADD COLUMN preco_mensal INTEGER;
ALTER TABLE crm_empresas ADD COLUMN data_inicio TEXT;
ALTER TABLE crm_empresas ADD COLUMN data_fim TEXT;

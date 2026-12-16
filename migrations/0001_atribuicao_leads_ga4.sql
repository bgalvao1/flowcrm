-- Atribuição de origem do lead (UTM / click IDs / GA4) e retorno de conversão ao GA4.
-- Só adiciona colunas (nenhum dado existente é alterado).
-- Aplicar ANTES de publicar o Worker que lê estas colunas:
--   npx wrangler d1 migrations apply flowcrm --remote

ALTER TABLE crm_leads ADD COLUMN origem TEXT;            -- 'site', 'manual', 'cal'...
ALTER TABLE crm_leads ADD COLUMN utm_source TEXT;
ALTER TABLE crm_leads ADD COLUMN utm_medium TEXT;
ALTER TABLE crm_leads ADD COLUMN utm_campaign TEXT;
ALTER TABLE crm_leads ADD COLUMN utm_term TEXT;
ALTER TABLE crm_leads ADD COLUMN utm_content TEXT;
ALTER TABLE crm_leads ADD COLUMN gclid TEXT;
ALTER TABLE crm_leads ADD COLUMN gbraid TEXT;
ALTER TABLE crm_leads ADD COLUMN wbraid TEXT;
ALTER TABLE crm_leads ADD COLUMN fbclid TEXT;
ALTER TABLE crm_leads ADD COLUMN ga_client_id TEXT;
ALTER TABLE crm_leads ADD COLUMN ga_session_id TEXT;
ALTER TABLE crm_leads ADD COLUMN landing_page TEXT;
ALTER TABLE crm_leads ADD COLUMN referrer TEXT;
ALTER TABLE crm_leads ADD COLUMN primeiro_toque TEXT;    -- JSON com a 1ª origem conhecida
ALTER TABLE crm_leads ADD COLUMN conversao_ga4_em TEXT;  -- quando a venda foi enviada ao GA4
ALTER TABLE crm_leads ADD COLUMN conversao_ga4_status TEXT;

ALTER TABLE crm_empresas ADD COLUMN ga4_api_secret TEXT;   -- segredo do Measurement Protocol (nunca volta ao navegador)
ALTER TABLE crm_empresas ADD COLUMN lead_form_token TEXT;  -- chave pública usada pelo formulário do site
ALTER TABLE crm_empresas ADD COLUMN lead_form_origens TEXT; -- domínios autorizados, separados por vírgula

CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_empresas_lead_form_token ON crm_empresas(lead_form_token);
CREATE INDEX IF NOT EXISTS idx_crm_leads_conversao_pendente ON crm_leads(empresa_id, etapa, conversao_ga4_em);

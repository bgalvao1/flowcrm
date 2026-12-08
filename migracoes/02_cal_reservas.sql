-- Liga cada agendamento do Cal.com (uid) ao evento, cliente e negócio criados no CRM.
-- Não entra na API genérica (/api/q): só o webhook do Worker usa esta tabela.
CREATE TABLE IF NOT EXISTS "cal_reservas" (
  "uid" TEXT PRIMARY KEY,
  "evento_id" TEXT NOT NULL,
  "cliente_id" TEXT,
  "deal_id" TEXT,
  "criado_em" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("evento_id") REFERENCES "eventos"("id") ON DELETE CASCADE,
  FOREIGN KEY ("cliente_id") REFERENCES "clientes"("id") ON DELETE SET NULL,
  FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "idx_cal_reservas_evento" ON "cal_reservas" ("evento_id");

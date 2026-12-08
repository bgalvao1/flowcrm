// Regras de acesso por tabela. Substituem as políticas RLS do Supabase.
//   admin    -> tabelas do CRM da agência (is_admin() no Supabase)
//   tenant   -> tabelas isoladas por empresa_id (empresa_id = empresa_id_atual())
//   crm_empresas -> admin lê/escreve tudo; empresa lê só o próprio cadastro
// Tabelas fora destas listas (usuarios, password_reset_tokens, nipponflex_*, leads_crm)
// NUNCA ficam acessíveis pela API genérica.
import { TABELAS } from './schema.js'

const SO_ADMIN = new Set([
  'alertas', 'auditoria_exportacoes', 'campanhas_reativacao', 'cliente_leads', 'clientes',
  'colaborador_projetos', 'colaboradores', 'conteudo', 'deals', 'entregas', 'eventos',
  'google_calendar_config', 'indicacoes', 'knowledge_base', 'lancamentos', 'livraria_pedidos',
  'mensagens', 'metas', 'mrr_historico', 'onboarding', 'onboarding_steps', 'projetos',
  'propostas', 'recorrencias', 'relatorios', 'saas_pagamentos', 'servicos_preco', 'tarefas',
  'tarefas_agenda', 'timesheet',
])

const POR_EMPRESA = new Set(['crm_leads', 'crm_eventos', 'crm_tarefas', 'crm_empresas_google_calendar'])

// Colunas que nunca saem da API (o legado guardava senha em texto aqui)
export const OCULTAS = {
  crm_empresas: ['senha'],
}

// Retorna null (negado) ou { coluna, valor } com o filtro obrigatório (ou {} sem filtro).
export function acesso(tabela, op, user) {
  if (!TABELAS[tabela] || !user) return null
  if (POR_EMPRESA.has(tabela)) {
    return user.empresa_id ? { coluna: 'empresa_id', valor: user.empresa_id } : null
  }
  if (tabela === 'crm_empresas') {
    if (user.papel === 'admin') return {}
    if (user.papel === 'empresa' && user.empresa_id && op === 'select') return { coluna: 'id', valor: user.empresa_id }
    return null
  }
  if (SO_ADMIN.has(tabela) && user.papel === 'admin') return {}
  return null
}

export function colunasVisiveis(tabela) {
  const ocultas = OCULTAS[tabela] || []
  return Object.keys(TABELAS[tabela]).filter(c => !ocultas.includes(c))
}

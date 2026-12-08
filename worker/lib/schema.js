// GERADO por gerar_schema_js.py - não editar à mão.
export const TABELAS = {
 "alertas": {
  "id": "text",
  "titulo": "text",
  "tipo": "text",
  "descricao": "text",
  "resolvido": "bool",
  "colaborador_id": "text",
  "cliente_id": "text",
  "criado_em": "text"
 },
 "auditoria_exportacoes": {
  "id": "text",
  "usuario_email": "text",
  "tipo_exportacao": "text",
  "registros_afetados": "num",
  "finalidade": "text",
  "ip_origem": "text",
  "dados_exportados": "json",
  "criado_em": "text"
 },
 "campanhas_reativacao": {
  "id": "text",
  "nome": "text",
  "dias_inativo": "num",
  "mensagem_ia": "text",
  "status": "text",
  "criado_em": "text"
 },
 "cliente_leads": {
  "id": "text",
  "cliente_id": "text",
  "nome": "text",
  "empresa": "text",
  "whatsapp": "text",
  "email": "text",
  "servico": "text",
  "valor": "num",
  "etapa": "text",
  "observacao": "text",
  "criado_em": "text",
  "atualizado_em": "text"
 },
 "clientes": {
  "id": "text",
  "nome": "text",
  "empresa": "text",
  "segmento": "text",
  "contato": "text",
  "whatsapp": "text",
  "email": "text",
  "status": "text",
  "mrr": "num",
  "cor": "text",
  "iniciais": "text",
  "criado_em": "text",
  "atualizado_em": "text",
  "instagram": "text",
  "google_maps": "text",
  "website": "text",
  "social_media": "text",
  "meta_ads": "text",
  "google_ads": "text",
  "nicho": "text",
  "cidade": "text",
  "estado": "text",
  "icp": "num",
  "status_comercial": "text",
  "observacoes": "text",
  "cnpj": "text",
  "canal_vendas": "text",
  "saas_ativo": "bool",
  "saas_trial_inicio": "text",
  "saas_trial_fim": "text",
  "saas_mensalidade": "num",
  "saas_status": "text",
  "saas_pix_chave": "text",
  "saas_ultimo_pagamento": "text",
  "saas_proximo_vencimento": "text",
  "saas_senha": "text"
 },
 "colaborador_projetos": {
  "id": "text",
  "colaborador_id": "text",
  "projeto_id": "text",
  "criado_em": "text"
 },
 "colaboradores": {
  "id": "text",
  "nome": "text",
  "email": "text",
  "cargo": "text",
  "avatar_iniciais": "text",
  "avatar_cor": "text",
  "ativo": "bool",
  "criado_em": "text",
  "portal_email": "text",
  "portal_senha_hash": "text",
  "tipo": "text"
 },
 "conteudo": {
  "id": "text",
  "cliente_id": "text",
  "titulo": "text",
  "tipo": "text",
  "plataforma": "text",
  "status": "text",
  "data_publicacao": "text",
  "descricao": "text",
  "link": "text",
  "criado_em": "text"
 },
 "crm_empresas": {
  "id": "text",
  "nome": "text",
  "email": "text",
  "senha": "text",
  "plano": "text",
  "valor": "num",
  "status": "text",
  "vencimento": "text",
  "criado_em": "text",
  "gtm_container_id": "text",
  "ga4_measurement_id": "text",
  "calendly_url": "text"
 },
 "crm_empresas_google_calendar": {
  "id": "text",
  "empresa_id": "text",
  "access_token": "text",
  "refresh_token": "text",
  "expires_at": "text",
  "sync_ativo": "bool",
  "ultimo_sync": "text",
  "criado_em": "text"
 },
 "crm_eventos": {
  "id": "text",
  "empresa_id": "text",
  "lead_id": "text",
  "titulo": "text",
  "descricao": "text",
  "inicio": "text",
  "fim": "text",
  "tipo": "text",
  "criado_em": "text"
 },
 "crm_leads": {
  "id": "text",
  "empresa_id": "text",
  "nome": "text",
  "empresa": "text",
  "whatsapp": "text",
  "email": "text",
  "cargo": "text",
  "servico": "text",
  "valor": "num",
  "etapa": "text",
  "temperatura": "text",
  "ultimo_contato": "text",
  "proximo_followup": "text",
  "observacao": "text",
  "criado_em": "text",
  "atualizado_em": "text"
 },
 "crm_tarefas": {
  "id": "text",
  "empresa_id": "text",
  "lead_id": "text",
  "titulo": "text",
  "descricao": "text",
  "prioridade": "text",
  "concluida": "bool",
  "data_limite": "text",
  "criado_em": "text"
 },
 "deals": {
  "id": "text",
  "cliente_id": "text",
  "nome": "text",
  "empresa": "text",
  "servico": "text",
  "etapa": "text",
  "valor": "num",
  "tag": "text",
  "tag_label": "text",
  "responsavel": "text",
  "criado_em": "text",
  "atualizado_em": "text"
 },
 "entregas": {
  "id": "text",
  "projeto_id": "text",
  "titulo": "text",
  "descricao": "text",
  "status": "text",
  "data_envio": "text",
  "data_aprovacao": "text",
  "criado_em": "text"
 },
 "eventos": {
  "id": "text",
  "titulo": "text",
  "tipo": "text",
  "data": "text",
  "horario": "text",
  "cliente_id": "text",
  "participantes": "json",
  "descricao": "text",
  "status": "text",
  "criado_em": "text"
 },
 "google_calendar_config": {
  "id": "text",
  "access_token": "text",
  "refresh_token": "text",
  "calendar_id": "text",
  "sync_ativo": "bool",
  "ultimo_sync": "text",
  "criado_em": "text",
  "expires_at": "text"
 },
 "indicacoes": {
  "id": "text",
  "cliente_indicador_id": "text",
  "cliente_indicado_id": "text",
  "nome_indicado": "text",
  "status": "text",
  "comissao_pct": "num",
  "comissao_valor": "num",
  "observacao": "text",
  "criado_em": "text"
 },
 "knowledge_base": {
  "id": "text",
  "titulo": "text",
  "conteudo": "text",
  "categoria": "text",
  "tags": "json",
  "criado_em": "text",
  "atualizado_em": "text"
 },
 "lancamentos": {
  "id": "text",
  "cliente_id": "text",
  "descricao": "text",
  "tipo": "text",
  "valor": "num",
  "status": "text",
  "data_lancamento": "text",
  "criado_em": "text",
  "ano": "num",
  "mes": "num",
  "categoria": "text",
  "subcategoria": "text",
  "data_vencimento": "text",
  "pago": "bool"
 },
 "leads_crm": {
  "id": "text",
  "empresa_id": "text",
  "nome": "text",
  "empresa": "text",
  "whatsapp": "text",
  "email": "text",
  "cargo": "text",
  "servico": "text",
  "valor": "num",
  "etapa": "text",
  "temperatura": "text",
  "ultimo_contato": "text",
  "proximo_followup": "text",
  "observacao": "text",
  "criado_em": "text",
  "atualizado_em": "text"
 },
 "livraria_pedidos": {
  "id": "text",
  "livro_titulo": "text",
  "livro_autor": "text",
  "livro_preco": "num",
  "status": "text",
  "cliente_nome": "text",
  "cliente_whatsapp": "text",
  "observacao": "text",
  "criado_em": "text",
  "atualizado_em": "text"
 },
 "mensagens": {
  "id": "text",
  "cliente_id": "text",
  "remetente": "text",
  "nome_remetente": "text",
  "texto": "text",
  "lida": "bool",
  "criado_em": "text"
 },
 "metas": {
  "id": "text",
  "titulo": "text",
  "descricao": "text",
  "tipo": "text",
  "valor_meta": "num",
  "valor_atual": "num",
  "unidade": "text",
  "data_inicio": "text",
  "data_fim": "text",
  "status": "text",
  "colaborador_id": "text",
  "criado_em": "text"
 },
 "mrr_historico": {
  "id": "text",
  "mes": "num",
  "ano": "num",
  "valor": "num",
  "criado_em": "text"
 },
 "nipponflex_clientes": {
  "id": "text",
  "distribuidor_id": "text",
  "nome": "text",
  "produto": "text",
  "data_compra": "text",
  "data_troca_refil": "text",
  "cidade": "text",
  "bairro": "text",
  "whatsapp": "text",
  "entrou_equipe": "bool",
  "anotacoes": "text",
  "criado_em": "text",
  "atualizado_em": "text"
 },
 "nipponflex_distribuidores": {
  "id": "text",
  "nome": "text",
  "email": "text",
  "senha": "text",
  "cidade": "text",
  "ativo": "bool",
  "criado_em": "text",
  "auth_user_id": "text",
  "auth_email": "text"
 },
 "onboarding": {
  "id": "text",
  "cliente_id": "text",
  "titulo": "text",
  "status": "text",
  "criado_em": "text"
 },
 "onboarding_steps": {
  "id": "text",
  "onboarding_id": "text",
  "titulo": "text",
  "descricao": "text",
  "responsavel": "text",
  "concluido": "bool",
  "ordem": "num",
  "criado_em": "text"
 },
 "password_reset_tokens": {
  "id": "text",
  "email": "text",
  "tabela": "text",
  "token": "text",
  "usado": "bool",
  "expira_em": "text",
  "criado_em": "text"
 },
 "projetos": {
  "id": "text",
  "cliente_id": "text",
  "nome": "text",
  "servico": "text",
  "etapa": "text",
  "progresso": "num",
  "responsavel": "text",
  "responsavel2": "text",
  "prazo": "text",
  "prazo_status": "text",
  "tag": "text",
  "tag_label": "text",
  "criado_em": "text",
  "atualizado_em": "text"
 },
 "propostas": {
  "id": "text",
  "cliente_id": "text",
  "cliente_nome": "text",
  "segmento": "text",
  "servicos": "json",
  "modelo_cobranca": "text",
  "prazo_entrega": "text",
  "valor_projeto": "num",
  "mensalidade": "num",
  "validade": "text",
  "conteudo": "text",
  "criado_em": "text"
 },
 "recorrencias": {
  "id": "text",
  "cliente_id": "text",
  "servico": "text",
  "valor": "num",
  "dia_vencimento": "num",
  "status": "text",
  "ativo": "bool",
  "criado_em": "text"
 },
 "relatorios": {
  "id": "text",
  "cliente_id": "text",
  "mes": "num",
  "ano": "num",
  "titulo": "text",
  "conteudo_ia": "text",
  "status": "text",
  "criado_em": "text"
 },
 "saas_pagamentos": {
  "id": "text",
  "cliente_id": "text",
  "valor": "num",
  "data_pagamento": "text",
  "mes_referencia": "text",
  "confirmado_por": "text",
  "observacao": "text",
  "criado_em": "text"
 },
 "servicos_preco": {
  "id": "text",
  "nome": "text",
  "categoria": "text",
  "horas_estimadas": "num",
  "custo_hora": "num",
  "margem_pct": "num",
  "preco_final": "num",
  "ativo": "bool",
  "criado_em": "text"
 },
 "tarefas": {
  "id": "text",
  "projeto_id": "text",
  "titulo": "text",
  "concluida": "bool",
  "ordem": "num",
  "criado_em": "text",
  "prazo": "text",
  "prioridade": "text"
 },
 "tarefas_agenda": {
  "id": "text",
  "titulo": "text",
  "descricao": "text",
  "backlog": "bool",
  "data": "text",
  "horario": "text",
  "prioridade": "text",
  "repetir": "text",
  "cliente_id": "text",
  "concluida": "bool",
  "criado_em": "text"
 },
 "timesheet": {
  "id": "text",
  "projeto_id": "text",
  "cliente_id": "text",
  "colaborador": "text",
  "descricao": "text",
  "horas": "num",
  "custo_hora": "num",
  "data_registro": "text",
  "criado_em": "text"
 }
}

// FKS[tabela][coluna] = tabela referenciada (coluna id)
export const FKS = {
 "alertas": {
  "cliente_id": "clientes",
  "colaborador_id": "colaboradores"
 },
 "cliente_leads": {
  "cliente_id": "clientes"
 },
 "colaborador_projetos": {
  "colaborador_id": "colaboradores",
  "projeto_id": "projetos"
 },
 "conteudo": {
  "cliente_id": "clientes"
 },
 "crm_empresas_google_calendar": {
  "empresa_id": "crm_empresas"
 },
 "crm_eventos": {
  "empresa_id": "crm_empresas",
  "lead_id": "crm_leads"
 },
 "crm_leads": {
  "empresa_id": "crm_empresas"
 },
 "crm_tarefas": {
  "empresa_id": "crm_empresas",
  "lead_id": "crm_leads"
 },
 "deals": {
  "cliente_id": "clientes"
 },
 "entregas": {
  "projeto_id": "projetos"
 },
 "eventos": {
  "cliente_id": "clientes"
 },
 "indicacoes": {
  "cliente_indicado_id": "clientes",
  "cliente_indicador_id": "clientes"
 },
 "lancamentos": {
  "cliente_id": "clientes"
 },
 "mensagens": {
  "cliente_id": "clientes"
 },
 "metas": {
  "colaborador_id": "colaboradores"
 },
 "nipponflex_clientes": {
  "distribuidor_id": "nipponflex_distribuidores"
 },
 "onboarding": {
  "cliente_id": "clientes"
 },
 "onboarding_steps": {
  "onboarding_id": "onboarding"
 },
 "projetos": {
  "cliente_id": "clientes"
 },
 "propostas": {
  "cliente_id": "clientes"
 },
 "recorrencias": {
  "cliente_id": "clientes"
 },
 "relatorios": {
  "cliente_id": "clientes"
 },
 "saas_pagamentos": {
  "cliente_id": "clientes"
 },
 "tarefas": {
  "projeto_id": "projetos"
 },
 "tarefas_agenda": {
  "cliente_id": "clientes"
 },
 "timesheet": {
  "cliente_id": "clientes",
  "projeto_id": "projetos"
 }
}

export const UNICOS = {
 "colaborador_projetos": [
  [
   "colaborador_id",
   "projeto_id"
  ]
 ],
 "crm_empresas": [
  [
   "email"
  ]
 ],
 "crm_empresas_google_calendar": [
  [
   "empresa_id"
  ]
 ],
 "mrr_historico": [
  [
   "mes",
   "ano"
  ]
 ],
 "nipponflex_distribuidores": [
  [
   "auth_user_id"
  ],
  [
   "email"
  ]
 ],
 "password_reset_tokens": [
  [
   "token"
  ]
 ]
}

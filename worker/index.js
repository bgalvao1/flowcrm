var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker/lib/crypto.js
var enc = new TextEncoder();
var dec = new TextDecoder();
function b64uEncode(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes))
    s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(b64uEncode, "b64uEncode");
function b64uDecode(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - str.length % 4) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++)
    out[i] = bin.charCodeAt(i);
  return out;
}
__name(b64uDecode, "b64uDecode");
function iguais(a, b) {
  const x = typeof a === "string" ? enc.encode(a) : a;
  const y = typeof b === "string" ? enc.encode(b) : b;
  if (x.length !== y.length)
    return false;
  let r = 0;
  for (let i = 0; i < x.length; i++)
    r |= x[i] ^ y[i];
  return r === 0;
}
__name(iguais, "iguais");
function tokenAleatorio(bytes = 32) {
  return b64uEncode(crypto.getRandomValues(new Uint8Array(bytes)));
}
__name(tokenAleatorio, "tokenAleatorio");
async function sha256Hex(texto) {
  const h = await crypto.subtle.digest("SHA-256", enc.encode(texto));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256Hex, "sha256Hex");
async function derivar(senha, salt, iteracoes2) {
  const chave = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: iteracoes2 },
    chave,
    256
  ));
}
__name(derivar, "derivar");
async function hashSenha(senha, iteracoes2 = 1e5) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const h = await derivar(senha, salt, iteracoes2);
  return `pbkdf2$sha256$${iteracoes2}$${b64uEncode(salt)}$${b64uEncode(h)}`;
}
__name(hashSenha, "hashSenha");
async function conferirSenha(senha, guardado) {
  if (!guardado || typeof guardado !== "string")
    return false;
  const p = guardado.split("$");
  if (p.length !== 5 || p[0] !== "pbkdf2" || p[1] !== "sha256")
    return false;
  const it = parseInt(p[2], 10);
  if (!Number.isFinite(it) || it < 1e3 || it > 1e5)
    return false;
  const h = await derivar(senha, b64uDecode(p[3]), it);
  return iguais(h, b64uDecode(p[4]));
}
__name(conferirSenha, "conferirSenha");
async function chaveHmac(segredo) {
  return crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
__name(chaveHmac, "chaveHmac");
async function assinarJwt(payload, segredo, validadeSeg) {
  const agora = Math.floor(Date.now() / 1e3);
  const corpo = { ...payload, iat: agora, exp: agora + validadeSeg };
  const cab = b64uEncode(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const pay = b64uEncode(enc.encode(JSON.stringify(corpo)));
  const sig = await crypto.subtle.sign("HMAC", await chaveHmac(segredo), enc.encode(`${cab}.${pay}`));
  return { token: `${cab}.${pay}.${b64uEncode(sig)}`, exp: corpo.exp, iat: corpo.iat };
}
__name(assinarJwt, "assinarJwt");
async function verificarJwt(token, segredo) {
  if (!token || typeof token !== "string")
    return null;
  const p = token.split(".");
  if (p.length !== 3)
    return null;
  try {
    const cab = JSON.parse(dec.decode(b64uDecode(p[0])));
    if (cab.alg !== "HS256")
      return null;
    const ok = await crypto.subtle.verify("HMAC", await chaveHmac(segredo), b64uDecode(p[2]), enc.encode(`${p[0]}.${p[1]}`));
    if (!ok)
      return null;
    const corpo = JSON.parse(dec.decode(b64uDecode(p[1])));
    if (!corpo.exp || corpo.exp < Math.floor(Date.now() / 1e3))
      return null;
    return corpo;
  } catch {
    return null;
  }
}
__name(verificarJwt, "verificarJwt");

// worker/lib/schema.js
var TABELAS = {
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
    "calendly_url": "text",
    "status_acesso": "text",
    "preco_mensal": "num",
    "data_inicio": "text",
    "data_fim": "text"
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
    "atualizado_em": "text",
    "origem": "text",
    "proximo_passo": "text"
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
};
var FKS = {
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
};

// worker/lib/policy.js
var SO_ADMIN = /* @__PURE__ */ new Set([
  "alertas",
  "auditoria_exportacoes",
  "campanhas_reativacao",
  "cliente_leads",
  "clientes",
  "colaborador_projetos",
  "colaboradores",
  "conteudo",
  "deals",
  "entregas",
  "eventos",
  "google_calendar_config",
  "indicacoes",
  "knowledge_base",
  "lancamentos",
  "livraria_pedidos",
  "mensagens",
  "metas",
  "mrr_historico",
  "onboarding",
  "onboarding_steps",
  "projetos",
  "propostas",
  "recorrencias",
  "relatorios",
  "saas_pagamentos",
  "servicos_preco",
  "tarefas",
  "tarefas_agenda",
  "timesheet"
]);
var POR_EMPRESA = /* @__PURE__ */ new Set(["crm_leads", "crm_eventos", "crm_tarefas", "crm_empresas_google_calendar"]);
var OCULTAS = {
  crm_empresas: ["senha"]
};
function acesso(tabela, op, user) {
  if (!TABELAS[tabela] || !user)
    return null;
  if (user.papel === "empresa" && user.status_acesso === "inativo") {
    // Cliente inativo: só lê o próprio cadastro (para a tela de continuidade). Nenhum dado operacional.
    return tabela === "crm_empresas" && op === "select" && user.empresa_id ? { coluna: "id", valor: user.empresa_id } : null;
  }
  if (POR_EMPRESA.has(tabela)) {
    return user.empresa_id ? { coluna: "empresa_id", valor: user.empresa_id } : null;
  }
  if (tabela === "crm_empresas") {
    if (user.papel === "admin")
      return {};
    if (user.papel === "empresa" && user.empresa_id && op === "select")
      return { coluna: "id", valor: user.empresa_id };
    return null;
  }
  if (tabela === "nipponflex_clientes") {
    if (user.papel === "admin") return {};
    if (user.papel === "nipponflex" && user.distribuidor_id) return { coluna: "distribuidor_id", valor: user.distribuidor_id };
    return null;
  }
  if (tabela === "nipponflex_distribuidores") {
    if (user.papel === "admin") return {};
    if (user.papel === "nipponflex" && user.distribuidor_id && op === "select") return { coluna: "id", valor: user.distribuidor_id };
    return null;
  }
  if (SO_ADMIN.has(tabela) && user.papel === "admin")
    return {};
  return null;
}
__name(acesso, "acesso");
function colunasVisiveis(tabela) {
  const ocultas = OCULTAS[tabela] || [];
  return Object.keys(TABELAS[tabela]).filter((c) => !ocultas.includes(c));
}
__name(colunasVisiveis, "colunasVisiveis");

// worker/lib/query.js
var LIMITE_PADRAO = 1e3;
var LIMITE_MAX = 5e3;
var BLOCO_IN = 80;
var ErroApi = class extends Error {
  constructor(message, code = "PGRST000", status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
};
__name(ErroApi, "ErroApi");
var OPS = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "LIKE", ilike: "LIKE" };
function paraBanco(tipo, v) {
  if (v === void 0)
    return null;
  if (v === null)
    return null;
  if (tipo === "bool")
    return v === true || v === 1 || v === "true" || v === "1" ? 1 : 0;
  if (tipo === "json")
    return typeof v === "string" ? v : JSON.stringify(v);
  if (typeof v === "boolean")
    return v ? 1 : 0;
  if (typeof v === "object")
    return JSON.stringify(v);
  return v;
}
__name(paraBanco, "paraBanco");
function doBanco(tipo, v) {
  if (v === null || v === void 0)
    return null;
  if (tipo === "bool")
    return v === 1 || v === true || v === "1";
  if (tipo === "json") {
    if (typeof v !== "string")
      return v;
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
}
__name(doBanco, "doBanco");
function linhaParaCliente(tabela, linha) {
  const cols = TABELAS[tabela];
  const ocultas = OCULTAS[tabela] || [];
  const out = {};
  for (const [k, v] of Object.entries(linha)) {
    if (ocultas.includes(k))
      continue;
    out[k] = cols[k] ? doBanco(cols[k], v) : v;
  }
  return out;
}
__name(linhaParaCliente, "linhaParaCliente");
function exigirColuna(tabela, col) {
  if (typeof col !== "string" || !(col in TABELAS[tabela])) {
    throw new ErroApi(`Coluna inv\xE1lida: ${tabela}.${String(col).slice(0, 60)}`, "42703");
  }
  return col;
}
__name(exigirColuna, "exigirColuna");
function dividirNivel0(str) {
  const partes = [];
  let prof = 0;
  let atual = "";
  for (const ch of str) {
    if (ch === "(")
      prof++;
    if (ch === ")")
      prof--;
    if (ch === "," && prof === 0) {
      partes.push(atual.trim());
      atual = "";
    } else
      atual += ch;
  }
  if (atual.trim())
    partes.push(atual.trim());
  return partes;
}
__name(dividirNivel0, "dividirNivel0");
function interpretarSelect(base, str) {
  const itens = dividirNivel0(str && str.trim() ? str : "*");
  const colunas = [];
  const embeds = [];
  for (const item of itens) {
    const m = item.match(/^(?:([a-z_0-9]+):)?([a-z_0-9]+)\((.*)\)$/s);
    if (!m) {
      if (item === "*")
        colunas.push("*");
      else
        colunas.push(exigirColuna(base, item));
      continue;
    }
    const [, alias, nome, interno] = m;
    if (/\(/.test(interno))
      throw new ErroApi("Jun\xE7\xE3o aninhada n\xE3o \xE9 suportada", "PGRST100");
    let alvo, tipo, chave;
    if (nome in (FKS[base] || {})) {
      alvo = FKS[base][nome];
      tipo = "um";
      chave = nome;
    } else if (TABELAS[nome]) {
      const diretas = Object.entries(FKS[base] || {}).filter(([, t]) => t === nome).map(([c]) => c);
      const inversas = Object.entries(FKS[nome] || {}).filter(([, t]) => t === base).map(([c]) => c);
      if (diretas.length === 1) {
        alvo = nome;
        tipo = "um";
        chave = diretas[0];
      } else if (diretas.length === 0 && inversas.length === 1) {
        alvo = nome;
        tipo = "muitos";
        chave = inversas[0];
      } else
        throw new ErroApi(`Rela\xE7\xE3o amb\xEDgua ou inexistente: ${base} -> ${nome}`, "PGRST201");
    } else {
      throw new ErroApi(`Rela\xE7\xE3o inexistente: ${base} -> ${nome}`, "PGRST200");
    }
    embeds.push({ nome: alias || nome, alvo, tipo, chave, colunas: interpretarSelect(alvo, interno).colunas });
  }
  return { colunas, embeds };
}
__name(interpretarSelect, "interpretarSelect");
function expandirColunas(tabela, colunas) {
  if (colunas.includes("*"))
    return colunasVisiveis(tabela);
  const ocultas = OCULTAS[tabela] || [];
  return colunas.filter((c) => !ocultas.includes(c));
}
__name(expandirColunas, "expandirColunas");
function condicao(tabela, col, op, valor, params) {
  exigirColuna(tabela, col);
  const tipo = TABELAS[tabela][col];
  if (op === "is") {
    if (valor === null || valor === "null")
      return `"${col}" IS NULL`;
    if (valor === true || valor === "true")
      return `"${col}" = 1`;
    if (valor === false || valor === "false")
      return `"${col}" = 0`;
    throw new ErroApi("Valor inv\xE1lido para is", "PGRST100");
  }
  if (op === "in") {
    const lista = Array.isArray(valor) ? valor : String(valor).replace(/^\(|\)$/g, "").split(",");
    if (!lista.length)
      return "0";
    if (lista.length > BLOCO_IN)
      throw new ErroApi("Lista in() grande demais", "PGRST100");
    lista.forEach((v) => params.push(paraBanco(tipo, v)));
    return `"${col}" IN (${lista.map(() => "?").join(",")})`;
  }
  if (!(op in OPS))
    throw new ErroApi(`Operador inv\xE1lido: ${op}`, "PGRST100");
  params.push(paraBanco(tipo, valor));
  return `"${col}" ${OPS[op]} ?`;
}
__name(condicao, "condicao");
function condicaoOr(tabela, expr, params) {
  const partes = String(expr).split(",").map((s) => s.trim()).filter(Boolean);
  const sqls = partes.map((p) => {
    const m = p.match(/^([a-z_0-9]+)\.(not\.)?([a-z]+)\.(.*)$/s);
    if (!m)
      throw new ErroApi("Express\xE3o or() inv\xE1lida", "PGRST100");
    const [, col, neg, op, val] = m;
    const v = op === "is" ? val === "null" ? null : val : val;
    const c = condicao(tabela, col, op, v, params);
    return neg ? `NOT (${c})` : `(${c})`;
  });
  return `(${sqls.join(" OR ")})`;
}
__name(condicaoOr, "condicaoOr");
function montarWhere(tabela, filtros, escopo, params) {
  const partes = [];
  for (const f of filtros || []) {
    switch (f.t) {
      case "eq":
      case "neq":
      case "gt":
      case "gte":
      case "lt":
      case "lte":
      case "like":
      case "ilike":
        partes.push(condicao(tabela, f.c, f.t, f.v, params));
        break;
      case "is":
      case "in":
        partes.push(condicao(tabela, f.c, f.t, f.v, params));
        break;
      case "not":
        partes.push(`NOT (${condicao(tabela, f.c, f.op, f.v, params)})`);
        break;
      case "or":
        partes.push(condicaoOr(tabela, f.expr, params));
        break;
      case "match":
        for (const [c, v] of Object.entries(f.obj || {}))
          partes.push(condicao(tabela, c, "eq", v, params));
        break;
      case "contains": {
        exigirColuna(tabela, f.c);
        const itens = Array.isArray(f.v) ? f.v : [f.v];
        for (const it of itens) {
          params.push(it);
          partes.push(`EXISTS (SELECT 1 FROM json_each("${f.c}") WHERE value = ?)`);
        }
        break;
      }
      default:
        throw new ErroApi(`Filtro inv\xE1lido: ${f.t}`, "PGRST100");
    }
  }
  if (escopo && escopo.coluna) {
    params.push(escopo.valor);
    partes.push(`"${escopo.coluna}" = ?`);
  }
  return partes.length ? ` WHERE ${partes.join(" AND ")}` : "";
}
__name(montarWhere, "montarWhere");
function montarOrder(tabela, ordem) {
  if (!ordem || !ordem.length)
    return "";
  const itens = ordem.map((o) => {
    exigirColuna(tabela, o.c);
    const asc = o.asc !== false;
    const nulls = o.nullsFirst === true ? "NULLS FIRST" : o.nullsFirst === false ? "NULLS LAST" : asc ? "NULLS LAST" : "NULLS FIRST";
    return `"${o.c}" ${asc ? "ASC" : "DESC"} ${nulls}`;
  });
  return ` ORDER BY ${itens.join(", ")}`;
}
__name(montarOrder, "montarOrder");
async function resolverEmbeds(env, user, tabela, linhas, embeds) {
  for (const e of embeds) {
    const esc = acesso(e.alvo, "select", user);
    if (!esc)
      throw new ErroApi(`Sem acesso \xE0 rela\xE7\xE3o ${e.alvo}`, "42501", 403);
    const pedidas = expandirColunas(e.alvo, e.colunas);
    const chaveAlvo = e.tipo === "um" ? "id" : e.chave;
    const cols = [.../* @__PURE__ */ new Set([...pedidas, chaveAlvo])];
    const valores = [...new Set(linhas.map((l) => e.tipo === "um" ? l[e.chave] : l.id).filter((v) => v != null))];
    const mapa = /* @__PURE__ */ new Map();
    for (let i = 0; i < valores.length; i += BLOCO_IN) {
      const bloco = valores.slice(i, i + BLOCO_IN);
      const params = [...bloco];
      let sql = `SELECT ${cols.map((c) => `"${c}"`).join(",")} FROM "${e.alvo}" WHERE "${chaveAlvo}" IN (${bloco.map(() => "?").join(",")})`;
      if (esc.coluna) {
        sql += ` AND "${esc.coluna}" = ?`;
        params.push(esc.valor);
      }
      const { results } = await env.DB.prepare(sql).bind(...params).all();
      for (const r of results) {
        const k = r[chaveAlvo];
        const limpa = linhaParaCliente(e.alvo, Object.fromEntries(pedidas.map((c) => [c, r[c]])));
        if (e.tipo === "um")
          mapa.set(k, limpa);
        else {
          if (!mapa.has(k))
            mapa.set(k, []);
          mapa.get(k).push(limpa);
        }
      }
    }
    for (const l of linhas) {
      const k = e.tipo === "um" ? l[e.chave] : l.id;
      l[`__e_${e.nome}`] = e.tipo === "um" ? mapa.get(k) ?? null : mapa.get(k) ?? [];
    }
  }
}
__name(resolverEmbeds, "resolverEmbeds");
function projetar(tabela, brutas, colunasPedidas, embeds) {
  const visiveis = expandirColunas(tabela, colunasPedidas);
  return brutas.map((l) => {
    const o = linhaParaCliente(tabela, Object.fromEntries(visiveis.map((c) => [c, l[c]])));
    for (const e of embeds)
      o[e.nome] = l[`__e_${e.nome}`];
    return o;
  });
}
__name(projetar, "projetar");
function mapearErroSql(err) {
  const msg = String(err && err.message || err);
  if (/UNIQUE constraint failed/i.test(msg))
    return new ErroApi(msg, "23505", 409);
  if (/FOREIGN KEY constraint failed/i.test(msg))
    return new ErroApi(msg, "23503", 409);
  if (/CHECK constraint failed/i.test(msg))
    return new ErroApi(msg, "23514", 400);
  if (/NOT NULL constraint failed/i.test(msg))
    return new ErroApi(msg, "23502", 400);
  return new ErroApi("Erro ao executar a consulta", "XX000", 500);
}
__name(mapearErroSql, "mapearErroSql");
function aplicarSingle(linhas, modo) {
  if (!modo)
    return linhas;
  if (modo === "maybe") {
    if (linhas.length > 1)
      throw new ErroApi("JSON object requested, multiple rows returned", "PGRST116", 406);
    return linhas[0] ?? null;
  }
  if (linhas.length !== 1)
    throw new ErroApi("JSON object requested, multiple (or no) rows returned", "PGRST116", 406);
  return linhas[0];
}
__name(aplicarSingle, "aplicarSingle");
function prepararLinha(tabela, valores, escopo) {
  const tipos = TABELAS[tabela];
  const cols = [];
  const params = [];
  const v = { ...valores };
  if ("id" in tipos && (v.id === void 0 || v.id === null))
    v.id = crypto.randomUUID();
  if (escopo && escopo.coluna && escopo.coluna !== "id")
    v[escopo.coluna] = escopo.valor;
  for (const [c, val] of Object.entries(v)) {
    if (val === void 0)
      continue;
    exigirColuna(tabela, c);
    cols.push(c);
    params.push(paraBanco(tipos[c], val));
  }
  if (!cols.length)
    throw new ErroApi("Nenhum valor para gravar", "PGRST102");
  return { cols, params };
}
__name(prepararLinha, "prepararLinha");
async function executar(env, user, req) {
  const tabela = req.table;
  const op = req.op;
  if (!["select", "insert", "update", "delete", "upsert"].includes(op))
    throw new ErroApi("Opera\xE7\xE3o inv\xE1lida", "PGRST100");
  const escopo = acesso(tabela, op, user);
  if (!escopo)
    throw new ErroApi("Sem permiss\xE3o para esta tabela", "42501", 403);
  try {
    if (op === "select") {
      const { colunas: colunas2, embeds: embeds2 } = interpretarSelect(tabela, req.select);
      const pedidas = expandirColunas(tabela, colunas2);
      const chaves = new Set(pedidas);
      for (const e of embeds2)
        chaves.add(e.tipo === "um" ? e.chave : "id");
      const params2 = [];
      let sql2 = `SELECT ${[...chaves].map((c) => `"${c}"`).join(",")} FROM "${tabela}"`;
      sql2 += montarWhere(tabela, req.filters, escopo, params2);
      sql2 += montarOrder(tabela, req.order);
      const lim = Math.min(Number.isInteger(req.limit) && req.limit > 0 ? req.limit : LIMITE_PADRAO, LIMITE_MAX);
      sql2 += ` LIMIT ${lim}`;
      const { results: results2 } = await env.DB.prepare(sql2).bind(...params2).all();
      const brutas = results2;
      await resolverEmbeds(env, user, tabela, brutas, embeds2);
      return aplicarSingle(projetar(tabela, brutas, colunas2, embeds2), req.single);
    }
    if (op === "insert" || op === "upsert") {
      const lista = Array.isArray(req.values) ? req.values : [req.values];
      if (!lista.length || lista.some((v) => !v || typeof v !== "object"))
        throw new ErroApi("Valores inv\xE1lidos", "PGRST102");
      if (lista.length > 200)
        throw new ErroApi("Lote grande demais", "PGRST102");
      const stmts = lista.map((valores) => {
        const { cols, params: params2 } = prepararLinha(tabela, valores, escopo);
        let sql2 = `INSERT INTO "${tabela}" (${cols.map((c) => `"${c}"`).join(",")}) VALUES (${cols.map(() => "?").join(",")})`;
        if (op === "upsert") {
          const alvo = (req.onConflict ? String(req.onConflict).split(",") : ["id"]).map((c) => exigirColuna(tabela, c.trim()));
          const atualizar = cols.filter((c) => !alvo.includes(c) && c !== "id");
          sql2 += ` ON CONFLICT (${alvo.map((c) => `"${c}"`).join(",")}) DO ` + (atualizar.length ? `UPDATE SET ${atualizar.map((c) => `"${c}" = excluded."${c}"`).join(", ")}` : "NOTHING");
        }
        sql2 += " RETURNING *";
        return env.DB.prepare(sql2).bind(...params2);
      });
      const res = await env.DB.batch(stmts);
      const linhas = res.flatMap((r) => r.results || []);
      if (req.select == null)
        return null;
      const { colunas: colunas2, embeds: embeds2 } = interpretarSelect(tabela, req.select);
      await resolverEmbeds(env, user, tabela, linhas, embeds2);
      return aplicarSingle(projetar(tabela, linhas, colunas2, embeds2), req.single);
    }
    if (!req.filters || !req.filters.length)
      throw new ErroApi("Atualizar/apagar exige ao menos um filtro", "PGRST106");
    const params = [];
    let sql;
    if (op === "update") {
      const v = { ...req.values };
      delete v.id;
      if (escopo && escopo.coluna)
        delete v[escopo.coluna];
      const cols = Object.keys(v).filter((c) => v[c] !== void 0);
      if (!cols.length)
        throw new ErroApi("Nenhum valor para atualizar", "PGRST102");
      const sets = cols.map((c) => {
        exigirColuna(tabela, c);
        params.push(paraBanco(TABELAS[tabela][c], v[c]));
        return `"${c}" = ?`;
      });
      sql = `UPDATE "${tabela}" SET ${sets.join(", ")}`;
    } else {
      sql = `DELETE FROM "${tabela}"`;
    }
    sql += montarWhere(tabela, req.filters, escopo, params) + " RETURNING *";
    const { results } = await env.DB.prepare(sql).bind(...params).all();
    if (req.select == null)
      return null;
    const { colunas, embeds } = interpretarSelect(tabela, req.select);
    await resolverEmbeds(env, user, tabela, results, embeds);
    return aplicarSingle(projetar(tabela, results, colunas, embeds), req.single);
  } catch (err) {
    if (err instanceof ErroApi)
      throw err;
    throw mapearErroSql(err);
  }
}
__name(executar, "executar");

// worker/lib/auth.js
var VALIDADE_TOKEN = 7 * 24 * 3600;
var RENOVAR_APOS = 24 * 3600;
var MAX_FALHAS = 8;
var BLOQUEIO_MS = 5 * 60 * 1e3;
var SENHA_MIN = 8;
var RESET_VALIDADE_MS = 30 * 60 * 1e3;
var PLANOS = {
  "1mes": { dias: 30, valor: 69.9 },
  "3meses": { dias: 90, valor: 97 },
  ilimitado: { dias: null, valor: 0 }
};
var iteracoes = /* @__PURE__ */ __name((env) => Math.min(1e5, Math.max(1e3, parseInt(env.PBKDF2_ITER || "100000", 10) || 1e5)), "iteracoes");
var hojeBR = /* @__PURE__ */ __name(() => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(/* @__PURE__ */ new Date()), "hojeBR");
var lerJson = /* @__PURE__ */ __name((s) => {
  try {
    return s ? JSON.parse(s) : {};
  } catch {
    return {};
  }
}, "lerJson");
function usuarioPublico(u) {
  return {
    id: u.id,
    email: u.email,
    app_metadata: {
      role: u.papel,
      tenant: u.papel === "empresa" ? "saas" : void 0,
      empresa_id: u.empresa_id || void 0
    },
    user_metadata: {}
  };
}
__name(usuarioPublico, "usuarioPublico");
async function empresaAtiva(env, empresaId) {
  const e = await env.DB.prepare("SELECT status, plano, vencimento, status_acesso FROM crm_empresas WHERE id = ?").bind(empresaId).first();
  if (!e)
    return false;
  if (e.status !== "ativo")
    return false;
  // Visão cliente enxuta: ativo_gratis e assinante não têm vencimento de plano; inativo entra só para a tela de continuidade (ver acesso()).
  if (e.status_acesso === "inativo" || e.status_acesso === "ativo_gratis" || e.status_acesso === "assinante")
    return true;
  if (e.plano === "ilimitado" || !e.vencimento)
    return true;
  return e.vencimento >= hojeBR();
}
__name(empresaAtiva, "empresaAtiva");
async function emitirSessao(env, u) {
  const { token, exp } = await assinarJwt(
    { sub: u.id, email: u.email, papel: u.papel, empresa_id: u.empresa_id || null },
    env.JWT_SECRET,
    VALIDADE_TOKEN
  );
  return { access_token: token, expires_at: exp, user: usuarioPublico(u) };
}
__name(emitirSessao, "emitirSessao");
async function autenticar(request, env) {
  if (!env.JWT_SECRET)
    throw new ErroApi("Servidor sem JWT_SECRET configurado", "CONFIG", 503);
  const h = request.headers.get("Authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  const claims = await verificarJwt(token, env.JWT_SECRET);
  if (!claims)
    throw new ErroApi("Sess\xE3o inv\xE1lida ou expirada", "JWT", 401);
  const u = await env.DB.prepare("SELECT id, email, papel, empresa_id, distribuidor_id FROM usuarios WHERE id = ?").bind(claims.sub).first();
  if (!u)
    throw new ErroApi("Usu\xE1rio n\xE3o encontrado", "JWT", 401);
  if (u.papel === "empresa") {
    const emp = await env.DB.prepare("SELECT status_acesso FROM crm_empresas WHERE id = ?").bind(u.empresa_id).first();
    u.status_acesso = emp?.status_acesso || null;
  }
  if (u.papel === "empresa" && !await empresaAtiva(env, u.empresa_id)) {
    throw new ErroApi("Acesso da empresa vencido ou bloqueado", "EMPRESA_INATIVA", 403);
  }
  if (u.papel === "nipponflex" && !await distribuidorAtivo(env, u.distribuidor_id)) {
    throw new ErroApi("Acesso inativo. Contate a Flow Agency.", "DISTRIBUIDOR_INATIVO", 403);
  }
  return { user: u, claims };
}
__name(autenticar, "autenticar");
async function login(request, env) {
  if (!env.JWT_SECRET)
    throw new ErroApi("Servidor sem JWT_SECRET configurado", "CONFIG", 503);
  const corpo = await request.json().catch(() => ({}));
  const email = String(corpo.email || "").trim().toLowerCase();
  const senha = String(corpo.password || "");
  if (!email || !senha || senha.length > 200)
    throw new ErroApi("E-mail ou senha incorretos.", "INVALID_LOGIN", 401);
  const u = await env.DB.prepare("SELECT * FROM usuarios WHERE email = ?").bind(email).first();
  const meta = lerJson(u && u.metadados);
  if (meta.bloqueado_ate && Date.parse(meta.bloqueado_ate) > Date.now()) {
    throw new ErroApi("Muitas tentativas. Aguarde alguns minutos.", "LOCKED", 429);
  }
  let ok = false;
  if (u && u.senha_hash)
    ok = await conferirSenha(senha, u.senha_hash);
  else
    await hashSenha(senha, iteracoes(env));
  if (!ok) {
    if (u) {
      meta.falhas = (meta.falhas || 0) + 1;
      if (meta.falhas >= MAX_FALHAS) {
        meta.bloqueado_ate = new Date(Date.now() + BLOQUEIO_MS).toISOString();
        meta.falhas = 0;
      }
      await env.DB.prepare("UPDATE usuarios SET metadados = ? WHERE id = ?").bind(JSON.stringify(meta), u.id).run();
    }
    throw new ErroApi("E-mail ou senha incorretos.", "INVALID_LOGIN", 401);
  }
  if (u.papel === "empresa" && !await empresaAtiva(env, u.empresa_id)) {
    throw new ErroApi("Acesso da empresa vencido ou bloqueado", "EMPRESA_INATIVA", 403);
  }
  delete meta.falhas;
  delete meta.bloqueado_ate;
  await env.DB.prepare("UPDATE usuarios SET metadados = ?, ultimo_login_em = ? WHERE id = ?").bind(JSON.stringify(meta), (/* @__PURE__ */ new Date()).toISOString(), u.id).run();
  return emitirSessao(env, u);
}
__name(login, "login");
async function sessao(request, env) {
  const { user, claims } = await autenticar(request, env);
  const u = await env.DB.prepare("SELECT id, email, papel, empresa_id FROM usuarios WHERE id = ?").bind(user.id).first();
  const velho = Math.floor(Date.now() / 1e3) - claims.iat > RENOVAR_APOS;
  if (velho)
    return emitirSessao(env, u);
  return { access_token: null, expires_at: claims.exp, user: usuarioPublico(u) };
}
__name(sessao, "sessao");
function validarSenhaNova(s) {
  if (typeof s !== "string" || s.length < SENHA_MIN)
    throw new ErroApi(`A senha deve ter ao menos ${SENHA_MIN} caracteres.`, "SENHA_FRACA", 400);
  if (s.length > 200)
    throw new ErroApi("Senha longa demais.", "SENHA_FRACA", 400);
}
__name(validarSenhaNova, "validarSenhaNova");
async function definirSenhaInicial(request, env) {
  if (!env.BOOTSTRAP_CODE)
    throw new ErroApi("Ativa\xE7\xE3o n\xE3o configurada no servidor", "CONFIG", 503);
  const c = await request.json().catch(() => ({}));
  const email = String(c.email || "").trim().toLowerCase();
  if (!iguais(String(c.code || "").trim(), String(env.BOOTSTRAP_CODE).trim()))
    throw new ErroApi("C\xF3digo de ativa\xE7\xE3o inv\xE1lido", "CODIGO", 403);
  validarSenhaNova(c.password);
  const u = await env.DB.prepare("SELECT id FROM usuarios WHERE email = ? AND papel = 'admin' AND senha_hash IS NULL").bind(email).first();
  if (!u)
    throw new ErroApi("Conta n\xE3o encontrada ou j\xE1 ativada", "CODIGO", 403);
  const h = await hashSenha(c.password, iteracoes(env));
  await env.DB.prepare("UPDATE usuarios SET senha_hash = ?, senha_algoritmo = 'pbkdf2' WHERE id = ? AND senha_hash IS NULL").bind(h, u.id).run();
  return { ok: true };
}
__name(definirSenhaInicial, "definirSenhaInicial");
async function trocarSenha(request, env) {
  const { user } = await autenticar(request, env);
  const c = await request.json().catch(() => ({}));
  validarSenhaNova(c.nova_senha);
  const u = await env.DB.prepare("SELECT senha_hash FROM usuarios WHERE id = ?").bind(user.id).first();
  if (!await conferirSenha(String(c.senha_atual || ""), u.senha_hash))
    throw new ErroApi("Senha atual incorreta.", "INVALID_LOGIN", 403);
  const h = await hashSenha(c.nova_senha, iteracoes(env));
  await env.DB.prepare("UPDATE usuarios SET senha_hash = ? WHERE id = ?").bind(h, user.id).run();
  return { ok: true };
}
__name(trocarSenha, "trocarSenha");
async function enviarEmail(env, para, link) {
  if (!env.RESEND_API_KEY)
    return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.MAIL_FROM || "FlowCRM <onboarding@resend.dev>",
      to: [para],
      subject: "Redefini\xE7\xE3o de senha - FlowCRM",
      html: `<p>Recebemos um pedido para redefinir a senha do FlowCRM.</p><p><a href="${link}">Criar nova senha</a></p><p>O link vale por 30 minutos. Se n\xE3o foi voc\xEA, ignore este e-mail.</p>`
    })
  });
  return r.ok;
}
__name(enviarEmail, "enviarEmail");
async function esqueciSenha(request, env) {
  const c = await request.json().catch(() => ({}));
  const email = String(c.email || "").trim().toLowerCase();
  const resposta2 = { ok: true };
  if (!email)
    return resposta2;
  const u = await env.DB.prepare("SELECT id FROM usuarios WHERE email = ?").bind(email).first();
  if (!u)
    return resposta2;
  const recente = await env.DB.prepare("SELECT 1 FROM password_reset_tokens WHERE email = ? AND criado_em > ?").bind(email, new Date(Date.now() - 60 * 1e3).toISOString()).first();
  if (recente)
    return resposta2;
  const token = tokenAleatorio(32);
  await env.DB.prepare("INSERT INTO password_reset_tokens (id, email, tabela, token, usado, expira_em, criado_em) VALUES (?,?,?,?,0,?,?)").bind(
    crypto.randomUUID(),
    email,
    "usuarios",
    await sha256Hex(token),
    new Date(Date.now() + RESET_VALIDADE_MS).toISOString(),
    (/* @__PURE__ */ new Date()).toISOString()
  ).run();
  const origem = new URL(request.url).origin;
  let caminho = "/";
  try {
    const b = new URL(String(c.base_url || ""));
    if (b.origin === origem)
      caminho = b.pathname;
  } catch {
  }
  await enviarEmail(env, email, `${origem}${caminho}?reset=${encodeURIComponent(token)}`).catch(() => false);
  return resposta2;
}
__name(esqueciSenha, "esqueciSenha");
async function redefinirSenha(request, env) {
  const c = await request.json().catch(() => ({}));
  const hash = await sha256Hex(String(c.token || ""));
  const agora = (/* @__PURE__ */ new Date()).toISOString();
  if (c.action === "validate") {
    const t = await env.DB.prepare("SELECT 1 FROM password_reset_tokens WHERE token = ? AND usado = 0 AND expira_em > ?").bind(hash, agora).first();
    return { valid: !!t };
  }
  if (c.action === "confirm") {
    validarSenhaNova(c.senha);
    const t = await env.DB.prepare("UPDATE password_reset_tokens SET usado = 1 WHERE token = ? AND usado = 0 AND expira_em > ? RETURNING email").bind(hash, agora).first();
    if (!t)
      throw new ErroApi("Link inv\xE1lido ou expirado", "TOKEN", 400);
    const h = await hashSenha(c.senha, iteracoes(env));
    await env.DB.prepare("UPDATE usuarios SET senha_hash = ?, senha_algoritmo = 'pbkdf2', metadados = json_remove(COALESCE(metadados,'{}'), '$.falhas', '$.bloqueado_ate') WHERE email = ?").bind(h, t.email).run();
    return { ok: true };
  }
  throw new ErroApi("A\xE7\xE3o inv\xE1lida", "PGRST100", 400);
}
__name(redefinirSenha, "redefinirSenha");
async function criarEmpresa(request, env) {
  const { user } = await autenticar(request, env);
  if (user.papel !== "admin")
    throw new ErroApi("Apenas o administrador pode criar empresas", "42501", 403);
  const c = await request.json().catch(() => ({}));
  const nome = String(c.nome || "").trim();
  const email = String(c.email || "").trim().toLowerCase();
  const plano = PLANOS[c.plano] ? c.plano : null;
  if (!nome || nome.length > 120 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !plano)
    throw new ErroApi("Dados inv\xE1lidos", "PGRST102", 400);
  validarSenhaNova(c.senha);
  const dup = await env.DB.prepare("SELECT 1 FROM usuarios WHERE email = ? UNION SELECT 1 FROM crm_empresas WHERE email = ?").bind(email, email).first();
  if (dup)
    throw new ErroApi("Este e-mail j\xE1 est\xE1 cadastrado", "23505", 409);
  const p = PLANOS[plano];
  let vencimento = null;
  if (p.dias) {
    const d = new Date(Date.now() + p.dias * 864e5);
    vencimento = d.toISOString().split("T")[0];
  }
  const empresaId = crypto.randomUUID();
  const h = await hashSenha(c.senha, iteracoes(env));
  await env.DB.batch([
    env.DB.prepare("INSERT INTO crm_empresas (id, nome, email, plano, valor, status, vencimento) VALUES (?,?,?,?,?,?,?)").bind(empresaId, nome, email, plano, p.valor, "ativo", vencimento),
    env.DB.prepare("INSERT INTO usuarios (id, email, senha_hash, senha_algoritmo, papel, empresa_id, metadados) VALUES (?,?,?,'pbkdf2','empresa',?,?)").bind(crypto.randomUUID(), email, h, empresaId, JSON.stringify({ origem: "painel", nome }))
  ]);
  return { ok: true, empresa_id: empresaId };
}
__name(criarEmpresa, "criarEmpresa");

async function distribuidorAtivo(env, id) {
  const d = await env.DB.prepare("SELECT ativo FROM nipponflex_distribuidores WHERE id = ?").bind(id).first();
  return !!d && d.ativo == 1;
}
__name(distribuidorAtivo, "distribuidorAtivo");
async function nfLogin(request, env) {
  if (!env.JWT_SECRET)
    throw new ErroApi("Servidor sem JWT_SECRET configurado", "CONFIG", 503);
  const c = await request.json().catch(() => ({}));
  const email = String(c.email || "").trim().toLowerCase();
  const senha = String(c.senha || "");
  const negado = () => new ErroApi("E-mail ou senha incorretos.", "INVALID_LOGIN", 401);
  if (!email || !senha || senha.length > 200)
    throw negado();
  const d = await env.DB.prepare("SELECT id, nome, email, cidade, ativo, auth_email FROM nipponflex_distribuidores WHERE lower(email) = ?").bind(email).first();
  if (!d || !d.auth_email)
    throw negado();
  const u = await env.DB.prepare("SELECT * FROM usuarios WHERE email = ? AND papel = 'nipponflex'").bind(d.auth_email).first();
  if (!u || !u.senha_hash || !await conferirSenha(senha, u.senha_hash))
    throw negado();
  if (!d.ativo)
    throw new ErroApi("Acesso inativo. Contate a Flow Agency.", "DISTRIBUIDOR_INATIVO", 403);
  await env.DB.prepare("UPDATE usuarios SET ultimo_login_em = ? WHERE id = ?").bind((/* @__PURE__ */ new Date()).toISOString(), u.id).run();
  const s = await emitirSessao(env, u);
  return { ...s, perfil: { id: d.id, nome: d.nome, email: d.email, cidade: d.cidade } };
}
__name(nfLogin, "nfLogin");
async function nfCadastro(request, env) {
  const c = await request.json().catch(() => ({}));
  const nome = String(c.nome || "").trim();
  const email = String(c.email || "").trim().toLowerCase();
  const cidade = String(c.cidade || "").trim();
  const senha = String(c.senha || "");
  if (!nome || nome.length > 120 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    throw new ErroApi("Preencha nome e e-mail válidos.", "PGRST102", 400);
  if (senha.length < 6 || senha.length > 72)
    throw new ErroApi("Senha deve ter entre 6 e 72 caracteres.", "SENHA_FRACA", 400);
  const authEmail = "nf." + email;
  const dup = await env.DB.prepare("SELECT 1 FROM nipponflex_distribuidores WHERE lower(email) = ? UNION SELECT 1 FROM usuarios WHERE email = ?").bind(email, authEmail).first();
  if (dup)
    throw new ErroApi("E-mail já cadastrado. Faça login.", "23505", 409);
  const id = crypto.randomUUID();
  const h = await hashSenha(senha, iteracoes(env));
  await env.DB.batch([
    env.DB.prepare("INSERT INTO nipponflex_distribuidores (id, nome, email, senha, cidade, ativo, auth_email) VALUES (?,?,?,'',?,1,?)").bind(id, nome, email, cidade, authEmail),
    env.DB.prepare("INSERT INTO usuarios (id, email, senha_hash, senha_algoritmo, papel, distribuidor_id, metadados) VALUES (?,?,?,'pbkdf2','nipponflex',?,?)").bind(crypto.randomUUID(), authEmail, h, id, JSON.stringify({ origem: "cadastro", nome }))
  ]);
  return { ok: true };
}
__name(nfCadastro, "nfCadastro");
async function definirAcesso(request, env) {
  const { user } = await autenticar(request, env);
  if (user.papel !== "admin")
    throw new ErroApi("Apenas o administrador pode definir acessos", "42501", 403);
  const c = await request.json().catch(() => ({}));
  validarSenhaNova(c.senha);
  const id = String(c.id || "");
  let email, papel, empresaId = null, distId = null;
  if (c.tipo === "empresa") {
    const e = await env.DB.prepare("SELECT id, email FROM crm_empresas WHERE id = ?").bind(id).first();
    if (!e)
      throw new ErroApi("Empresa não encontrada", "PGRST116", 404);
    email = String(e.email).trim().toLowerCase();
    papel = "empresa";
    empresaId = e.id;
  } else if (c.tipo === "distribuidor") {
    const d = await env.DB.prepare("SELECT id, email, auth_email FROM nipponflex_distribuidores WHERE id = ?").bind(id).first();
    if (!d)
      throw new ErroApi("Distribuidor não encontrado", "PGRST116", 404);
    email = d.auth_email || "nf." + String(d.email).toLowerCase();
    papel = "nipponflex";
    distId = d.id;
    if (!d.auth_email)
      await env.DB.prepare("UPDATE nipponflex_distribuidores SET auth_email = ? WHERE id = ?").bind(email, d.id).run();
  } else {
    throw new ErroApi("Tipo inválido", "PGRST100", 400);
  }
  const h = await hashSenha(c.senha, iteracoes(env));
  const existente = await env.DB.prepare("SELECT id FROM usuarios WHERE email = ?").bind(email).first();
  if (existente) {
    await env.DB.prepare("UPDATE usuarios SET senha_hash = ?, senha_algoritmo = 'pbkdf2', papel = ?, empresa_id = ?, distribuidor_id = ? WHERE id = ?").bind(h, papel, empresaId, distId, existente.id).run();
  } else {
    await env.DB.prepare("INSERT INTO usuarios (id, email, senha_hash, senha_algoritmo, papel, empresa_id, distribuidor_id, metadados) VALUES (?,?,?,'pbkdf2',?,?,?,?)").bind(crypto.randomUUID(), email, h, papel, empresaId, distId, JSON.stringify({ origem: "painel-admin" })).run();
  }
  return { ok: true, email };
}
__name(definirAcesso, "definirAcesso");

// worker/lib/cal.js
var enc2 = new TextEncoder();
var FUSO_PADRAO = "America/Sao_Paulo";
var ORGANIZADOR_PADRAO = "Bruno Galv\xE3o";
async function hmacHex(segredo, bytes) {
  const chave = await crypto.subtle.importKey("raw", enc2.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", chave, bytes));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}
__name(hmacHex, "hmacHex");
var txt = /* @__PURE__ */ __name((v, n) => v == null ? null : String(v).trim().slice(0, n) || null, "txt");
function fusoValido(z) {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: z });
    return z;
  } catch {
    return FUSO_PADRAO;
  }
}
__name(fusoValido, "fusoValido");
function dataHora(iso, fuso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()))
    throw new ErroApi("Data do agendamento inv\xE1lida", "PGRST102", 400);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value])
  );
  return { data: `${p.year}-${p.month}-${p.day}`, horario: `${p.hour}:${p.minute}` };
}
__name(dataHora, "dataHora");
function iniciais(nome) {
  const partes = String(nome || "").trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] || "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase() || null;
}
__name(iniciais, "iniciais");
function extrair(payload) {
  const convidado = payload.attendees && payload.attendees[0] || {};
  const resp = payload.responses || {};
  const valor = /* @__PURE__ */ __name((k) => resp[k] && typeof resp[k] === "object" ? resp[k].value : resp[k], "valor");
  const email = txt(convidado.email || valor("email"), 200);
  const nome = txt(convidado.name || valor("name"), 120) || (email ? email.split("@")[0] : "Contato Cal.com");
  const whatsapp = txt(convidado.phoneNumber || valor("attendeePhoneNumber") || valor("phone") || valor("whatsapp"), 30);
  const organizador = payload.organizer || {};
  const fuso = fusoValido(organizador.timeZone || FUSO_PADRAO);
  const link = txt(payload.metadata && payload.metadata.videoCallUrl || payload.videoCallData && payload.videoCallData.url || payload.location, 500);
  return {
    uid: txt(payload.uid, 100),
    rescheduleUid: txt(payload.rescheduleUid, 100),
    email: email ? email.toLowerCase() : null,
    nome,
    whatsapp,
    link,
    fuso,
    notas: txt(payload.additionalNotes, 1e3),
    organizador: txt(organizador.name, 120) || ORGANIZADOR_PADRAO,
    inicio: payload.startTime
  };
}
__name(extrair, "extrair");
function descricaoEvento(d) {
  return [
    "Agendado pelo Cal.com.",
    d.email && `E-mail: ${d.email}`,
    d.whatsapp && `Telefone: ${d.whatsapp}`,
    d.link && `Link: ${d.link}`,
    d.notas && `Observa\xE7\xF5es do convidado: ${d.notas}`
  ].filter(Boolean).join("\n");
}
__name(descricaoEvento, "descricaoEvento");
async function criar(env, d) {
  if (!d.uid)
    throw new ErroApi("Agendamento sem identificador", "PGRST102", 400);
  const existente = await env.DB.prepare("SELECT 1 FROM cal_reservas WHERE uid = ?").bind(d.uid).first();
  if (existente)
    return { ok: true, duplicado: true };
  const { data, horario } = dataHora(d.inicio, d.fuso);
  let clienteId = null;
  if (d.email) {
    const c = await env.DB.prepare("SELECT id FROM clientes WHERE lower(email) = ? LIMIT 1").bind(d.email).first();
    if (c)
      clienteId = c.id;
  }
  const ops = [];
  const novoCliente = !clienteId;
  if (novoCliente) {
    clienteId = crypto.randomUUID();
    ops.push(env.DB.prepare(
      "INSERT INTO clientes (id, nome, email, whatsapp, status, status_comercial, iniciais, observacoes) VALUES (?,?,?,?,'prospect','Novo Lead',?,?)"
    ).bind(clienteId, d.nome, d.email, d.whatsapp, iniciais(d.nome), "Origem: agendamento do bate-papo no Cal.com"));
  }
  let dealId = null;
  const aberto = novoCliente ? null : await env.DB.prepare("SELECT id FROM deals WHERE cliente_id = ? AND etapa NOT IN ('fechado','perdido') LIMIT 1").bind(clienteId).first();
  if (!aberto) {
    dealId = crypto.randomUUID();
    ops.push(env.DB.prepare(
      "INSERT INTO deals (id, cliente_id, nome, etapa, valor, tag, tag_label) VALUES (?,?,?,'prospeccao',0,'tag-blue','Bate-papo')"
    ).bind(dealId, clienteId, d.nome));
  }
  const eventoId = crypto.randomUUID();
  ops.push(env.DB.prepare(
    "INSERT INTO eventos (id, titulo, tipo, data, horario, cliente_id, participantes, descricao, status) VALUES (?,?, 'Reuni\xE3o Online', ?,?,?,?,?, 'agendado')"
  ).bind(eventoId, `Bate-papo com ${d.nome}`, data, horario, clienteId, JSON.stringify([d.organizador, d.nome]), descricaoEvento(d)));
  ops.push(env.DB.prepare("INSERT INTO cal_reservas (uid, evento_id, cliente_id, deal_id) VALUES (?,?,?,?)").bind(d.uid, eventoId, clienteId, dealId));
  await env.DB.batch(ops);
  return { ok: true, evento_id: eventoId, cliente_novo: novoCliente, negocio_criado: !!dealId };
}
__name(criar, "criar");
async function remarcar(env, d) {
  const antigo = d.rescheduleUid || d.uid;
  const r = await env.DB.prepare("SELECT uid, evento_id FROM cal_reservas WHERE uid = ?").bind(antigo).first();
  if (!r)
    return criar(env, d);
  const { data, horario } = dataHora(d.inicio, d.fuso);
  const ops = [
    env.DB.prepare("UPDATE eventos SET data = ?, horario = ?, status = 'agendado' WHERE id = ?").bind(data, horario, r.evento_id)
  ];
  if (d.uid && d.uid !== r.uid)
    ops.push(env.DB.prepare("UPDATE cal_reservas SET uid = ? WHERE uid = ?").bind(d.uid, r.uid));
  await env.DB.batch(ops);
  return { ok: true, remarcado: true };
}
__name(remarcar, "remarcar");
async function cancelar(env, d) {
  const r = await env.DB.prepare("SELECT evento_id FROM cal_reservas WHERE uid = ?").bind(d.uid).first();
  if (!r)
    return { ok: true, ignorado: "agendamento desconhecido" };
  await env.DB.prepare("UPDATE eventos SET status = 'cancelado' WHERE id = ?").bind(r.evento_id).run();
  return { ok: true, cancelado: true };
}
__name(cancelar, "cancelar");
async function webhookCal(request, env) {
  if (!env.CAL_WEBHOOK_SECRET)
    throw new ErroApi("Webhook do Cal.com n\xE3o configurado", "CONFIG", 503);
  const bruto = await request.arrayBuffer();
  if (bruto.byteLength > 512 * 1024)
    throw new ErroApi("Pedido grande demais", "PGRST102", 413);
  const recebida = (request.headers.get("x-cal-signature-256") || "").trim().toLowerCase();
  const esperada = await hmacHex(String(env.CAL_WEBHOOK_SECRET).trim(), new Uint8Array(bruto));
  if (!iguais(recebida, esperada))
    throw new ErroApi("Assinatura inv\xE1lida", "ASSINATURA", 401);
  let corpo;
  try {
    corpo = JSON.parse(new TextDecoder().decode(bruto));
  } catch {
    throw new ErroApi("JSON inv\xE1lido", "PGRST100", 400);
  }
  const gatilho = corpo.triggerEvent;
  const payload = corpo.payload || {};
  if (gatilho === "PING")
    return { ok: true, pong: true };
  if (!["BOOKING_CREATED", "BOOKING_RESCHEDULED", "BOOKING_CANCELLED"].includes(gatilho))
    return { ok: true, ignorado: gatilho || "sem gatilho" };
  const d = extrair(payload);
  if (gatilho === "BOOKING_CREATED")
    return criar(env, d);
  if (gatilho === "BOOKING_RESCHEDULED")
    return remarcar(env, d);
  return cancelar(env, d);
}
__name(webhookCal, "webhookCal");

// worker/index.js
var MAX_CORPO = 1024 * 1024;

// Google OAuth: a troca de código e o refresh ficam no servidor, para o client secret não ir ao navegador.
var REDIRECTS_GOOGLE_PERMITIDOS = [
  "https://flowcrm.bgalvao1.workers.dev/google-calendar",
  "https://flowcrm.bgalvao1.workers.dev/acesso"
];
async function googleToken(params, env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET)
    throw new ErroApi("OAuth do Google não configurado no servidor", "CONFIG", 500);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      ...params,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET
    })
  });
  return res.json();
}
__name(googleToken, "googleToken");
async function googleTroca(request, env) {
  const c = await request.json().catch(() => ({}));
  const code = String(c.code || "");
  const redirect = String(c.redirect_uri || "");
  if (!code)
    throw new ErroApi("Código ausente", "PGRST100", 400);
  if (!REDIRECTS_GOOGLE_PERMITIDOS.includes(redirect))
    throw new ErroApi("redirect_uri não permitido", "PGRST100", 400);
  return googleToken({ code, redirect_uri: redirect, grant_type: "authorization_code" }, env);
}
__name(googleTroca, "googleTroca");
async function googleRefresh(request, env) {
  const c = await request.json().catch(() => ({}));
  const refresh = String(c.refresh_token || "");
  if (!refresh)
    throw new ErroApi("refresh_token ausente", "PGRST100", 400);
  return googleToken({ refresh_token: refresh, grant_type: "refresh_token" }, env);
}
__name(googleRefresh, "googleRefresh");

function resposta(dados, status = 200, extra = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extra
    }
  });
}
__name(resposta, "resposta");
function erro(e) {
  if (e instanceof ErroApi)
    return resposta({ data: null, error: { message: e.message, code: e.code } }, e.status);
  console.error("erro inesperado", e && e.stack || e);
  return resposta({ data: null, error: { message: "Erro interno", code: "XX000" } }, 500);
}
__name(erro, "erro");
async function lerCorpoLimitado(request) {
  const tam = parseInt(request.headers.get("Content-Length") || "0", 10);
  if (tam > MAX_CORPO)
    throw new ErroApi("Pedido grande demais", "PGRST102", 413);
}
__name(lerCorpoLimitado, "lerCorpoLimitado");
async function pedidoPublico(request, env) {
  const c = await request.json().catch(() => ({}));
  const t = /* @__PURE__ */ __name((v, n) => v == null ? null : String(v).slice(0, n), "t");
  const titulo = t(c.livro_titulo, 200);
  if (!titulo)
    throw new ErroApi("livro_titulo \xE9 obrigat\xF3rio", "PGRST102", 400);
  const preco = Number(c.livro_preco) || 0;
  await env.DB.prepare("INSERT INTO livraria_pedidos (id, livro_titulo, livro_autor, livro_preco, status, cliente_nome, cliente_whatsapp, observacao) VALUES (?,?,?,?,?,?,?,?)").bind(crypto.randomUUID(), titulo, t(c.livro_autor, 200), preco, "pendente", t(c.cliente_nome, 120), t(c.cliente_whatsapp, 30), t(c.observacao, 1e3)).run();
  return { ok: true };
}
__name(pedidoPublico, "pedidoPublico");
function corsPublico(request, env) {
  const origem = request.headers.get("Origin");
  const permitidas = (env.PUBLIC_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (origem && permitidas.includes(origem)) {
    return { "Access-Control-Allow-Origin": origem, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
  }
  return {};
}
__name(corsPublico, "corsPublico");
// ---------- API de integração externa (servidor a servidor) ----------
// Rotas: GET /api/health, GET|POST /api/deals, GET|PATCH /api/deals/:id,
// POST /api/deals/:id/notes, GET /api/clients. Qualquer outro método nessas rotas → 405.
// Autenticação: Authorization: Bearer <FLOWCRM_API_KEY> (segredo do Worker). Sem segredo → 503.
// A chave vale só para estas rotas; as rotas de login e do app continuam como estavam.
const API_ETAPAS = ["prospeccao", "qualificacao", "proposta", "fechado", "perdido"];
const API_CAMPOS_CRIAR = ["nome", "empresa", "segmento", "etapa", "valor", "porta1", "porta2", "porta3", "proximo_passo", "data_followup"];
const API_CAMPOS_ATUALIZAR = ["etapa", "valor", "segmento", "porta1", "porta2", "porta3", "proximo_passo", "data_followup", "nome", "empresa"];
const API_COLUNAS_DEAL = ["id", "nome", "empresa", "segmento", "etapa", "valor", "porta1", "porta2", "porta3", "proximo_passo", "data_followup", "criado_em", "atualizado_em"];
const API_LIMITE_LISTA = 500;
const API_LIMITE_NOTA = 2000;
const API_LIMITE_TEXTO = { nome: 200, empresa: 200, segmento: 200, porta1: 2000, porta2: 2000, porta3: 2000, proximo_passo: 500 };

function apiResp(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
__name(apiResp, "apiResp");
function apiErro(status, error, details) {
  return apiResp(details ? { error, details } : { error }, status);
}
__name(apiErro, "apiErro");
async function apiSituacaoChave(request, env) {
  const esperada = env.FLOWCRM_API_KEY;
  if (!esperada) return "indisponivel";
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get("Authorization") || "");
  if (!m) return "invalida";
  // Compara SHA-256 dos dois lados: tamanho fixo e comparação em tempo constante.
  const ok = iguais(await sha256Hex(m[1]), await sha256Hex(esperada));
  return ok ? "ok" : "invalida";
}
__name(apiSituacaoChave, "apiSituacaoChave");
async function apiLerObjeto(request) {
  const texto = await request.text();
  if (texto.length > MAX_CORPO) return { erro: apiErro(413, "payload_too_large") };
  let corpo;
  try {
    corpo = JSON.parse(texto);
  } catch {
    return { erro: apiErro(400, "validation", [{ campo: "corpo", motivo: "JSON inválido" }]) };
  }
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo))
    return { erro: apiErro(400, "validation", [{ campo: "corpo", motivo: "deve ser um objeto JSON" }]) };
  return { corpo };
}
__name(apiLerObjeto, "apiLerObjeto");
function apiCamposExtras(corpo, permitidos, erros) {
  for (const k of Object.keys(corpo))
    if (!permitidos.includes(k)) erros.push({ campo: k, motivo: "campo não permitido" });
}
__name(apiCamposExtras, "apiCamposExtras");
function apiTexto(campo, valor, erros) {
  const obrigatorio = campo === "nome" || campo === "empresa";
  if (valor === undefined || valor === null) {
    if (obrigatorio) erros.push({ campo, motivo: "obrigatório" });
    return null;
  }
  if (typeof valor !== "string") {
    erros.push({ campo, motivo: "deve ser texto" });
    return null;
  }
  const t = valor.trim();
  if (!t) {
    if (obrigatorio) erros.push({ campo, motivo: "obrigatório" });
    return null;
  }
  if (t.length > API_LIMITE_TEXTO[campo]) {
    erros.push({ campo, motivo: `máximo de ${API_LIMITE_TEXTO[campo]} caracteres` });
    return null;
  }
  return t;
}
__name(apiTexto, "apiTexto");
function apiEtapa(valor, erros) {
  if (typeof valor !== "string" || !API_ETAPAS.includes(valor)) {
    erros.push({ campo: "etapa", motivo: `use um de: ${API_ETAPAS.join(", ")}` });
    return null;
  }
  return valor;
}
__name(apiEtapa, "apiEtapa");
function apiValor(valor, erros) {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0) {
    erros.push({ campo: "valor", motivo: "deve ser número maior ou igual a zero" });
    return null;
  }
  return valor;
}
__name(apiValor, "apiValor");
function apiData(valor, erros) {
  const valida = typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(valor + "T00:00:00Z")) && new Date(valor + "T00:00:00Z").toISOString().slice(0, 10) === valor;
  if (valor === null) return null;
  if (!valida) {
    erros.push({ campo: "data_followup", motivo: "use data ISO AAAA-MM-DD ou null" });
    return null;
  }
  return valor;
}
__name(apiData, "apiData");
function apiDeal(linha) {
  const out = {};
  for (const c of API_COLUNAS_DEAL) out[c] = linha[c] === void 0 ? null : linha[c];
  out.valor = linha.valor == null ? 0 : Number(linha.valor);
  return out;
}
__name(apiDeal, "apiDeal");
async function apiBuscarDeal(env, id) {
  return env.DB.prepare(`SELECT ${API_COLUNAS_DEAL.join(", ")} FROM deals WHERE id = ?`).bind(id).first();
}
__name(apiBuscarDeal, "apiBuscarDeal");
async function apiListarDeals(url, env) {
  const etapa = url.searchParams.get("etapa");
  if (etapa !== null && !API_ETAPAS.includes(etapa))
    return apiErro(400, "validation", [{ campo: "etapa", motivo: `use um de: ${API_ETAPAS.join(", ")}` }]);
  const params = [];
  let sql = `SELECT ${API_COLUNAS_DEAL.join(", ")} FROM deals`;
  if (etapa !== null) {
    sql += " WHERE etapa = ?";
    params.push(etapa);
  }
  sql += " ORDER BY criado_em DESC LIMIT ?";
  params.push(API_LIMITE_LISTA);
  const { results } = await env.DB.prepare(sql).bind(...params).all();
  return apiResp(results.map(apiDeal));
}
__name(apiListarDeals, "apiListarDeals");
async function apiCriarDeal(request, env) {
  const lido = await apiLerObjeto(request);
  if (lido.erro) return lido.erro;
  const c = lido.corpo;
  const erros = [];
  apiCamposExtras(c, API_CAMPOS_CRIAR, erros);
  const d = {
    nome: apiTexto("nome", c.nome, erros),
    empresa: apiTexto("empresa", c.empresa, erros),
    segmento: apiTexto("segmento", c.segmento, erros),
    etapa: c.etapa === void 0 ? "prospeccao" : apiEtapa(c.etapa, erros),
    valor: c.valor === void 0 ? 0 : apiValor(c.valor, erros),
    porta1: apiTexto("porta1", c.porta1, erros),
    porta2: apiTexto("porta2", c.porta2, erros),
    porta3: apiTexto("porta3", c.porta3, erros),
    proximo_passo: apiTexto("proximo_passo", c.proximo_passo, erros),
    data_followup: c.data_followup === void 0 ? null : apiData(c.data_followup, erros)
  };
  if (erros.length) return apiErro(400, "validation", erros);
  const id = crypto.randomUUID();
  const agora = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO deals (id, nome, empresa, segmento, etapa, valor, porta1, porta2, porta3, proximo_passo, data_followup, criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(id, d.nome, d.empresa, d.segmento, d.etapa, d.valor, d.porta1, d.porta2, d.porta3, d.proximo_passo, d.data_followup, agora, agora).run();
  return apiResp(apiDeal(await apiBuscarDeal(env, id)), 201);
}
__name(apiCriarDeal, "apiCriarDeal");
async function apiAtualizarDeal(request, env, id) {
  const lido = await apiLerObjeto(request);
  if (lido.erro) return lido.erro;
  const c = lido.corpo;
  const chaves = Object.keys(c);
  const erros = [];
  apiCamposExtras(c, API_CAMPOS_ATUALIZAR, erros);
  if (!chaves.length) erros.push({ campo: "corpo", motivo: "informe ao menos um campo" });
  const sets = [];
  const params = [];
  for (const k of chaves) {
    if (!API_CAMPOS_ATUALIZAR.includes(k)) continue;
    let valor;
    if (k === "etapa") valor = apiEtapa(c[k], erros);
    else if (k === "valor") valor = apiValor(c[k], erros);
    else if (k === "data_followup") valor = apiData(c[k], erros);
    else valor = apiTexto(k, c[k], erros);
    sets.push(`${k} = ?`);
    params.push(valor);
  }
  if (erros.length) return apiErro(400, "validation", erros);
  if (!(await apiBuscarDeal(env, id))) return apiErro(404, "not_found");
  sets.push("atualizado_em = ?");
  params.push(new Date().toISOString(), id);
  await env.DB.prepare(`UPDATE deals SET ${sets.join(", ")} WHERE id = ?`).bind(...params).run();
  return apiResp(apiDeal(await apiBuscarDeal(env, id)));
}
__name(apiAtualizarDeal, "apiAtualizarDeal");
async function apiNovaNota(request, env, id) {
  const lido = await apiLerObjeto(request);
  if (lido.erro) return lido.erro;
  const c = lido.corpo;
  const erros = [];
  apiCamposExtras(c, ["texto"], erros);
  let texto = null;
  if (c.texto === void 0 || c.texto === null) erros.push({ campo: "texto", motivo: "obrigatório" });
  else if (typeof c.texto !== "string") erros.push({ campo: "texto", motivo: "deve ser texto" });
  else {
    texto = c.texto.trim();
    if (!texto) erros.push({ campo: "texto", motivo: "obrigatório" });
    else if (texto.length > API_LIMITE_NOTA) erros.push({ campo: "texto", motivo: `máximo de ${API_LIMITE_NOTA} caracteres` });
  }
  if (erros.length) return apiErro(400, "validation", erros);
  if (!(await env.DB.prepare("SELECT id FROM deals WHERE id = ?").bind(id).first())) return apiErro(404, "not_found");
  const notaId = crypto.randomUUID();
  const agora = new Date().toISOString();
  await env.DB.prepare("INSERT INTO deal_notas (id, deal_id, texto, criado_em) VALUES (?,?,?,?)").bind(notaId, id, texto, agora).run();
  return apiResp({ id: notaId, deal_id: id, texto, criado_em: agora }, 201);
}
__name(apiNovaNota, "apiNovaNota");
async function apiListarClientes(env) {
  const { results } = await env.DB.prepare("SELECT id, nome, empresa, segmento FROM clientes ORDER BY nome LIMIT ?").bind(API_LIMITE_LISTA).all();
  return apiResp(results.map((r) => ({ id: r.id, nome: r.nome, empresa: r.empresa, segmento: r.segmento })));
}
__name(apiListarClientes, "apiListarClientes");
async function apiExterna(request, env, url) {
  const caminho = url.pathname;
  if (caminho === "/api/health") {
    if (request.method !== "GET") return apiErro(405, "method_not_allowed");
    return apiResp({ ok: true, service: "flowcrm-api" });
  }
  const m = /^\/api\/(deals|clients)(?:\/([^/]+)(?:\/(notes))?)?$/.exec(caminho);
  if (!m) return null;
  const [, recurso, idBruto, sub] = m;
  const situacao = await apiSituacaoChave(request, env);
  if (situacao === "indisponivel") return apiErro(503, "api_unavailable");
  if (situacao !== "ok") return apiErro(401, "unauthorized");
  let id = null;
  if (idBruto !== void 0) {
    try {
      id = decodeURIComponent(idBruto);
    } catch {
      return apiErro(404, "not_found");
    }
  }
  const metodo = request.method;
  try {
    if (recurso === "clients") {
      if (id !== null || sub) return apiErro(404, "not_found");
      return metodo === "GET" ? await apiListarClientes(env) : apiErro(405, "method_not_allowed");
    }
    if (sub === void 0) {
      if (id === null) {
        if (metodo === "GET") return await apiListarDeals(url, env);
        if (metodo === "POST") return await apiCriarDeal(request, env);
      } else {
        if (metodo === "GET") {
          const linha = await apiBuscarDeal(env, id);
          return linha ? apiResp(apiDeal(linha)) : apiErro(404, "not_found");
        }
        if (metodo === "PATCH") return await apiAtualizarDeal(request, env, id);
      }
    } else if (metodo === "POST") {
      return await apiNovaNota(request, env, id);
    }
    return apiErro(405, "method_not_allowed");
  } catch (e) {
    // Sem detalhes da falha na resposta e sem chave/cabeçalho no log.
    console.error("erro na API externa", e && e.message);
    return apiErro(500, "internal_error");
  }
}
__name(apiExterna, "apiExterna");
async function api(request, env, url) {
  const externa = await apiExterna(request, env, url);
  if (externa) return externa;
  const rota = url.pathname;
  const metodo = request.method;
  if (rota === "/api/public/livraria-pedidos") {
    const cors = corsPublico(request, env);
    if (metodo === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    if (metodo !== "POST")
      return resposta({ error: { message: "M\xE9todo n\xE3o permitido" } }, 405);
    await lerCorpoLimitado(request);
    return resposta(await pedidoPublico(request, env), 200, cors);
  }
  if (rota === "/api/webhooks/cal") {
    if (metodo !== "POST")
      return resposta({ error: { message: "M\xE9todo n\xE3o permitido" } }, 405);
    return resposta({ data: await webhookCal(request, env), error: null });
  }
  if (metodo !== "POST" && !(metodo === "GET" && rota === "/api/auth/session")) {
    return resposta({ error: { message: "M\xE9todo n\xE3o permitido" } }, 405);
  }
  await lerCorpoLimitado(request);
  switch (rota) {
    case "/api/auth/login":
      return resposta({ data: await login(request, env), error: null });
    case "/api/auth/session":
      return resposta({ data: await sessao(request, env), error: null });
    case "/api/auth/definir-senha":
      return resposta({ data: await definirSenhaInicial(request, env), error: null });
    case "/api/auth/trocar-senha":
      return resposta({ data: await trocarSenha(request, env), error: null });
    case "/api/auth/esqueci-senha":
      return resposta({ data: await esqueciSenha(request, env), error: null });
    case "/api/auth/redefinir-senha":
      return resposta({ data: await redefinirSenha(request, env), error: null });
    case "/api/nf/login":
      return resposta({ data: await nfLogin(request, env), error: null });
    case "/api/nf/cadastro":
      return resposta({ data: await nfCadastro(request, env), error: null });
    case "/api/admin/definir-acesso":
      return resposta({ data: await definirAcesso(request, env), error: null });
    case "/api/admin/criar-empresa":
      return resposta({ data: await criarEmpresa(request, env), error: null });
    case "/api/google/troca":
      return resposta({ data: await googleTroca(request, env), error: null });
    case "/api/google/refresh":
      return resposta({ data: await googleRefresh(request, env), error: null });
    case "/api/q": {
      const { user } = await autenticar(request, env);
      const req = await request.json().catch(() => null);
      if (!req || typeof req !== "object")
        throw new ErroApi("Pedido inv\xE1lido", "PGRST100", 400);
      return resposta({ data: await executar(env, user, req), error: null });
    }
    default:
      return resposta({ data: null, error: { message: "Rota n\xE3o encontrada", code: "404" } }, 404);
  }
}
__name(api, "api");
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await api(request, env, url);
      } catch (e) {
        return erro(e);
      }
    }
    return env.ASSETS.fetch(request);
  }
};
export {
  worker_default as default
};
//# sourceMappingURL=index.js.map

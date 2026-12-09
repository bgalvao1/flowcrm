// Cliente próprio: fala com o Worker da Cloudflare (D1). Mantém a mesma interface
// de consulta usada nas telas (from/select/eq/order/single...) e de auth (signInWithPassword...).
const SESSAO_KEY = 'flowcrm_sessao'
const ouvintesAuth = new Set()

function lerSessao() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSAO_KEY) || 'null')
    if (!s || !s.access_token) return null
    if (s.expires_at && s.expires_at * 1000 < Date.now()) { localStorage.removeItem(SESSAO_KEY); return null }
    return s
  } catch { return null }
}

function gravarSessao(s) {
  if (s) localStorage.setItem(SESSAO_KEY, JSON.stringify(s))
  else localStorage.removeItem(SESSAO_KEY)
  ouvintesAuth.forEach(cb => { try { cb(s ? 'SIGNED_IN' : 'SIGNED_OUT', s) } catch { /* ignora */ } })
}

async function enviarConsulta(req) {
  const token = lerSessao()?.access_token
  try {
    const r = await fetch('/api/q', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(req),
    })
    const j = await r.json().catch(() => null)
    if (!j) return { data: null, error: { message: 'Falha de conexão', code: String(r.status) } }
    if (j.error) return { data: null, error: j.error }
    return { data: j.data, error: null }
  } catch {
    return { data: null, error: { message: 'Falha de conexão', code: 'NETWORK' } }
  }
}

class Consulta {
  constructor(tabela) { this.req = { table: tabela, op: 'select', filters: [], order: [] } }
  select(colunas = '*') { this.req.select = colunas; return this }
  insert(v) { this.req.op = 'insert'; this.req.values = v; return this }
  upsert(v, opts = {}) { this.req.op = 'upsert'; this.req.values = v; if (opts.onConflict) this.req.onConflict = opts.onConflict; return this }
  update(v) { this.req.op = 'update'; this.req.values = v; return this }
  delete() { this.req.op = 'delete'; return this }
  _f(t, c, v) { this.req.filters.push({ t, c, v }); return this }
  eq(c, v) { return this._f('eq', c, v) }
  neq(c, v) { return this._f('neq', c, v) }
  gt(c, v) { return this._f('gt', c, v) }
  gte(c, v) { return this._f('gte', c, v) }
  lt(c, v) { return this._f('lt', c, v) }
  lte(c, v) { return this._f('lte', c, v) }
  like(c, v) { return this._f('like', c, v) }
  ilike(c, v) { return this._f('ilike', c, v) }
  is(c, v) { return this._f('is', c, v) }
  in(c, v) { return this._f('in', c, v) }
  contains(c, v) { return this._f('contains', c, v) }
  match(obj) { this.req.filters.push({ t: 'match', obj }); return this }
  not(c, op, v) { this.req.filters.push({ t: 'not', c, op, v }); return this }
  or(expr) { this.req.filters.push({ t: 'or', expr }); return this }
  order(c, opts = {}) { this.req.order.push({ c, asc: opts.ascending !== false, nullsFirst: opts.nullsFirst }); return this }
  limit(n) { this.req.limit = n; return this }
  single() { this.req.single = true; return this }
  maybeSingle() { this.req.single = 'maybe'; return this }
  then(ok, falha) { return enviarConsulta(this.req).then(ok, falha) }
  catch(falha) { return this.then(null, falha) }
}

const auth = {
  async signInWithPassword({ email, password }) {
    const r = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !j.data) {
      return { data: { user: null, session: null }, error: { message: j.error?.message || 'E-mail ou senha incorretos.', code: j.error?.code } }
    }
    const s = { access_token: j.data.access_token, expires_at: j.data.expires_at, user: j.data.user }
    gravarSessao(s)
    return { data: { user: s.user, session: s }, error: null }
  },
  async getSession() { return { data: { session: lerSessao() }, error: null } },
  async getUser() { return { data: { user: lerSessao()?.user ?? null }, error: null } },
  async setSession({ access_token, expires_at, user }) {
    const s = { access_token, expires_at: expires_at ?? null, user: user ?? null }
    gravarSessao(s)
    return { data: { session: s }, error: null }
  },
  async signOut() { gravarSessao(null); return { error: null } },
  onAuthStateChange(cb) {
    ouvintesAuth.add(cb)
    return { data: { subscription: { unsubscribe: () => ouvintesAuth.delete(cb) } } }
  },
}

export const supabase = { from: (tabela) => new Consulta(tabela), auth }

// ── CLIENTES ─────────────────────────────────────────────
export const clientesAPI = {
  listar: () => supabase.from('clientes').select('*').order('criado_em', { ascending: false }),
  buscar: (q) => supabase.from('clientes').select('*').or(`nome.ilike.%${q}%,status.ilike.%${q}%,segmento.ilike.%${q}%`),
  criar: (d) => supabase.from('clientes').insert(d).select().single(),
  atualizar: (id, d) => supabase.from('clientes').update({ ...d, atualizado_em: new Date().toISOString() }).eq('id', id).select().single(),
  deletar: (id) => supabase.from('clientes').delete().eq('id', id),
}

// ── PIPELINE ─────────────────────────────────────────────
export const pipelineAPI = {
  listar: () => supabase.from('deals').select('*, clientes(nome)').order('criado_em', { ascending: false }),
  criar: (d) => supabase.from('deals').insert(d).select().single(),
  moverEtapa: (id, etapa) => supabase.from('deals').update({ etapa, atualizado_em: new Date().toISOString() }).eq('id', id).select().single(),
  atualizar: (id, d) => supabase.from('deals').update({ ...d, atualizado_em: new Date().toISOString() }).eq('id', id).select().single(),
  deletar: (id) => supabase.from('deals').delete().eq('id', id),
}

// ── PROJETOS ─────────────────────────────────────────────
export const projetosAPI = {
  listar: () => supabase.from('projetos').select('*, clientes(nome, cor, iniciais), tarefas(*)').order('criado_em', { ascending: false }),
  criar: (d) => supabase.from('projetos').insert(d).select().single(),
  moverEtapa: (id, etapa) => supabase.from('projetos').update({ etapa, atualizado_em: new Date().toISOString() }).eq('id', id).select().single(),
}

export const tarefasAPI = {
  toggle: async (id, concluida, projetoId) => {
    await supabase.from('tarefas').update({ concluida }).eq('id', id)
    const { data: ts } = await supabase.from('tarefas').select('concluida').eq('projeto_id', projetoId)
    const pct = ts?.length ? Math.round(ts.filter(t => t.concluida).length / ts.length * 100) : 0
    await supabase.from('projetos').update({ progresso: pct }).eq('id', projetoId)
    return pct
  },
  criar: (projetoId, titulo) => supabase.from('tarefas').insert({ projeto_id: projetoId, titulo }).select().single(),
}

// ── FINANCEIRO ────────────────────────────────────────────
export const financeiroAPI = {
  recorrencias: () => supabase.from('recorrencias').select('*, clientes(nome, cor, iniciais)').eq('ativo', true).order('dia_vencimento'),
  lancamentos: (mes, ano) => {
    const ini = `${ano}-${String(mes).padStart(2,'0')}-01`
    const fim = `${ano}-${String(mes).padStart(2,'0')}-31`
    return supabase.from('lancamentos').select('*, clientes(nome)').gte('data_lancamento', ini).lte('data_lancamento', fim).order('data_lancamento', { ascending: false })
  },
  criarLancamento: (d) => supabase.from('lancamentos').insert(d).select().single(),
  atualizarStatus: (id, status) => supabase.from('lancamentos').update({ status }).eq('id', id),
}

// ── PROPOSTAS ─────────────────────────────────────────────
export const propostasAPI = {
  criar: (d) => supabase.from('propostas').insert(d).select().single(),
  listar: () => supabase.from('propostas').select('*, clientes(nome)').order('criado_em', { ascending: false }),
}

// ── MENSAGENS ─────────────────────────────────────────────
export const mensagensAPI = {
  listar: (clienteId) => supabase.from('mensagens').select('*').eq('cliente_id', clienteId).order('criado_em'),
  enviar: (clienteId, remetente, nome, texto) =>
    supabase.from('mensagens').insert({ cliente_id: clienteId, remetente, nome_remetente: nome, texto }).select().single(),
  assinar: (clienteId, cb) => {
    // Sem canal em tempo real: consulta novas mensagens a cada 4 segundos
    let ultimo = new Date().toISOString()
    const vistos = new Set()
    const timer = setInterval(async () => {
      const { data } = await supabase.from('mensagens').select('*').eq('cliente_id', clienteId).gt('criado_em', ultimo).order('criado_em')
      for (const m of data || []) {
        if (vistos.has(m.id)) continue
        vistos.add(m.id); ultimo = m.criado_em; cb(m)
      }
    }, 4000)
    return { unsubscribe: () => clearInterval(timer) }
  },
}

// ── ENTREGAS ──────────────────────────────────────────────
export const entregasAPI = {
  porProjeto: (projetoId) => supabase.from('entregas').select('*').eq('projeto_id', projetoId).order('criado_em', { ascending: false }),
  aprovar: (id) => supabase.from('entregas').update({ status: 'aprovado', data_aprovacao: new Date().toISOString().split('T')[0] }).eq('id', id),
  revisao: (id) => supabase.from('entregas').update({ status: 'revisao' }).eq('id', id),
}

// ── AUTH ──────────────────────────────────────────────────
export const authAPI = {
  login: (email, password) => supabase.auth.signInWithPassword({ email, password }),
  logout: () => supabase.auth.signOut(),
  getSession: () => supabase.auth.getSession(),
  onAuthChange: (cb) => supabase.auth.onAuthStateChange(cb),
}

// ── ONBOARDING ────────────────────────────────────────────
export const onboardingAPI = {
  listar: () => supabase.from('onboarding').select('*, clientes(nome, cor, iniciais), onboarding_steps(*)').order('criado_em', { ascending: false }),
  criar: (clienteId, titulo) => supabase.from('onboarding').insert({ cliente_id: clienteId, titulo }).select().single(),
  addStep: (onboardingId, step) => supabase.from('onboarding_steps').insert({ onboarding_id: onboardingId, ...step }).select().single(),
  toggleStep: (id, concluido) => supabase.from('onboarding_steps').update({ concluido }).eq('id', id),
  deleteStep: (id) => supabase.from('onboarding_steps').delete().eq('id', id),
}

// ── RELATÓRIOS ────────────────────────────────────────────
export const relatoriosAPI = {
  listar: () => supabase.from('relatorios').select('*, clientes(nome)').order('ano', { ascending: false }).order('mes', { ascending: false }),
  criar: (d) => supabase.from('relatorios').insert(d).select().single(),
  atualizar: (id, d) => supabase.from('relatorios').update(d).eq('id', id),
}

// ── TIMESHEET ─────────────────────────────────────────────
export const timesheetAPI = {
  listar: (mes, ano) => {
    const ini = `${ano}-${String(mes).padStart(2,'0')}-01`
    const fim = `${ano}-${String(mes).padStart(2,'0')}-31`
    return supabase.from('timesheet').select('*, projetos(nome), clientes(nome)').gte('data_registro', ini).lte('data_registro', fim).order('data_registro', { ascending: false })
  },
  criar: (d) => supabase.from('timesheet').insert(d).select().single(),
  deletar: (id) => supabase.from('timesheet').delete().eq('id', id),
}

// ── KNOWLEDGE BASE ────────────────────────────────────────
export const knowledgeAPI = {
  listar: () => supabase.from('knowledge_base').select('*').order('categoria').order('titulo'),
  criar: (d) => supabase.from('knowledge_base').insert(d).select().single(),
  atualizar: (id, d) => supabase.from('knowledge_base').update({ ...d, atualizado_em: new Date().toISOString() }).eq('id', id),
  deletar: (id) => supabase.from('knowledge_base').delete().eq('id', id),
}

// ── CONTEÚDO EDITORIAL ────────────────────────────────────
export const conteudoAPI = {
  listar: () => supabase.from('conteudo').select('*, clientes(nome, cor, iniciais)').order('data_publicacao', { ascending: true }),
  criar: (d) => supabase.from('conteudo').insert(d).select().single(),
  moverStatus: (id, status) => supabase.from('conteudo').update({ status }).eq('id', id),
  deletar: (id) => supabase.from('conteudo').delete().eq('id', id),
}

// ── INDICAÇÕES ────────────────────────────────────────────
export const indicacoesAPI = {
  listar: () => supabase.from('indicacoes').select('*, clientes_indicador:cliente_indicador_id(nome), clientes_indicado:cliente_indicado_id(nome)').order('criado_em', { ascending: false }),
  criar: (d) => supabase.from('indicacoes').insert(d).select().single(),
  atualizar: (id, d) => supabase.from('indicacoes').update(d).eq('id', id),
}

// ── PRECIFICAÇÃO ──────────────────────────────────────────
export const precificacaoAPI = {
  listar: () => supabase.from('servicos_preco').select('*').order('categoria').order('nome'),
  criar: (d) => supabase.from('servicos_preco').insert(d).select().single(),
  atualizar: (id, d) => supabase.from('servicos_preco').update(d).eq('id', id),
  deletar: (id) => supabase.from('servicos_preco').delete().eq('id', id),
}

// ── CAMPANHAS REATIVAÇÃO ──────────────────────────────────
export const reativacaoAPI = {
  clientes_inativos: (dias) => {
    const limite = new Date()
    limite.setDate(limite.getDate() - dias)
    return supabase.from('clientes').select('id, nome, cor, iniciais, status, atualizado_em').lt('atualizado_em', limite.toISOString()).eq('status', 'ativo').order('atualizado_em')
  },
  campanhas: () => supabase.from('campanhas_reativacao').select('*').order('criado_em', { ascending: false }),
  criar: (d) => supabase.from('campanhas_reativacao').insert(d).select().single(),
}

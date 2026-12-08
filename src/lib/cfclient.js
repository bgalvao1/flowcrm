// Cliente do FlowCRM para a API na Cloudflare. Imita o que o app usava do supabase-js
// (from().select().eq()..., auth.*, channel()) para as telas funcionarem sem reescrita.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const CHAVE = 'flowcrm_sessao_v1'

let sessao = lerSessao()
let validada = false
const ouvintes = new Set()

function lerSessao() {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE))
    if (s && s.access_token && s.expires_at * 1000 > Date.now()) return s
  } catch { /* sem sessão */ }
  return null
}

function sessaoPublica() {
  return sessao ? { access_token: sessao.access_token, expires_at: sessao.expires_at, user: sessao.user } : null
}

function definirSessao(s, evento) {
  sessao = s
  try { s ? localStorage.setItem(CHAVE, JSON.stringify(s)) : localStorage.removeItem(CHAVE) } catch { /* modo privado */ }
  const pub = sessaoPublica()
  ouvintes.forEach(cb => { try { cb(evento, pub) } catch { /* ouvinte com erro não derruba os outros */ } })
}

async function chamar(caminho, corpo, { metodo = 'POST', auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (auth && sessao) headers.Authorization = `Bearer ${sessao.access_token}`
  let res
  try {
    res = await fetch(BASE + caminho, { method: metodo, headers, body: metodo === 'GET' ? undefined : JSON.stringify(corpo ?? {}) })
  } catch {
    return { status: 0, data: null, error: { message: 'Falha de conexão. Tente novamente.', code: 'NETWORK' } }
  }
  let json = {}
  try { json = await res.json() } catch { /* corpo vazio */ }
  if (res.status === 401 && auth && sessao) definirSessao(null, 'SIGNED_OUT')
  return { status: res.status, data: json.data ?? null, error: json.error ?? (res.ok ? null : { message: 'Erro inesperado', code: String(res.status) }) }
}

// ── Consultas ─────────────────────────────────────────────
class Consulta {
  constructor(tabela) {
    this.req = { table: tabela, op: 'select', select: null, filters: [], order: [], limit: null, single: null, values: null, onConflict: null }
  }
  select(cols = '*') { this.req.select = cols; return this }
  insert(v) { this.req.op = 'insert'; this.req.values = v; return this }
  update(v) { this.req.op = 'update'; this.req.values = v; return this }
  delete() { this.req.op = 'delete'; return this }
  upsert(v, opts = {}) { this.req.op = 'upsert'; this.req.values = v; this.req.onConflict = opts.onConflict || null; return this }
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
  not(c, op, v) { this.req.filters.push({ t: 'not', c, op, v }); return this }
  or(expr) { this.req.filters.push({ t: 'or', expr }); return this }
  match(obj) { this.req.filters.push({ t: 'match', obj }); return this }
  filter(c, op, v) { return op === 'in' || op === 'is' || op in { eq: 1, neq: 1, gt: 1, gte: 1, lt: 1, lte: 1, like: 1, ilike: 1 } ? this._f(op, c, v) : this }
  order(c, { ascending = true, nullsFirst } = {}) { this.req.order.push({ c, asc: ascending, nullsFirst }); return this }
  limit(n) { this.req.limit = n; return this }
  single() { this.req.single = 'single'; return this }
  maybeSingle() { this.req.single = 'maybe'; return this }
  async _executar() {
    const r = await chamar('/api/q', this.req)
    if (r.error) return { data: null, error: r.error, status: r.status }
    return { data: r.data, error: null, status: r.status }
  }
  then(ok, falha) { return this._executar().then(ok, falha) }
}

// ── Assinaturas (sem tempo real no plano gratuito: consulta a cada 5 s) ──
class Canal {
  constructor() { this.regras = []; this.timer = null }
  on(_tipo, cfg, cb) { this.regras.push({ cfg, cb }); return this }
  subscribe() {
    const inicio = new Date().toISOString()
    for (const { cfg, cb } of this.regras) {
      const m = String(cfg.filter || '').match(/^([a-z_0-9]+)=eq\.(.+)$/)
      let ultimo = inicio
      const vistos = new Set()
      const rodar = async () => {
        if (!sessao) return
        let q = new Consulta(cfg.table).select('*').gt('criado_em', ultimo).order('criado_em')
        if (m) q = q.eq(m[1], m[2])
        const { data } = await q
        for (const linha of data || []) {
          if (vistos.has(linha.id)) continue
          vistos.add(linha.id)
          if (linha.criado_em > ultimo) ultimo = linha.criado_em
          cb({ eventType: 'INSERT', new: linha })
        }
      }
      this.timer = setInterval(rodar, 5000)
    }
    return this
  }
  unsubscribe() { clearInterval(this.timer); this.timer = null }
}

// ── Autenticação ──────────────────────────────────────────
const auth = {
  async signInWithPassword({ email, password }) {
    const r = await chamar('/api/auth/login', { email, password }, { auth: false })
    if (r.error || !r.data) return { data: { user: null, session: null }, error: { message: r.error?.message || 'Falha no login', code: r.error?.code } }
    definirSessao({ access_token: r.data.access_token, expires_at: r.data.expires_at, user: r.data.user }, 'SIGNED_IN')
    return { data: { user: r.data.user, session: sessaoPublica() }, error: null }
  },
  async signOut() {
    definirSessao(null, 'SIGNED_OUT')
    return { error: null }
  },
  async getSession() {
    if (sessao && !validada) {
      validada = true
      const r = await chamar('/api/auth/session', null, { metodo: 'GET' })
      if (r.data && sessao) {
        // o servidor devolve token novo quando o atual tem mais de 1 dia
        if (r.data.access_token) definirSessao({ access_token: r.data.access_token, expires_at: r.data.expires_at, user: r.data.user }, 'TOKEN_REFRESHED')
        else sessao.user = r.data.user
      }
    }
    return { data: { session: sessaoPublica() }, error: null }
  },
  async getUser() {
    return { data: { user: sessao ? sessao.user : null }, error: null }
  },
  onAuthStateChange(cb) {
    ouvintes.add(cb)
    queueMicrotask(() => cb('INITIAL_SESSION', sessaoPublica()))
    return { data: { subscription: { unsubscribe: () => ouvintes.delete(cb) } } }
  },
  async setSession() {
    return { data: { session: null }, error: { message: 'Não suportado nesta versão.' } }
  },
}

export function createClient() {
  return {
    from: tabela => new Consulta(tabela),
    auth,
    channel: () => new Canal(),
    removeChannel: canal => canal && canal.unsubscribe && canal.unsubscribe(),
  }
}

// Chamadas diretas às rotas da API que não são tabelas
export const api = {
  post: (caminho, corpo, opts) => chamar(caminho, corpo, opts),
}

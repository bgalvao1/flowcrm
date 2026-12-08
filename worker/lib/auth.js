// Login próprio: substitui o Supabase Auth. Usuários ficam na tabela `usuarios` do D1.
import { assinarJwt, verificarJwt, hashSenha, conferirSenha, iguais, sha256Hex, tokenAleatorio } from './crypto.js'
import { ErroApi } from './query.js'

const VALIDADE_TOKEN = 7 * 24 * 3600 // 7 dias
const RENOVAR_APOS = 24 * 3600 // devolve token novo se o atual tem mais de 1 dia
const MAX_FALHAS = 8
const BLOQUEIO_MS = 5 * 60 * 1000
const SENHA_MIN = 8
const RESET_VALIDADE_MS = 30 * 60 * 1000

export const PLANOS = {
  '1mes': { dias: 30, valor: 69.9 },
  '3meses': { dias: 90, valor: 97.0 },
  ilimitado: { dias: null, valor: 0 },
}

const iteracoes = env => Math.min(100000, Math.max(1000, parseInt(env.PBKDF2_ITER || '100000', 10) || 100000))
const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const lerJson = s => { try { return s ? JSON.parse(s) : {} } catch { return {} } }

export function usuarioPublico(u) {
  return {
    id: u.id,
    email: u.email,
    app_metadata: {
      role: u.papel,
      tenant: u.papel === 'empresa' ? 'saas' : undefined,
      empresa_id: u.empresa_id || undefined,
    },
    user_metadata: {},
  }
}

async function empresaAtiva(env, empresaId) {
  const e = await env.DB.prepare('SELECT status, plano, vencimento FROM crm_empresas WHERE id = ?').bind(empresaId).first()
  if (!e) return false
  if (e.status !== 'ativo') return false
  if (e.plano === 'ilimitado' || !e.vencimento) return true
  return e.vencimento >= hojeBR()
}

async function emitirSessao(env, u) {
  const { token, exp } = await assinarJwt(
    { sub: u.id, email: u.email, papel: u.papel, empresa_id: u.empresa_id || null },
    env.JWT_SECRET, VALIDADE_TOKEN)
  return { access_token: token, expires_at: exp, user: usuarioPublico(u) }
}

// Lê o token, confere o usuário no banco (conta removida perde acesso na hora)
// e, para empresas, confere plano/vencimento.
export async function autenticar(request, env) {
  if (!env.JWT_SECRET) throw new ErroApi('Servidor sem JWT_SECRET configurado', 'CONFIG', 503)
  const h = request.headers.get('Authorization') || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : ''
  const claims = await verificarJwt(token, env.JWT_SECRET)
  if (!claims) throw new ErroApi('Sessão inválida ou expirada', 'JWT', 401)
  const u = await env.DB.prepare('SELECT id, email, papel, empresa_id, distribuidor_id FROM usuarios WHERE id = ?').bind(claims.sub).first()
  if (!u) throw new ErroApi('Usuário não encontrado', 'JWT', 401)
  if (u.papel === 'empresa' && !(await empresaAtiva(env, u.empresa_id))) {
    throw new ErroApi('Acesso da empresa vencido ou bloqueado', 'EMPRESA_INATIVA', 403)
  }
  return { user: u, claims }
}

export async function login(request, env) {
  if (!env.JWT_SECRET) throw new ErroApi('Servidor sem JWT_SECRET configurado', 'CONFIG', 503)
  const corpo = await request.json().catch(() => ({}))
  const email = String(corpo.email || '').trim().toLowerCase()
  const senha = String(corpo.password || '')
  if (!email || !senha || senha.length > 200) throw new ErroApi('E-mail ou senha incorretos.', 'INVALID_LOGIN', 401)

  const u = await env.DB.prepare('SELECT * FROM usuarios WHERE email = ?').bind(email).first()
  const meta = lerJson(u && u.metadados)
  if (meta.bloqueado_ate && Date.parse(meta.bloqueado_ate) > Date.now()) {
    throw new ErroApi('Muitas tentativas. Aguarde alguns minutos.', 'LOCKED', 429)
  }

  let ok = false
  if (u && u.senha_hash) ok = await conferirSenha(senha, u.senha_hash)
  else await hashSenha(senha, iteracoes(env)) // gasta tempo parecido para não revelar se o e-mail existe

  if (!ok) {
    if (u) {
      meta.falhas = (meta.falhas || 0) + 1
      if (meta.falhas >= MAX_FALHAS) { meta.bloqueado_ate = new Date(Date.now() + BLOQUEIO_MS).toISOString(); meta.falhas = 0 }
      await env.DB.prepare('UPDATE usuarios SET metadados = ? WHERE id = ?').bind(JSON.stringify(meta), u.id).run()
    }
    throw new ErroApi('E-mail ou senha incorretos.', 'INVALID_LOGIN', 401)
  }

  if (u.papel === 'empresa' && !(await empresaAtiva(env, u.empresa_id))) {
    throw new ErroApi('Acesso da empresa vencido ou bloqueado', 'EMPRESA_INATIVA', 403)
  }
  delete meta.falhas; delete meta.bloqueado_ate
  await env.DB.prepare('UPDATE usuarios SET metadados = ?, ultimo_login_em = ? WHERE id = ?')
    .bind(JSON.stringify(meta), new Date().toISOString(), u.id).run()
  return emitirSessao(env, u)
}

export async function sessao(request, env) {
  const { user, claims } = await autenticar(request, env)
  const u = await env.DB.prepare('SELECT id, email, papel, empresa_id FROM usuarios WHERE id = ?').bind(user.id).first()
  const velho = Math.floor(Date.now() / 1000) - claims.iat > RENOVAR_APOS
  if (velho) return emitirSessao(env, u)
  return { access_token: null, expires_at: claims.exp, user: usuarioPublico(u) }
}

function validarSenhaNova(s) {
  if (typeof s !== 'string' || s.length < SENHA_MIN) throw new ErroApi(`A senha deve ter ao menos ${SENHA_MIN} caracteres.`, 'SENHA_FRACA', 400)
  if (s.length > 200) throw new ErroApi('Senha longa demais.', 'SENHA_FRACA', 400)
}

// Define a senha inicial de uma conta SEM senha (a do administrador), usando o código
// de ativação guardado como segredo no servidor. Não funciona se a conta já tem senha.
export async function definirSenhaInicial(request, env) {
  if (!env.BOOTSTRAP_CODE) throw new ErroApi('Ativação não configurada no servidor', 'CONFIG', 503)
  const c = await request.json().catch(() => ({}))
  const email = String(c.email || '').trim().toLowerCase()
  if (!iguais(String(c.code || '').trim(), String(env.BOOTSTRAP_CODE).trim())) throw new ErroApi('Código de ativação inválido', 'CODIGO', 403)
  validarSenhaNova(c.password)
  const u = await env.DB.prepare("SELECT id FROM usuarios WHERE email = ? AND papel = 'admin' AND senha_hash IS NULL").bind(email).first()
  if (!u) throw new ErroApi('Conta não encontrada ou já ativada', 'CODIGO', 403)
  const h = await hashSenha(c.password, iteracoes(env))
  await env.DB.prepare("UPDATE usuarios SET senha_hash = ?, senha_algoritmo = 'pbkdf2' WHERE id = ? AND senha_hash IS NULL").bind(h, u.id).run()
  return { ok: true }
}

export async function trocarSenha(request, env) {
  const { user } = await autenticar(request, env)
  const c = await request.json().catch(() => ({}))
  validarSenhaNova(c.nova_senha)
  const u = await env.DB.prepare('SELECT senha_hash FROM usuarios WHERE id = ?').bind(user.id).first()
  if (!(await conferirSenha(String(c.senha_atual || ''), u.senha_hash))) throw new ErroApi('Senha atual incorreta.', 'INVALID_LOGIN', 403)
  const h = await hashSenha(c.nova_senha, iteracoes(env))
  await env.DB.prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?').bind(h, user.id).run()
  return { ok: true }
}

// ── Recuperação de senha por e-mail ───────────────────────
async function enviarEmail(env, para, link) {
  if (!env.RESEND_API_KEY) return false
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM || 'FlowCRM <onboarding@resend.dev>',
      to: [para],
      subject: 'Redefinição de senha - FlowCRM',
      html: `<p>Recebemos um pedido para redefinir a senha do FlowCRM.</p><p><a href="${link}">Criar nova senha</a></p><p>O link vale por 30 minutos. Se não foi você, ignore este e-mail.</p>`,
    }),
  })
  return r.ok
}

export async function esqueciSenha(request, env) {
  const c = await request.json().catch(() => ({}))
  const email = String(c.email || '').trim().toLowerCase()
  const resposta = { ok: true } // sempre a mesma resposta, exista a conta ou não
  if (!email) return resposta
  const u = await env.DB.prepare('SELECT id FROM usuarios WHERE email = ?').bind(email).first()
  if (!u) return resposta
  const recente = await env.DB.prepare('SELECT 1 FROM password_reset_tokens WHERE email = ? AND criado_em > ?')
    .bind(email, new Date(Date.now() - 60 * 1000).toISOString()).first()
  if (recente) return resposta
  const token = tokenAleatorio(32)
  await env.DB.prepare('INSERT INTO password_reset_tokens (id, email, tabela, token, usado, expira_em, criado_em) VALUES (?,?,?,?,0,?,?)')
    .bind(crypto.randomUUID(), email, 'usuarios', await sha256Hex(token),
      new Date(Date.now() + RESET_VALIDADE_MS).toISOString(), new Date().toISOString()).run()
  // O link sempre aponta para este mesmo site (ignora base_url de outro domínio)
  const origem = new URL(request.url).origin
  let caminho = '/'
  try { const b = new URL(String(c.base_url || '')); if (b.origin === origem) caminho = b.pathname } catch { /* usa / */ }
  await enviarEmail(env, email, `${origem}${caminho}?reset=${encodeURIComponent(token)}`).catch(() => false)
  return resposta
}

export async function redefinirSenha(request, env) {
  const c = await request.json().catch(() => ({}))
  const hash = await sha256Hex(String(c.token || ''))
  const agora = new Date().toISOString()
  if (c.action === 'validate') {
    const t = await env.DB.prepare('SELECT 1 FROM password_reset_tokens WHERE token = ? AND usado = 0 AND expira_em > ?').bind(hash, agora).first()
    return { valid: !!t }
  }
  if (c.action === 'confirm') {
    validarSenhaNova(c.senha)
    // marca como usado e devolve o e-mail em um único comando (o link só funciona uma vez)
    const t = await env.DB.prepare('UPDATE password_reset_tokens SET usado = 1 WHERE token = ? AND usado = 0 AND expira_em > ? RETURNING email')
      .bind(hash, agora).first()
    if (!t) throw new ErroApi('Link inválido ou expirado', 'TOKEN', 400)
    const h = await hashSenha(c.senha, iteracoes(env))
    await env.DB.prepare("UPDATE usuarios SET senha_hash = ?, senha_algoritmo = 'pbkdf2', metadados = json_remove(COALESCE(metadados,'{}'), '$.falhas', '$.bloqueado_ate') WHERE email = ?")
      .bind(h, t.email).run()
    return { ok: true }
  }
  throw new ErroApi('Ação inválida', 'PGRST100', 400)
}

// ── Criar empresa cliente (substitui a Edge Function admin-criar-empresa) ──
export async function criarEmpresa(request, env) {
  const { user } = await autenticar(request, env)
  if (user.papel !== 'admin') throw new ErroApi('Apenas o administrador pode criar empresas', '42501', 403)
  const c = await request.json().catch(() => ({}))
  const nome = String(c.nome || '').trim()
  const email = String(c.email || '').trim().toLowerCase()
  const plano = PLANOS[c.plano] ? c.plano : null
  if (!nome || nome.length > 120 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !plano) throw new ErroApi('Dados inválidos', 'PGRST102', 400)
  validarSenhaNova(c.senha)
  const dup = await env.DB.prepare('SELECT 1 FROM usuarios WHERE email = ? UNION SELECT 1 FROM crm_empresas WHERE email = ?').bind(email, email).first()
  if (dup) throw new ErroApi('Este e-mail já está cadastrado', '23505', 409)
  const p = PLANOS[plano]
  let vencimento = null
  if (p.dias) { const d = new Date(Date.now() + p.dias * 86400000); vencimento = d.toISOString().split('T')[0] }
  const empresaId = crypto.randomUUID()
  const h = await hashSenha(c.senha, iteracoes(env))
  await env.DB.batch([
    env.DB.prepare('INSERT INTO crm_empresas (id, nome, email, plano, valor, status, vencimento) VALUES (?,?,?,?,?,?,?)')
      .bind(empresaId, nome, email, plano, p.valor, 'ativo', vencimento),
    env.DB.prepare("INSERT INTO usuarios (id, email, senha_hash, senha_algoritmo, papel, empresa_id, metadados) VALUES (?,?,?,'pbkdf2','empresa',?,?)")
      .bind(crypto.randomUUID(), email, h, empresaId, JSON.stringify({ origem: 'painel', nome })),
  ])
  return { ok: true, empresa_id: empresaId }
}

// Senhas (PBKDF2-SHA256 via WebCrypto) e tokens (JWT HS256). Sem dependências externas.
const enc = new TextEncoder()
const dec = new TextDecoder()

export function b64uEncode(bytes) {
  let s = ''
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64uDecode(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

// Comparação em tempo constante
export function iguais(a, b) {
  const x = typeof a === 'string' ? enc.encode(a) : a
  const y = typeof b === 'string' ? enc.encode(b) : b
  if (x.length !== y.length) return false
  let r = 0
  for (let i = 0; i < x.length; i++) r |= x[i] ^ y[i]
  return r === 0
}

export function tokenAleatorio(bytes = 32) {
  return b64uEncode(crypto.getRandomValues(new Uint8Array(bytes)))
}

export async function sha256Hex(texto) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(texto))
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('')
}

// ── Senhas ────────────────────────────────────────────────
// Formato: pbkdf2$sha256$<iterações>$<salt b64u>$<hash b64u>
// O Workers limita o PBKDF2 a 100.000 iterações; o número fica gravado no hash,
// então dá para mudar o padrão depois sem invalidar senhas antigas.
async function derivar(senha, salt, iteracoes) {
  const chave = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iteracoes }, chave, 256))
}

export async function hashSenha(senha, iteracoes = 100000) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const h = await derivar(senha, salt, iteracoes)
  return `pbkdf2$sha256$${iteracoes}$${b64uEncode(salt)}$${b64uEncode(h)}`
}

export async function conferirSenha(senha, guardado) {
  if (!guardado || typeof guardado !== 'string') return false
  const p = guardado.split('$')
  if (p.length !== 5 || p[0] !== 'pbkdf2' || p[1] !== 'sha256') return false
  const it = parseInt(p[2], 10)
  if (!Number.isFinite(it) || it < 1000 || it > 100000) return false
  const h = await derivar(senha, b64uDecode(p[3]), it)
  return iguais(h, b64uDecode(p[4]))
}

// ── JWT HS256 ─────────────────────────────────────────────
async function chaveHmac(segredo) {
  return crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function assinarJwt(payload, segredo, validadeSeg) {
  const agora = Math.floor(Date.now() / 1000)
  const corpo = { ...payload, iat: agora, exp: agora + validadeSeg }
  const cab = b64uEncode(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const pay = b64uEncode(enc.encode(JSON.stringify(corpo)))
  const sig = await crypto.subtle.sign('HMAC', await chaveHmac(segredo), enc.encode(`${cab}.${pay}`))
  return { token: `${cab}.${pay}.${b64uEncode(sig)}`, exp: corpo.exp, iat: corpo.iat }
}

export async function verificarJwt(token, segredo) {
  if (!token || typeof token !== 'string') return null
  const p = token.split('.')
  if (p.length !== 3) return null
  try {
    const cab = JSON.parse(dec.decode(b64uDecode(p[0])))
    if (cab.alg !== 'HS256') return null
    const ok = await crypto.subtle.verify('HMAC', await chaveHmac(segredo), b64uDecode(p[2]), enc.encode(`${p[0]}.${p[1]}`))
    if (!ok) return null
    const corpo = JSON.parse(dec.decode(b64uDecode(p[1])))
    if (!corpo.exp || corpo.exp < Math.floor(Date.now() / 1000)) return null
    return corpo
  } catch {
    return null
  }
}

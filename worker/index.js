// FlowCRM na Cloudflare: API (/api/*) + site estático (assets). Dados no D1.
import { autenticar, login, sessao, definirSenhaInicial, trocarSenha, esqueciSenha, redefinirSenha, criarEmpresa } from './lib/auth.js'
import { executar, ErroApi } from './lib/query.js'
import { webhookCal } from './lib/cal.js'
import { TABELAS } from './lib/schema.js'

const MAX_CORPO = 1024 * 1024 // 1 MB

function resposta(dados, status = 200, extra = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  })
}

function erro(e) {
  if (e instanceof ErroApi) return resposta({ data: null, error: { message: e.message, code: e.code } }, e.status)
  console.error('erro inesperado', e && e.stack || e)
  return resposta({ data: null, error: { message: 'Erro interno', code: 'XX000' } }, 500)
}

async function lerCorpoLimitado(request) {
  const tam = parseInt(request.headers.get('Content-Length') || '0', 10)
  if (tam > MAX_CORPO) throw new ErroApi('Pedido grande demais', 'PGRST102', 413)
}

// Pedido público: o site da livraria pode registrar um pedido PENDENTE (igual à regra antiga do Supabase)
async function pedidoPublico(request, env) {
  const c = await request.json().catch(() => ({}))
  const t = (v, n) => (v == null ? null : String(v).slice(0, n))
  const titulo = t(c.livro_titulo, 200)
  if (!titulo) throw new ErroApi('livro_titulo é obrigatório', 'PGRST102', 400)
  const preco = Number(c.livro_preco) || 0
  await env.DB.prepare('INSERT INTO livraria_pedidos (id, livro_titulo, livro_autor, livro_preco, status, cliente_nome, cliente_whatsapp, observacao) VALUES (?,?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), titulo, t(c.livro_autor, 200), preco, 'pendente', t(c.cliente_nome, 120), t(c.cliente_whatsapp, 30), t(c.observacao, 1000)).run()
  return { ok: true }
}

function corsPublico(request, env) {
  const origem = request.headers.get('Origin')
  const permitidas = (env.PUBLIC_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)
  if (origem && permitidas.includes(origem)) {
    return { 'Access-Control-Allow-Origin': origem, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' }
  }
  return {}
}

async function api(request, env, url) {
  const rota = url.pathname
  const metodo = request.method

  if (rota === '/api/health' && metodo === 'GET') return resposta({ ok: true, tabelas: Object.keys(TABELAS).length })

  if (rota === '/api/public/livraria-pedidos') {
    const cors = corsPublico(request, env)
    if (metodo === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (metodo !== 'POST') return resposta({ error: { message: 'Método não permitido' } }, 405)
    await lerCorpoLimitado(request)
    return resposta(await pedidoPublico(request, env), 200, cors)
  }

  if (rota === '/api/webhooks/cal') {
    if (metodo !== 'POST') return resposta({ error: { message: 'Método não permitido' } }, 405)
    return resposta({ data: await webhookCal(request, env), error: null })
  }

  if (metodo !== 'POST' && !(metodo === 'GET' && rota === '/api/auth/session')) {
    return resposta({ error: { message: 'Método não permitido' } }, 405)
  }
  await lerCorpoLimitado(request)

  switch (rota) {
    case '/api/auth/login': return resposta({ data: await login(request, env), error: null })
    case '/api/auth/session': return resposta({ data: await sessao(request, env), error: null })
    case '/api/auth/definir-senha': return resposta({ data: await definirSenhaInicial(request, env), error: null })
    case '/api/auth/trocar-senha': return resposta({ data: await trocarSenha(request, env), error: null })
    case '/api/auth/esqueci-senha': return resposta({ data: await esqueciSenha(request, env), error: null })
    case '/api/auth/redefinir-senha': return resposta({ data: await redefinirSenha(request, env), error: null })
    case '/api/admin/criar-empresa': return resposta({ data: await criarEmpresa(request, env), error: null })
    case '/api/q': {
      const { user } = await autenticar(request, env)
      const req = await request.json().catch(() => null)
      if (!req || typeof req !== 'object') throw new ErroApi('Pedido inválido', 'PGRST100', 400)
      return resposta({ data: await executar(env, user, req), error: null })
    }
    default:
      return resposta({ data: null, error: { message: 'Rota não encontrada', code: '404' } }, 404)
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) {
      try {
        return await api(request, env, url)
      } catch (e) {
        return erro(e)
      }
    }
    // Qualquer outra rota: site estático (o app React cuida das rotas internas)
    return env.ASSETS.fetch(request)
  },
}

// Motor de consultas: recebe o pedido JSON do cliente (compatível com a sintaxe do supabase-js)
// e executa no D1. Nomes de tabela/coluna só entram no SQL se existirem em schema.js;
// todos os valores vão como parâmetros (?), nunca concatenados.
import { TABELAS, FKS } from './schema.js'
import { acesso, colunasVisiveis, OCULTAS } from './policy.js'

const LIMITE_PADRAO = 1000
const LIMITE_MAX = 5000
const BLOCO_IN = 80 // o D1 aceita no máximo 100 parâmetros por consulta

export class ErroApi extends Error {
  constructor(message, code = 'PGRST000', status = 400) {
    super(message)
    this.code = code
    this.status = status
  }
}

const OPS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'LIKE', ilike: 'LIKE' }

// ── conversões de valor ───────────────────────────────────
function paraBanco(tipo, v) {
  if (v === undefined) return null
  if (v === null) return null
  if (tipo === 'bool') return v === true || v === 1 || v === 'true' || v === '1' ? 1 : 0
  if (tipo === 'json') return typeof v === 'string' ? v : JSON.stringify(v)
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'object') return JSON.stringify(v)
  return v
}

function doBanco(tipo, v) {
  if (v === null || v === undefined) return null
  if (tipo === 'bool') return v === 1 || v === true || v === '1'
  if (tipo === 'json') {
    if (typeof v !== 'string') return v
    try { return JSON.parse(v) } catch { return v }
  }
  return v
}

function linhaParaCliente(tabela, linha) {
  const cols = TABELAS[tabela]
  const ocultas = OCULTAS[tabela] || []
  const out = {}
  for (const [k, v] of Object.entries(linha)) {
    if (ocultas.includes(k)) continue
    out[k] = cols[k] ? doBanco(cols[k], v) : v
  }
  return out
}

function exigirColuna(tabela, col) {
  if (typeof col !== 'string' || !(col in TABELAS[tabela])) {
    throw new ErroApi(`Coluna inválida: ${tabela}.${String(col).slice(0, 60)}`, '42703')
  }
  return col
}

// ── select: parsing de "*, clientes(nome), alias:fk(nome)" ─
function dividirNivel0(str) {
  const partes = []
  let prof = 0
  let atual = ''
  for (const ch of str) {
    if (ch === '(') prof++
    if (ch === ')') prof--
    if (ch === ',' && prof === 0) { partes.push(atual.trim()); atual = '' } else atual += ch
  }
  if (atual.trim()) partes.push(atual.trim())
  return partes
}

export function interpretarSelect(base, str) {
  const itens = dividirNivel0(str && str.trim() ? str : '*')
  const colunas = []
  const embeds = []
  for (const item of itens) {
    const m = item.match(/^(?:([a-z_0-9]+):)?([a-z_0-9]+)\((.*)\)$/s)
    if (!m) {
      if (item === '*') colunas.push('*')
      else colunas.push(exigirColuna(base, item))
      continue
    }
    const [, alias, nome, interno] = m
    if (/\(/.test(interno)) throw new ErroApi('Junção aninhada não é suportada', 'PGRST100')
    let alvo, tipo, chave
    if (nome in (FKS[base] || {})) {
      // alias:coluna_fk(...)  -> muitos-para-um pela coluna indicada
      alvo = FKS[base][nome]; tipo = 'um'; chave = nome
    } else if (TABELAS[nome]) {
      const diretas = Object.entries(FKS[base] || {}).filter(([, t]) => t === nome).map(([c]) => c)
      const inversas = Object.entries(FKS[nome] || {}).filter(([, t]) => t === base).map(([c]) => c)
      if (diretas.length === 1) { alvo = nome; tipo = 'um'; chave = diretas[0] }
      else if (diretas.length === 0 && inversas.length === 1) { alvo = nome; tipo = 'muitos'; chave = inversas[0] }
      else throw new ErroApi(`Relação ambígua ou inexistente: ${base} -> ${nome}`, 'PGRST201')
    } else {
      throw new ErroApi(`Relação inexistente: ${base} -> ${nome}`, 'PGRST200')
    }
    embeds.push({ nome: alias || nome, alvo, tipo, chave, colunas: interpretarSelect(alvo, interno).colunas })
  }
  return { colunas, embeds }
}

function expandirColunas(tabela, colunas) {
  if (colunas.includes('*')) return colunasVisiveis(tabela)
  const ocultas = OCULTAS[tabela] || []
  return colunas.filter(c => !ocultas.includes(c))
}

// ── filtros ────────────────────────────────────────────────
function condicao(tabela, col, op, valor, params) {
  exigirColuna(tabela, col)
  const tipo = TABELAS[tabela][col]
  if (op === 'is') {
    if (valor === null || valor === 'null') return `"${col}" IS NULL`
    if (valor === true || valor === 'true') return `"${col}" = 1`
    if (valor === false || valor === 'false') return `"${col}" = 0`
    throw new ErroApi('Valor inválido para is', 'PGRST100')
  }
  if (op === 'in') {
    const lista = Array.isArray(valor) ? valor : String(valor).replace(/^\(|\)$/g, '').split(',')
    if (!lista.length) return '0'
    if (lista.length > BLOCO_IN) throw new ErroApi('Lista in() grande demais', 'PGRST100')
    lista.forEach(v => params.push(paraBanco(tipo, v)))
    return `"${col}" IN (${lista.map(() => '?').join(',')})`
  }
  if (!(op in OPS)) throw new ErroApi(`Operador inválido: ${op}`, 'PGRST100')
  params.push(paraBanco(tipo, valor))
  return `"${col}" ${OPS[op]} ?`
}

function condicaoOr(tabela, expr, params) {
  const partes = String(expr).split(',').map(s => s.trim()).filter(Boolean)
  const sqls = partes.map(p => {
    const m = p.match(/^([a-z_0-9]+)\.(not\.)?([a-z]+)\.(.*)$/s)
    if (!m) throw new ErroApi('Expressão or() inválida', 'PGRST100')
    const [, col, neg, op, val] = m
    const v = op === 'is' ? (val === 'null' ? null : val) : val
    const c = condicao(tabela, col, op, v, params)
    return neg ? `NOT (${c})` : `(${c})`
  })
  return `(${sqls.join(' OR ')})`
}

function montarWhere(tabela, filtros, escopo, params) {
  const partes = []
  for (const f of filtros || []) {
    switch (f.t) {
      case 'eq': case 'neq': case 'gt': case 'gte': case 'lt': case 'lte': case 'like': case 'ilike':
        partes.push(condicao(tabela, f.c, f.t, f.v, params)); break
      case 'is': case 'in':
        partes.push(condicao(tabela, f.c, f.t, f.v, params)); break
      case 'not':
        partes.push(`NOT (${condicao(tabela, f.c, f.op, f.v, params)})`); break
      case 'or':
        partes.push(condicaoOr(tabela, f.expr, params)); break
      case 'match':
        for (const [c, v] of Object.entries(f.obj || {})) partes.push(condicao(tabela, c, 'eq', v, params))
        break
      case 'contains': {
        exigirColuna(tabela, f.c)
        const itens = Array.isArray(f.v) ? f.v : [f.v]
        for (const it of itens) {
          params.push(it)
          partes.push(`EXISTS (SELECT 1 FROM json_each("${f.c}") WHERE value = ?)`)
        }
        break
      }
      default:
        throw new ErroApi(`Filtro inválido: ${f.t}`, 'PGRST100')
    }
  }
  if (escopo && escopo.coluna) {
    params.push(escopo.valor)
    partes.push(`"${escopo.coluna}" = ?`)
  }
  return partes.length ? ` WHERE ${partes.join(' AND ')}` : ''
}

function montarOrder(tabela, ordem) {
  if (!ordem || !ordem.length) return ''
  const itens = ordem.map(o => {
    exigirColuna(tabela, o.c)
    const asc = o.asc !== false
    // Postgres: ASC põe NULL por último, DESC põe NULL primeiro (SQLite é o inverso)
    const nulls = o.nullsFirst === true ? 'NULLS FIRST' : o.nullsFirst === false ? 'NULLS LAST' : asc ? 'NULLS LAST' : 'NULLS FIRST'
    return `"${o.c}" ${asc ? 'ASC' : 'DESC'} ${nulls}`
  })
  return ` ORDER BY ${itens.join(', ')}`
}

// ── junções (embeds) ───────────────────────────────────────
async function resolverEmbeds(env, user, tabela, linhas, embeds) {
  for (const e of embeds) {
    const esc = acesso(e.alvo, 'select', user)
    if (!esc) throw new ErroApi(`Sem acesso à relação ${e.alvo}`, '42501', 403)
    const pedidas = expandirColunas(e.alvo, e.colunas)
    const chaveAlvo = e.tipo === 'um' ? 'id' : e.chave
    const cols = [...new Set([...pedidas, chaveAlvo])]
    const valores = [...new Set(linhas.map(l => (e.tipo === 'um' ? l[e.chave] : l.id)).filter(v => v != null))]
    const mapa = new Map()
    for (let i = 0; i < valores.length; i += BLOCO_IN) {
      const bloco = valores.slice(i, i + BLOCO_IN)
      const params = [...bloco]
      let sql = `SELECT ${cols.map(c => `"${c}"`).join(',')} FROM "${e.alvo}" WHERE "${chaveAlvo}" IN (${bloco.map(() => '?').join(',')})`
      if (esc.coluna) { sql += ` AND "${esc.coluna}" = ?`; params.push(esc.valor) }
      const { results } = await env.DB.prepare(sql).bind(...params).all()
      for (const r of results) {
        const k = r[chaveAlvo]
        const limpa = linhaParaCliente(e.alvo, Object.fromEntries(pedidas.map(c => [c, r[c]])))
        if (e.tipo === 'um') mapa.set(k, limpa)
        else { if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push(limpa) }
      }
    }
    for (const l of linhas) {
      const k = e.tipo === 'um' ? l[e.chave] : l.id
      l[`__e_${e.nome}`] = e.tipo === 'um' ? (mapa.get(k) ?? null) : (mapa.get(k) ?? [])
    }
  }
}

function projetar(tabela, brutas, colunasPedidas, embeds) {
  const visiveis = expandirColunas(tabela, colunasPedidas)
  return brutas.map(l => {
    const o = linhaParaCliente(tabela, Object.fromEntries(visiveis.map(c => [c, l[c]])))
    for (const e of embeds) o[e.nome] = l[`__e_${e.nome}`]
    return o
  })
}

// ── execução ───────────────────────────────────────────────
function mapearErroSql(err) {
  const msg = String(err && err.message || err)
  if (/UNIQUE constraint failed/i.test(msg)) return new ErroApi(msg, '23505', 409)
  if (/FOREIGN KEY constraint failed/i.test(msg)) return new ErroApi(msg, '23503', 409)
  if (/CHECK constraint failed/i.test(msg)) return new ErroApi(msg, '23514', 400)
  if (/NOT NULL constraint failed/i.test(msg)) return new ErroApi(msg, '23502', 400)
  return new ErroApi('Erro ao executar a consulta', 'XX000', 500)
}

function aplicarSingle(linhas, modo) {
  if (!modo) return linhas
  if (modo === 'maybe') {
    if (linhas.length > 1) throw new ErroApi('JSON object requested, multiple rows returned', 'PGRST116', 406)
    return linhas[0] ?? null
  }
  if (linhas.length !== 1) throw new ErroApi('JSON object requested, multiple (or no) rows returned', 'PGRST116', 406)
  return linhas[0]
}

function prepararLinha(tabela, valores, escopo) {
  const tipos = TABELAS[tabela]
  const cols = []
  const params = []
  const v = { ...valores }
  if ('id' in tipos && (v.id === undefined || v.id === null)) v.id = crypto.randomUUID()
  if (escopo && escopo.coluna && escopo.coluna !== 'id') v[escopo.coluna] = escopo.valor
  for (const [c, val] of Object.entries(v)) {
    if (val === undefined) continue
    exigirColuna(tabela, c)
    cols.push(c)
    params.push(paraBanco(tipos[c], val))
  }
  if (!cols.length) throw new ErroApi('Nenhum valor para gravar', 'PGRST102')
  return { cols, params }
}

export async function executar(env, user, req) {
  const tabela = req.table
  const op = req.op
  if (!['select', 'insert', 'update', 'delete', 'upsert'].includes(op)) throw new ErroApi('Operação inválida', 'PGRST100')
  const escopo = acesso(tabela, op, user)
  if (!escopo) throw new ErroApi('Sem permissão para esta tabela', '42501', 403)

  try {
    // ---------- SELECT ----------
    if (op === 'select') {
      const { colunas, embeds } = interpretarSelect(tabela, req.select)
      const pedidas = expandirColunas(tabela, colunas)
      const chaves = new Set(pedidas)
      for (const e of embeds) chaves.add(e.tipo === 'um' ? e.chave : 'id')
      const params = []
      let sql = `SELECT ${[...chaves].map(c => `"${c}"`).join(',')} FROM "${tabela}"`
      sql += montarWhere(tabela, req.filters, escopo, params)
      sql += montarOrder(tabela, req.order)
      const lim = Math.min(Number.isInteger(req.limit) && req.limit > 0 ? req.limit : LIMITE_PADRAO, LIMITE_MAX)
      sql += ` LIMIT ${lim}`
      const { results } = await env.DB.prepare(sql).bind(...params).all()
      const brutas = results
      await resolverEmbeds(env, user, tabela, brutas, embeds)
      return aplicarSingle(projetar(tabela, brutas, colunas, embeds), req.single)
    }

    // ---------- INSERT / UPSERT ----------
    if (op === 'insert' || op === 'upsert') {
      const lista = Array.isArray(req.values) ? req.values : [req.values]
      if (!lista.length || lista.some(v => !v || typeof v !== 'object')) throw new ErroApi('Valores inválidos', 'PGRST102')
      if (lista.length > 200) throw new ErroApi('Lote grande demais', 'PGRST102')
      const stmts = lista.map(valores => {
        const { cols, params } = prepararLinha(tabela, valores, escopo)
        let sql = `INSERT INTO "${tabela}" (${cols.map(c => `"${c}"`).join(',')}) VALUES (${cols.map(() => '?').join(',')})`
        if (op === 'upsert') {
          const alvo = (req.onConflict ? String(req.onConflict).split(',') : ['id']).map(c => exigirColuna(tabela, c.trim()))
          const atualizar = cols.filter(c => !alvo.includes(c) && c !== 'id')
          sql += ` ON CONFLICT (${alvo.map(c => `"${c}"`).join(',')}) DO ` +
            (atualizar.length ? `UPDATE SET ${atualizar.map(c => `"${c}" = excluded."${c}"`).join(', ')}` : 'NOTHING')
        }
        sql += ' RETURNING *'
        return env.DB.prepare(sql).bind(...params)
      })
      const res = await env.DB.batch(stmts)
      const linhas = res.flatMap(r => r.results || [])
      if (req.select == null) return null
      const { colunas, embeds } = interpretarSelect(tabela, req.select)
      await resolverEmbeds(env, user, tabela, linhas, embeds)
      return aplicarSingle(projetar(tabela, linhas, colunas, embeds), req.single)
    }

    // ---------- UPDATE / DELETE ----------
    if (!req.filters || !req.filters.length) throw new ErroApi('Atualizar/apagar exige ao menos um filtro', 'PGRST106')
    const params = []
    let sql
    if (op === 'update') {
      const v = { ...req.values }
      delete v.id
      if (escopo && escopo.coluna) delete v[escopo.coluna]
      const cols = Object.keys(v).filter(c => v[c] !== undefined)
      if (!cols.length) throw new ErroApi('Nenhum valor para atualizar', 'PGRST102')
      const sets = cols.map(c => {
        exigirColuna(tabela, c)
        params.push(paraBanco(TABELAS[tabela][c], v[c]))
        return `"${c}" = ?`
      })
      sql = `UPDATE "${tabela}" SET ${sets.join(', ')}`
    } else {
      sql = `DELETE FROM "${tabela}"`
    }
    sql += montarWhere(tabela, req.filters, escopo, params) + ' RETURNING *'
    const { results } = await env.DB.prepare(sql).bind(...params).all()
    if (req.select == null) return null
    const { colunas, embeds } = interpretarSelect(tabela, req.select)
    await resolverEmbeds(env, user, tabela, results, embeds)
    return aplicarSingle(projetar(tabela, results, colunas, embeds), req.single)
  } catch (err) {
    if (err instanceof ErroApi) throw err
    throw mapearErroSql(err)
  }
}

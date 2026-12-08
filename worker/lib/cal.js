// Recebe os avisos (webhooks) do Cal.com e registra no CRM da agência:
//   BOOKING_CREATED      -> cliente (prospect / Novo Lead) + evento na Agenda + negócio no Pipeline
//   BOOKING_RESCHEDULED  -> atualiza data e horário do evento
//   BOOKING_CANCELLED    -> marca o evento como cancelado
// A assinatura (x-cal-signature-256 = HMAC-SHA256 em hexadecimal do corpo) é obrigatória.
import { iguais } from './crypto.js'
import { ErroApi } from './query.js'

const enc = new TextEncoder()
const FUSO_PADRAO = 'America/Sao_Paulo'
const ORGANIZADOR_PADRAO = 'Bruno Galvão'

async function hmacHex(segredo, bytes) {
  const chave = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', chave, bytes))
  return Array.from(sig, b => b.toString(16).padStart(2, '0')).join('')
}

const txt = (v, n) => (v == null ? null : String(v).trim().slice(0, n) || null)

function fusoValido(z) {
  try { new Intl.DateTimeFormat('en-CA', { timeZone: z }); return z } catch { return FUSO_PADRAO }
}

// ISO (UTC) -> { data: 'AAAA-MM-DD', horario: 'HH:MM' } no fuso do organizador
function dataHora(iso, fuso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) throw new ErroApi('Data do agendamento inválida', 'PGRST102', 400)
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).map(x => [x.type, x.value])
  )
  return { data: `${p.year}-${p.month}-${p.day}`, horario: `${p.hour}:${p.minute}` }
}

function iniciais(nome) {
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean)
  return ((partes[0]?.[0] || '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase() || null
}

function extrair(payload) {
  const convidado = (payload.attendees && payload.attendees[0]) || {}
  const resp = payload.responses || {}
  const valor = k => (resp[k] && typeof resp[k] === 'object' ? resp[k].value : resp[k])
  const email = txt(convidado.email || valor('email'), 200)
  const nome = txt(convidado.name || valor('name'), 120) || (email ? email.split('@')[0] : 'Contato Cal.com')
  const whatsapp = txt(convidado.phoneNumber || valor('attendeePhoneNumber') || valor('phone') || valor('whatsapp'), 30)
  const organizador = payload.organizer || {}
  const fuso = fusoValido(organizador.timeZone || FUSO_PADRAO)
  const link = txt((payload.metadata && payload.metadata.videoCallUrl) || (payload.videoCallData && payload.videoCallData.url) || payload.location, 500)
  return {
    uid: txt(payload.uid, 100),
    rescheduleUid: txt(payload.rescheduleUid, 100),
    email: email ? email.toLowerCase() : null,
    nome, whatsapp, link, fuso,
    notas: txt(payload.additionalNotes, 1000),
    organizador: txt(organizador.name, 120) || ORGANIZADOR_PADRAO,
    inicio: payload.startTime,
  }
}

function descricaoEvento(d) {
  return [
    'Agendado pelo Cal.com.',
    d.email && `E-mail: ${d.email}`,
    d.whatsapp && `Telefone: ${d.whatsapp}`,
    d.link && `Link: ${d.link}`,
    d.notas && `Observações do convidado: ${d.notas}`,
  ].filter(Boolean).join('\n')
}

async function criar(env, d) {
  if (!d.uid) throw new ErroApi('Agendamento sem identificador', 'PGRST102', 400)
  const existente = await env.DB.prepare('SELECT 1 FROM cal_reservas WHERE uid = ?').bind(d.uid).first()
  if (existente) return { ok: true, duplicado: true }
  const { data, horario } = dataHora(d.inicio, d.fuso)

  // cliente: reaproveita pelo e-mail; senão cria como prospect / Novo Lead
  let clienteId = null
  if (d.email) {
    const c = await env.DB.prepare('SELECT id FROM clientes WHERE lower(email) = ? LIMIT 1').bind(d.email).first()
    if (c) clienteId = c.id
  }
  const ops = []
  const novoCliente = !clienteId
  if (novoCliente) {
    clienteId = crypto.randomUUID()
    ops.push(env.DB.prepare(
      "INSERT INTO clientes (id, nome, email, whatsapp, status, status_comercial, iniciais, observacoes) VALUES (?,?,?,?,'prospect','Novo Lead',?,?)"
    ).bind(clienteId, d.nome, d.email, d.whatsapp, iniciais(d.nome), 'Origem: agendamento do bate-papo no Cal.com'))
  }

  // negócio no Pipeline: só se o cliente não tiver outro negócio em andamento
  let dealId = null
  const aberto = novoCliente ? null : await env.DB.prepare("SELECT id FROM deals WHERE cliente_id = ? AND etapa NOT IN ('fechado','perdido') LIMIT 1").bind(clienteId).first()
  if (!aberto) {
    dealId = crypto.randomUUID()
    ops.push(env.DB.prepare(
      "INSERT INTO deals (id, cliente_id, nome, etapa, valor, tag, tag_label) VALUES (?,?,?,'prospeccao',0,'tag-blue','Bate-papo')"
    ).bind(dealId, clienteId, d.nome))
  }

  const eventoId = crypto.randomUUID()
  ops.push(env.DB.prepare(
    "INSERT INTO eventos (id, titulo, tipo, data, horario, cliente_id, participantes, descricao, status) VALUES (?,?, 'Reunião Online', ?,?,?,?,?, 'agendado')"
  ).bind(eventoId, `Bate-papo com ${d.nome}`, data, horario, clienteId, JSON.stringify([d.organizador, d.nome]), descricaoEvento(d)))
  ops.push(env.DB.prepare('INSERT INTO cal_reservas (uid, evento_id, cliente_id, deal_id) VALUES (?,?,?,?)').bind(d.uid, eventoId, clienteId, dealId))
  await env.DB.batch(ops)
  return { ok: true, evento_id: eventoId, cliente_novo: novoCliente, negocio_criado: !!dealId }
}

async function remarcar(env, d) {
  const antigo = d.rescheduleUid || d.uid
  const r = await env.DB.prepare('SELECT uid, evento_id FROM cal_reservas WHERE uid = ?').bind(antigo).first()
  if (!r) return criar(env, d) // não conhecíamos o agendamento original: registra como novo
  const { data, horario } = dataHora(d.inicio, d.fuso)
  const ops = [
    env.DB.prepare("UPDATE eventos SET data = ?, horario = ?, status = 'agendado' WHERE id = ?").bind(data, horario, r.evento_id),
  ]
  if (d.uid && d.uid !== r.uid) ops.push(env.DB.prepare('UPDATE cal_reservas SET uid = ? WHERE uid = ?').bind(d.uid, r.uid))
  await env.DB.batch(ops)
  return { ok: true, remarcado: true }
}

async function cancelar(env, d) {
  const r = await env.DB.prepare('SELECT evento_id FROM cal_reservas WHERE uid = ?').bind(d.uid).first()
  if (!r) return { ok: true, ignorado: 'agendamento desconhecido' }
  await env.DB.prepare("UPDATE eventos SET status = 'cancelado' WHERE id = ?").bind(r.evento_id).run()
  return { ok: true, cancelado: true }
}

export async function webhookCal(request, env) {
  if (!env.CAL_WEBHOOK_SECRET) throw new ErroApi('Webhook do Cal.com não configurado', 'CONFIG', 503)
  const bruto = await request.arrayBuffer()
  if (bruto.byteLength > 512 * 1024) throw new ErroApi('Pedido grande demais', 'PGRST102', 413)
  const recebida = (request.headers.get('x-cal-signature-256') || '').trim().toLowerCase()
  const esperada = await hmacHex(String(env.CAL_WEBHOOK_SECRET).trim(), new Uint8Array(bruto))
  if (!iguais(recebida, esperada)) throw new ErroApi('Assinatura inválida', 'ASSINATURA', 401)

  let corpo
  try { corpo = JSON.parse(new TextDecoder().decode(bruto)) } catch { throw new ErroApi('JSON inválido', 'PGRST100', 400) }
  const gatilho = corpo.triggerEvent
  const payload = corpo.payload || {}
  if (gatilho === 'PING') return { ok: true, pong: true }
  if (!['BOOKING_CREATED', 'BOOKING_RESCHEDULED', 'BOOKING_CANCELLED'].includes(gatilho)) return { ok: true, ignorado: gatilho || 'sem gatilho' }
  const d = extrair(payload)
  if (gatilho === 'BOOKING_CREATED') return criar(env, d)
  if (gatilho === 'BOOKING_RESCHEDULED') return remarcar(env, d)
  return cancelar(env, d)
}

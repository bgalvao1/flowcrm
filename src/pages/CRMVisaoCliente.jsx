import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabase.js'
import { toast } from '../lib/toast.js'

// Visão cliente enxuta (perfis cliente_ativo e cliente_assinante).
// Só lê e grava dados da própria empresa: o servidor já filtra por empresa_id.
// Enxugar é esconder, não apagar: as telas antigas continuam no código.

// Número de WhatsApp da BGM para a tela de continuidade. Preencher antes de publicar (ex.: '5581999999999').
export const WHATSAPP_BGM = null

const C = {
  bg0: '#0A0D0B', bg1: '#0E1310', bg2: '#131A15', bg3: '#1A231C',
  border: '#1E2821', border2: '#2B382F',
  text1: '#EEF3EE', text2: '#9CAC9F', text3: '#5D6C60',
  accent: '#E2C078', onAccent: '#181208',
  green: '#3DCE8C', amber: '#EFB454', red: '#E8645B', sky: '#5FB7E8',
  grad: 'linear-gradient(135deg, #E2C078, #D98E4A)',
}
const S = {
  inp: { width: '100%', background: C.bg3, border: `1px solid ${C.border2}`, borderRadius: 7, padding: '8px 12px', color: C.text1, fontSize: 12, outline: 'none', fontFamily: 'DM Sans, sans-serif', boxSizing: 'border-box' },
  lbl: { fontSize: 10, color: C.text3, display: 'block', marginBottom: 4, letterSpacing: '0.8px', textTransform: 'uppercase', fontWeight: 600 },
  card: { background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 10, padding: 16 },
  btn: { background: C.grad, border: 'none', borderRadius: 7, padding: '8px 16px', fontSize: 12, fontWeight: 700, color: C.onAccent, cursor: 'pointer' },
  btnGhost: { background: 'none', border: `1px solid ${C.border2}`, borderRadius: 7, padding: '7px 14px', fontSize: 12, color: C.text2, cursor: 'pointer', textDecoration: 'none', display: 'inline-block' },
}

// Cinco etapas da visão enxuta. Cada uma grava uma etapa interna já existente.
export const ETAPAS_ENXUTAS = [
  { id: 'novo', label: 'Novo', grava: 'prospeccao', cor: '#8B9A8E' },
  { id: 'conversa', label: 'Em conversa', grava: 'contato', cor: C.sky },
  { id: 'orcamento', label: 'Orçamento', grava: 'proposta', cor: C.amber },
  { id: 'fechado', label: 'Fechado', grava: 'fechado', cor: C.green },
  { id: 'perdido', label: 'Perdido', grava: 'perdido', cor: C.red },
]

// Leads antigos com etapas internas diferentes são mostrados na coluna equivalente.
export function etapaVisivel(etapa) {
  if (etapa === 'contato' || etapa === 'qualificacao') return 'conversa'
  if (etapa === 'proposta' || etapa === 'negociacao') return 'orcamento'
  if (etapa === 'fechado' || etapa === 'perdido') return etapa
  return 'novo'
}

const ABERTOS = (l) => !['fechado', 'perdido'].includes(etapaVisivel(l.etapa))

function hojeISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function diasDesde(iso) {
  if (!iso) return null
  const t = new Date(String(iso).length <= 10 ? iso + 'T12:00:00' : iso)
  if (isNaN(t)) return null
  return Math.floor((Date.now() - t.getTime()) / 86400000)
}

// Data da última conversa: o próprio contato, ou a última alteração do lead.
function ultimaConversa(l) {
  return l.ultimo_contato || l.atualizado_em || l.criado_em || null
}

function linkWhatsApp(numero, texto = '') {
  const d = String(numero || '').replace(/\D/g, '')
  if (!d) return null
  const completo = d.startsWith('55') ? d : '55' + d
  return `https://wa.me/${completo}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
}

function formatarData(iso) {
  if (!iso) return '—'
  const s = String(iso)
  const t = s.length <= 10 ? new Date(s + 'T12:00:00') : new Date(s)
  return isNaN(t) ? s : t.toLocaleDateString('pt-BR')
}

function Titulo({ children }) {
  return <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 18, fontWeight: 700, color: C.text1, marginBottom: 16 }}>{children}</div>
}

// ── Início ────────────────────────────────────────────────
function Inicio({ leads, tarefas, irPara }) {
  const hoje = hojeISO()
  const abertos = leads.filter(ABERTOS)
  const novas = leads.filter(l => { const d = diasDesde(l.criado_em); return d !== null && d <= 7 })
  const followHoje = abertos.filter(l => l.proximo_followup && String(l.proximo_followup).slice(0, 10) === hoje)
  const tarefasHoje = tarefas.filter(t => !t.concluida && t.data_limite && String(t.data_limite).slice(0, 10) === hoje)
  const paraReativar = abertos.filter(l => { const d = diasDesde(ultimaConversa(l)); return d !== null && d >= 7 })
  const mes = hoje.slice(0, 7)
  const vendasMes = leads.filter(l => etapaVisivel(l.etapa) === 'fechado' && String(l.atualizado_em || '').slice(0, 7) === mes)
  const valorMes = vendasMes.reduce((a, l) => a + Number(l.valor || 0), 0)

  const cards = [
    { k: 'Conversas novas (7 dias)', v: novas.length, ir: 'pipeline' },
    { k: 'Follow-ups de hoje', v: followHoje.length + tarefasHoje.length, ir: 'tarefas' },
    { k: 'Clientes para reativar', v: paraReativar.length, ir: 'reativacao' },
    { k: 'Vendas no mês', v: vendasMes.length, sub: valorMes ? `${valorMes.toLocaleString('pt-BR')} em valor` : null, ir: 'pipeline' },
  ]
  return (
    <div>
      <Titulo>Início</Titulo>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        {cards.map(c => (
          <button key={c.k} onClick={() => irPara(c.ir)} style={{ ...S.card, textAlign: 'left', cursor: 'pointer' }}>
            <div style={{ fontSize: 11, color: C.text3, marginBottom: 8 }}>{c.k}</div>
            <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 28, fontWeight: 700, color: C.accent }}>{c.v}</div>
            {c.sub && <div style={{ fontSize: 11, color: C.text2, marginTop: 4 }}>{c.sub}</div>}
          </button>
        ))}
      </div>
      {followHoje.length + tarefasHoje.length > 0 && (
        <div style={{ ...S.card, marginTop: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.text1, marginBottom: 8 }}>Para hoje</div>
          {followHoje.map(l => <div key={l.id} style={{ fontSize: 12, color: C.text2, padding: '4px 0' }}>Retorno: {l.nome}{l.proximo_passo ? ` · ${l.proximo_passo}` : ''}</div>)}
          {tarefasHoje.map(t => <div key={t.id} style={{ fontSize: 12, color: C.text2, padding: '4px 0' }}>Tarefa: {t.titulo}</div>)}
        </div>
      )}
    </div>
  )
}

// ── Pipeline ──────────────────────────────────────────────
const FORM_VAZIO = { nome: '', whatsapp: '', origem: '', proximo_passo: '', proximo_followup: '', etapa: 'novo', observacao: '' }

function Pipeline({ empresaId, leads, recarregar }) {
  const [form, setForm] = useState(null)
  const [salvando, setSalvando] = useState(false)

  async function mover(id, etapaId) {
    const alvo = ETAPAS_ENXUTAS.find(e => e.id === etapaId)
    const { error } = await supabase.from('crm_leads').update({ etapa: alvo.grava, atualizado_em: new Date().toISOString() }).eq('id', id)
    if (error) return toast.error('Não foi possível mover: ' + (error.message || 'erro'))
    recarregar()
  }

  async function salvar() {
    if (!form.nome.trim()) return toast.error('Informe o nome.')
    setSalvando(true)
    const alvo = ETAPAS_ENXUTAS.find(e => e.id === form.etapa)
    const dados = {
      empresa_id: empresaId, nome: form.nome.trim(), whatsapp: form.whatsapp || null, origem: form.origem || null,
      proximo_passo: form.proximo_passo || null, proximo_followup: form.proximo_followup || null,
      observacao: form.observacao || null, etapa: alvo.grava, criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString(),
    }
    const { error } = await supabase.from('crm_leads').insert(dados)
    setSalvando(false)
    if (error) return toast.error('Não foi possível salvar: ' + (error.message || 'erro'))
    toast.success('Cliente adicionado')
    setForm(null)
    recarregar()
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Titulo>Pipeline</Titulo>
        <button style={S.btn} onClick={() => setForm({ ...FORM_VAZIO })}>+ Novo cliente</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(190px, 1fr))', gap: 10, overflowX: 'auto' }}>
        {ETAPAS_ENXUTAS.map(et => {
          const col = leads.filter(l => etapaVisivel(l.etapa) === et.id)
          return (
            <div key={et.id} style={{ background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 10, padding: 10, minHeight: 120 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: et.cor, marginBottom: 10 }}>
                <span>{et.label}</span><span style={{ color: C.text3 }}>{col.length}</span>
              </div>
              {col.map(l => {
                const wa = linkWhatsApp(l.whatsapp)
                return (
                  <div key={l.id} style={{ background: C.bg3, border: `1px solid ${C.border2}`, borderRadius: 8, padding: 10, marginBottom: 8 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: C.text1 }}>{l.nome}</div>
                    {wa && <a href={wa} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: C.green, textDecoration: 'none' }}>{l.whatsapp}</a>}
                    {l.origem && <div style={{ fontSize: 10, color: C.text3, marginTop: 4 }}>Origem: {l.origem}</div>}
                    {l.proximo_passo && <div style={{ fontSize: 11, color: C.text2, marginTop: 4 }}>Próximo passo: {l.proximo_passo}</div>}
                    {l.proximo_followup && <div style={{ fontSize: 10, color: C.amber, marginTop: 2 }}>Data: {formatarData(l.proximo_followup)}</div>}
                    <select value={etapaVisivel(l.etapa)} onChange={e => mover(l.id, e.target.value)} style={{ ...S.inp, marginTop: 8, padding: '4px 6px', fontSize: 11 }}>
                      {ETAPAS_ENXUTAS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      {form && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
          onMouseDown={e => { if (e.target === e.currentTarget) setForm(null) }}>
          <div style={{ ...S.card, width: 'min(420px, 95vw)' }}>
            <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 15, fontWeight: 700, color: C.text1, marginBottom: 14 }}>Novo cliente</div>
            <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
              <div><label style={S.lbl}>Nome *</label><input style={S.inp} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} autoFocus /></div>
              <div><label style={S.lbl}>WhatsApp</label><input style={S.inp} value={form.whatsapp} onChange={e => setForm({ ...form, whatsapp: e.target.value })} placeholder="(81) 99999-9999" /></div>
              <div><label style={S.lbl}>Origem</label><input style={S.inp} value={form.origem} onChange={e => setForm({ ...form, origem: e.target.value })} placeholder="Instagram, indicação, site..." /></div>
              <div><label style={S.lbl}>Próximo passo</label><input style={S.inp} value={form.proximo_passo} onChange={e => setForm({ ...form, proximo_passo: e.target.value })} placeholder="Enviar orçamento" /></div>
              <div><label style={S.lbl}>Data do retorno</label><input type="date" style={S.inp} value={form.proximo_followup} onChange={e => setForm({ ...form, proximo_followup: e.target.value })} /></div>
              <div><label style={S.lbl}>Etapa</label>
                <select style={S.inp} value={form.etapa} onChange={e => setForm({ ...form, etapa: e.target.value })}>
                  {ETAPAS_ENXUTAS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button style={S.btnGhost} onClick={() => setForm(null)}>Cancelar</button>
              <button style={{ ...S.btn, opacity: salvando ? 0.6 : 1 }} disabled={salvando} onClick={salvar}>Salvar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Clientes ──────────────────────────────────────────────
function Clientes({ leads }) {
  const [busca, setBusca] = useState('')
  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return leads.filter(l => !q || `${l.nome} ${l.whatsapp || ''} ${l.origem || ''}`.toLowerCase().includes(q))
  }, [leads, busca])

  function exportarCsv() {
    const cab = ['Nome', 'WhatsApp', 'Origem', 'Etapa', 'Última conversa', 'Próximo passo', 'Data do retorno', 'Observações']
    const rotuloEtapa = (id) => ETAPAS_ENXUTAS.find(e => e.id === id)?.label || 'Novo'
    // WhatsApp vai como texto (="...") para o Excel não converter em notação científica
    const whatsappTexto = (v) => (v ? `="${String(v).replace(/\D/g, '')}"` : '')
    const linhas = leads.map(l => [l.nome, whatsappTexto(l.whatsapp), l.origem, rotuloEtapa(etapaVisivel(l.etapa)), formatarData(ultimaConversa(l)), l.proximo_passo, formatarData(l.proximo_followup), l.observacao]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'))
    const blob = new Blob(['\uFEFF' + [cab.join(';'), ...linhas].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = 'meus-clientes.csv'; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <Titulo>Clientes</Titulo>
        <div style={{ display: 'flex', gap: 8 }}>
          <input style={{ ...S.inp, width: 220 }} placeholder="Buscar nome, WhatsApp ou origem" value={busca} onChange={e => setBusca(e.target.value)} />
          <button style={S.btnGhost} onClick={exportarCsv} disabled={!leads.length}>Exportar CSV</button>
        </div>
      </div>
      {filtrados.length === 0 && <div style={{ textAlign: 'center', padding: 40, color: C.text3, fontSize: 12 }}>Nenhum cliente encontrado.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filtrados.map(l => (
          <div key={l.id} style={{ ...S.card, display: 'grid', gridTemplateColumns: '2fr 1.2fr 1fr 1fr', gap: 12, alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.text1 }}>{l.nome}</div>
              <div style={{ fontSize: 11, color: C.text3 }}>{etapaVisivel(l.etapa) === 'novo' ? 'Novo' : ETAPAS_ENXUTAS.find(e => e.id === etapaVisivel(l.etapa))?.label}</div>
            </div>
            <div>{linkWhatsApp(l.whatsapp) ? <a href={linkWhatsApp(l.whatsapp)} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: C.green, textDecoration: 'none' }}>{l.whatsapp}</a> : <span style={{ fontSize: 12, color: C.text3 }}>Sem WhatsApp</span>}</div>
            <div style={{ fontSize: 12, color: C.text2 }}>{l.origem || '—'}</div>
            <div style={{ fontSize: 11, color: C.text2 }}>Última conversa: {formatarData(ultimaConversa(l))}</div>
            {l.observacao && <div style={{ gridColumn: '1 / -1', fontSize: 11, color: C.text3 }}>{l.observacao}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Tarefas e follow-up ───────────────────────────────────
function Tarefas({ empresaId, tarefas, recarregar }) {
  const [titulo, setTitulo] = useState('')
  const [data, setData] = useState('')
  const hoje = hojeISO()
  const abertas = tarefas.filter(t => !t.concluida)
  const atrasadas = abertas.filter(t => t.data_limite && String(t.data_limite).slice(0, 10) < hoje)
  const deHoje = abertas.filter(t => t.data_limite && String(t.data_limite).slice(0, 10) === hoje)
  const proximas = abertas.filter(t => !t.data_limite || String(t.data_limite).slice(0, 10) > hoje)

  async function concluir(t) {
    const { error } = await supabase.from('crm_tarefas').update({ concluida: true }).eq('id', t.id)
    if (error) return toast.error('Não foi possível concluir.')
    recarregar()
  }

  async function adicionar() {
    if (!titulo.trim()) return
    const { error } = await supabase.from('crm_tarefas').insert({ empresa_id: empresaId, titulo: titulo.trim(), data_limite: data || null, concluida: false })
    if (error) return toast.error('Não foi possível criar a tarefa.')
    setTitulo(''); setData('')
    recarregar()
  }

  const grupo = (nome, lista, cor) => lista.length > 0 && (
    <div style={{ marginBottom: 18 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: cor, textTransform: 'uppercase', marginBottom: 8 }}>{nome} ({lista.length})</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {lista.map(t => (
          <div key={t.id} style={{ ...S.card, display: 'flex', alignItems: 'center', gap: 12, padding: 12 }}>
            <button onClick={() => concluir(t)} title="Concluir" style={{ width: 20, height: 20, borderRadius: 5, border: `1px solid ${C.border2}`, background: 'none', cursor: 'pointer' }} />
            <div style={{ flex: 1, fontSize: 13, color: C.text1 }}>{t.titulo}</div>
            <div style={{ fontSize: 11, color: C.text3 }}>{t.data_limite ? formatarData(t.data_limite) : 'Sem data'}</div>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <div>
      <Titulo>Tarefas e follow-up</Titulo>
      <div style={{ ...S.card, display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
        <input style={{ ...S.inp, flex: 1, minWidth: 200 }} placeholder="Nova tarefa" value={titulo} onChange={e => setTitulo(e.target.value)} />
        <input type="date" style={{ ...S.inp, width: 160 }} value={data} onChange={e => setData(e.target.value)} />
        <button style={S.btn} onClick={adicionar} disabled={!titulo.trim()}>Adicionar</button>
      </div>
      {grupo('Atrasadas', atrasadas, C.red)}
      {grupo('Hoje', deHoje, C.amber)}
      {grupo('Próximas', proximas, C.sky)}
      {abertas.length === 0 && <div style={{ textAlign: 'center', padding: 40, color: C.text3, fontSize: 12 }}>Nenhuma tarefa aberta.</div>}
    </div>
  )
}

// ── Reativação ────────────────────────────────────────────
const FAIXAS_REATIVACAO = [
  { dias: 30, rotulo: '30 dias ou mais' },
  { dias: 21, rotulo: '21 a 29 dias' },
  { dias: 15, rotulo: '15 a 20 dias' },
  { dias: 7, rotulo: '7 a 14 dias' },
]

function mensagemPadrao(nome) {
  const primeiro = String(nome || '').split(' ')[0]
  return `Oi${primeiro ? ' ' + primeiro : ''}, tudo bem? Passando para saber como estão as coisas por aí e se posso ajudar com algo.`
}

function Reativacao({ leads }) {
  const [textos, setTextos] = useState({})
  const paradas = leads.filter(ABERTOS).map(l => ({ ...l, _dias: diasDesde(ultimaConversa(l)) })).filter(l => l._dias !== null && l._dias >= 7)

  return (
    <div>
      <Titulo>Reativação</Titulo>
      <div style={{ fontSize: 12, color: C.text2, marginBottom: 16 }}>
        Clientes sem conversa recente. A mensagem abre no WhatsApp para você revisar e enviar. Nada é enviado automaticamente.
      </div>
      {paradas.length === 0 && <div style={{ textAlign: 'center', padding: 40, color: C.text3, fontSize: 12 }}>Nenhum cliente parado há 7 dias ou mais.</div>}
      {FAIXAS_REATIVACAO.map((f, i) => {
        const proxima = FAIXAS_REATIVACAO[i - 1]?.dias ?? Infinity
        const lista = paradas.filter(l => l._dias >= f.dias && l._dias < proxima)
        if (!lista.length) return null
        return (
          <div key={f.dias} style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: C.amber, textTransform: 'uppercase', marginBottom: 8 }}>{f.rotulo} ({lista.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {lista.map(l => {
                const texto = textos[l.id] ?? mensagemPadrao(l.nome)
                const link = linkWhatsApp(l.whatsapp, texto)
                return (
                  <div key={l.id} style={S.card}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: C.text1 }}>{l.nome}</div>
                      <div style={{ fontSize: 11, color: C.text3 }}>{l._dias} dias sem conversa</div>
                    </div>
                    <textarea style={{ ...S.inp, resize: 'vertical' }} rows={2} value={texto} onChange={e => setTextos({ ...textos, [l.id]: e.target.value })} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                      <div style={{ fontSize: 11, color: C.text3 }}>{l.whatsapp || 'Sem WhatsApp cadastrado'}</div>
                      {link
                        ? <a href={link} target="_blank" rel="noreferrer" style={{ ...S.btn, textDecoration: 'none', display: 'inline-block' }}>Abrir WhatsApp</a>
                        : <span style={{ fontSize: 11, color: C.text3 }}>Cadastre o WhatsApp</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Continuidade (cliente inativo) ─────────────────────────
export function Continuidade({ empresa, sair }) {
  const planos = [
    { titulo: 'Mensal', valor: '97', periodo: 'por mês' },
    { titulo: 'Ex-cliente', valor: '49', periodo: 'por mês' },
    { titulo: 'Anual', valor: '490', periodo: 'por ano' },
  ]
  const wa = linkWhatsApp(WHATSAPP_BGM, `Olá! Quero continuar usando o FlowCRM. Empresa: ${empresa.nome}`)
  return (
    <div style={{ minHeight: '100vh', background: C.bg0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'DM Sans, sans-serif', padding: 16, color: C.text1 }}>
      <div style={{ maxWidth: 640, width: '100%' }}>
        <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Continuidade do acesso</div>
        <div style={{ fontSize: 13, color: C.text2, lineHeight: 1.6, marginBottom: 20 }}>
          O acesso ao FlowCRM foi incluído durante o seu contrato com a BGM e agora está encerrado. Seus dados estão preservados.
          Se quiser continuar usando, a assinatura é opcional.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 20 }}>
          {planos.map(p => (
            <div key={p.titulo} style={{ ...S.card, textAlign: 'center' }}>
              <div style={{ fontSize: 11, color: C.text3, textTransform: 'uppercase', marginBottom: 8 }}>{p.titulo}</div>
              <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 30, fontWeight: 700, color: C.accent }}>{p.valor}</div>
              <div style={{ fontSize: 11, color: C.text2 }}>{p.periodo}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {wa
            ? <a href={wa} target="_blank" rel="noreferrer" style={{ ...S.btn, textDecoration: 'none', display: 'inline-block' }}>Falar com a BGM no WhatsApp</a>
            : <span style={{ fontSize: 12, color: C.text3 }}>Canal de WhatsApp da BGM ainda não configurado.</span>}
          <button style={S.btnGhost} onClick={sair}>Sair</button>
        </div>
      </div>
    </div>
  )
}

// ── Casca da visão enxuta ─────────────────────────────────
export const NAV_ENXUTA = [
  { id: 'inicio', label: 'Início' },
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'clientes', label: 'Clientes' },
  { id: 'tarefas', label: 'Tarefas' },
  { id: 'reativacao', label: 'Reativação' },
]

export default function VisaoClienteEnxuta({ empresa, sair }) {
  const [aba, setAba] = useState('inicio')
  const [leads, setLeads] = useState([])
  const [tarefas, setTarefas] = useState([])
  const [carregando, setCarregando] = useState(true)

  const carregar = useCallback(async () => {
    const [l, t] = await Promise.all([
      supabase.from('crm_leads').select('*').eq('empresa_id', empresa.id).order('criado_em', { ascending: false }),
      supabase.from('crm_tarefas').select('*').eq('empresa_id', empresa.id).order('data_limite'),
    ])
    setLeads(l.data || [])
    setTarefas(t.data || [])
    setCarregando(false)
  }, [empresa.id])

  useEffect(() => { carregar() }, [carregar])

  return (
    <div style={{ minHeight: '100vh', background: C.bg0, fontFamily: 'DM Sans, sans-serif', color: C.text1 }}>
      <div style={{ background: C.bg1, borderBottom: `1px solid ${C.border}`, padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 52, position: 'sticky', top: 0, zIndex: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 16, fontWeight: 800 }}>Flow<span style={{ color: C.accent }}>CRM</span></div>
          <div style={{ width: 1, height: 18, background: C.border }} />
          <div style={{ fontSize: 12, color: C.text2 }}>{empresa.nome}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ fontSize: 11, color: C.text3 }}>Controle de conversas e retorno de clientes</div>
          <button onClick={sair} style={{ background: 'none', border: 'none', color: C.text3, cursor: 'pointer', fontSize: 12 }}>Sair</button>
        </div>
      </div>
      <div style={{ background: C.bg1, borderBottom: `1px solid ${C.border}`, padding: '0 20px', display: 'flex', gap: 2, overflowX: 'auto' }}>
        {NAV_ENXUTA.map(n => (
          <button key={n.id} onClick={() => { setAba(n.id); carregar() }}
            style={{ background: 'none', border: 'none', borderBottom: aba === n.id ? `2px solid ${C.accent}` : '2px solid transparent', padding: '10px 16px', fontSize: 12, fontWeight: 600, color: aba === n.id ? C.accent : C.text3, cursor: 'pointer', whiteSpace: 'nowrap' }}>
            {n.label}
          </button>
        ))}
      </div>
      <div style={{ padding: 24, maxWidth: 1100, margin: '0 auto' }}>
        {carregando
          ? <div style={{ textAlign: 'center', padding: 40, color: C.text3, fontSize: 12 }}>Carregando...</div>
          : <>
              {aba === 'inicio' && <Inicio leads={leads} tarefas={tarefas} irPara={setAba} />}
              {aba === 'pipeline' && <Pipeline empresaId={empresa.id} leads={leads} recarregar={carregar} />}
              {aba === 'clientes' && <Clientes leads={leads} />}
              {aba === 'tarefas' && <Tarefas empresaId={empresa.id} tarefas={tarefas} recarregar={carregar} />}
              {aba === 'reativacao' && <Reativacao leads={leads} />}
            </>}
      </div>
      <style>{`* { box-sizing: border-box; } ::-webkit-scrollbar { width: 4px; height: 4px; } ::-webkit-scrollbar-thumb { background: #1A231C; border-radius: 2px; }`}</style>
    </div>
  )
}

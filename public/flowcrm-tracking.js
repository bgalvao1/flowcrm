/*!
 * FlowCRM — captura de origem do lead (UTM, gclid, fbclid, client_id do GA4).
 *
 * Uso no site / landing page (antes de </body>):
 *   <script src="https://flowcrm.bgalvao1.workers.dev/flowcrm-tracking.js"
 *           data-token="TOKEN_DO_FORMULARIO" defer></script>
 *
 * Qualquer <form data-flowcrm> passa a enviar o lead ao CRM com a origem.
 * Campos reconhecidos (atributo name): nome, email, whatsapp (ou telefone),
 * empresa, cargo, servico, mensagem. Um campo oculto _hp é criado como anti-spam.
 *
 * Também expõe window.FlowCRM.atribuicao() e window.FlowCRM.enviarLead(dados)
 * para formulários feitos em React, Elementor, etc.
 */
(function () {
  'use strict'
  var script = document.currentScript
  var TOKEN = script && script.getAttribute('data-token')
  var API = (script && script.getAttribute('data-api')) || (script ? new URL(script.src).origin : '') + '/api/public/leads'
  var CHAVE = 'flowcrm_atrib'
  var DIAS = 90
  var PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'gbraid', 'wbraid', 'fbclid']

  function lerCookie(nome) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + nome.replace(/[.$?*|{}()[\]\\/+^]/g, '\\$&') + '=([^;]*)'))
    return m ? decodeURIComponent(m[1]) : null
  }
  function gravarCookie(nome, valor) {
    var exp = new Date(Date.now() + DIAS * 864e5).toUTCString()
    document.cookie = nome + '=' + encodeURIComponent(valor) + '; expires=' + exp + '; path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '')
  }
  function lerSalvo() {
    try { return JSON.parse(lerCookie(CHAVE) || localStorage.getItem(CHAVE) || 'null') } catch (e) { return null }
  }
  function salvar(obj) {
    var s = JSON.stringify(obj)
    try { localStorage.setItem(CHAVE, s) } catch (e) { /* ignora */ }
    gravarCookie(CHAVE, s)
  }

  // client_id do GA4: cookie _ga = "GA1.1.<id>.<timestamp>" -> "<id>.<timestamp>"
  function gaClientId() {
    var v = lerCookie('_ga')
    if (!v) return null
    var p = v.split('.')
    return p.length >= 4 ? p.slice(-2).join('.') : null
  }
  // session_id do GA4: cookie _ga_<CONTAINER> nos formatos GS1.1.<sid>.… ou GS2.1.s<sid>$…
  function gaSessionId() {
    var m = document.cookie.match(/(?:^|; )_ga_[A-Z0-9]+=([^;]*)/)
    if (!m) return null
    var v = decodeURIComponent(m[1])
    var g2 = v.match(/^GS2\.\d\.s(\d+)/)
    if (g2) return g2[1]
    var p = v.split('.')
    return p.length > 2 && /^\d+$/.test(p[2]) ? p[2] : null
  }

  // Registra a visita atual. Modelo: último toque NÃO direto + primeiro toque guardado à parte.
  function registrar() {
    var url = new URL(location.href)
    var atual = {}
    var temCampanha = false
    PARAMS.forEach(function (k) {
      var v = url.searchParams.get(k)
      if (v) { atual[k] = v; temCampanha = true }
    })
    var ref = document.referrer
    var externo = ref && (function () { try { return new URL(ref).hostname !== location.hostname } catch (e) { return false } })()
    var salvo = lerSalvo() || {}
    if (temCampanha || (externo && (!salvo.ultimo || salvo.ultimo.utm_source === '(direct)'))) {
      var toque = Object.assign({}, atual, { landing_page: location.href.split('#')[0], referrer: externo ? ref : null, em: new Date().toISOString() })
      if (!temCampanha && externo) {
        // Tráfego orgânico/referência sem UTM: deriva a fonte pelo domínio de origem.
        var host = new URL(ref).hostname.replace(/^www\./, '')
        toque.utm_source = host
        toque.utm_medium = /google\.|bing\.|yahoo\.|duckduckgo\./.test(host) ? 'organic' : 'referral'
      }
      salvo.ultimo = toque
      if (!salvo.primeiro) salvo.primeiro = toque
      salvar(salvo)
    } else if (!salvo.primeiro) {
      salvo.primeiro = salvo.ultimo = { utm_source: '(direct)', utm_medium: '(none)', landing_page: location.href.split('#')[0], em: new Date().toISOString() }
      salvar(salvo)
    }
  }

  function atribuicao() {
    var s = lerSalvo() || {}
    var u = s.ultimo || {}
    var out = {}
    PARAMS.concat(['landing_page', 'referrer']).forEach(function (k) { if (u[k]) out[k] = u[k] })
    out.ga_client_id = gaClientId()
    out.ga_session_id = gaSessionId()
    out.primeiro_toque = s.primeiro || null
    return out
  }

  function enviarLead(dados) {
    if (!TOKEN) return Promise.reject(new Error('FlowCRM: data-token ausente'))
    var corpo = Object.assign({}, dados, { token: TOKEN, atribuicao: atribuicao() })
    return fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      keepalive: true,
    }).then(function (r) { return r.json() }).then(function (j) {
      if (j && j.error) throw new Error(j.error.message)
      return j
    })
  }

  function ligarFormulario(form) {
    if (form.__flowcrm) return
    form.__flowcrm = true
    if (!form.querySelector('[name="_hp"]')) {
      var hp = document.createElement('input')
      hp.type = 'text'; hp.name = '_hp'; hp.tabIndex = -1; hp.autocomplete = 'off'
      hp.setAttribute('aria-hidden', 'true')
      hp.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0'
      form.appendChild(hp)
    }
    form.addEventListener('submit', function (ev) {
      var dados = {}
      new FormData(form).forEach(function (v, k) { if (typeof v === 'string') dados[k] = v })
      var destinoProprio = form.getAttribute('action')
      if (destinoProprio) {
        // O formulário já envia para outro lugar: manda ao CRM em paralelo e não interfere.
        enviarLead(dados).catch(function (e) { console.warn(e) })
        return
      }
      ev.preventDefault()
      var btn = form.querySelector('[type="submit"]')
      if (btn) btn.disabled = true
      enviarLead(dados).then(function () {
        form.dispatchEvent(new CustomEvent('flowcrm:enviado', { bubbles: true }))
        // Evento para o GTM disparar o generate_lead (e conversões do Ads/Meta) no navegador.
        window.dataLayer = window.dataLayer || []
        window.dataLayer.push({ event: 'flowcrm_lead_enviado' })
        var ok = form.getAttribute('data-flowcrm-sucesso')
        if (ok) location.href = ok
        else form.innerHTML = '<p>' + (form.getAttribute('data-flowcrm-mensagem') || 'Recebemos seus dados. Em breve entraremos em contato.') + '</p>'
      }).catch(function (e) {
        if (btn) btn.disabled = false
        form.dispatchEvent(new CustomEvent('flowcrm:erro', { bubbles: true, detail: e }))
        alert('Não foi possível enviar agora. Tente novamente.')
      })
    })
  }

  registrar()
  window.FlowCRM = { atribuicao: atribuicao, enviarLead: enviarLead }
  function ligarTodos() { document.querySelectorAll('form[data-flowcrm]').forEach(ligarFormulario) }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligarTodos)
  else ligarTodos()
})()

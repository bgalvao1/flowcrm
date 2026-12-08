import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/cfclient.js'

// Primeiro acesso do administrador: define a senha usando o código de ativação (BOOTSTRAP_CODE).
export default function DefinirSenha() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState(false)

  const enviar = async (e) => {
    e.preventDefault()
    setErro('')
    if (senha !== confirmar) { setErro('As senhas não coincidem.'); return }
    if (senha.length < 8) { setErro('A senha deve ter ao menos 8 caracteres.'); return }
    setLoading(true)
    const r = await api.post('/api/auth/definir-senha', { email: email.trim(), code: code.trim(), password: senha }, { auth: false })
    setLoading(false)
    if (r.error) { setErro(r.error.message || 'Não foi possível definir a senha.'); return }
    setOk(true)
    setTimeout(() => nav('/login', { replace: true }), 1800)
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'var(--bg0)', position: 'relative', overflow: 'hidden' }}>
      <div className="flow-line" />
      <div className="card" style={{ width: 360, padding: '32px 28px', position: 'relative', zIndex: 1 }}>
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 2 }}>
            Flow<span style={{ color: 'var(--accent)' }}>CRM</span>
          </div>
          <div className="eyebrow">Primeiro acesso — definir senha</div>
        </div>

        {ok ? (
          <div style={{ fontSize: 13, color: 'var(--green, #4fbf8a)' }}>Senha definida. Redirecionando para o login…</div>
        ) : (
          <form onSubmit={enviar}>
            <div style={{ marginBottom: 12 }}>
              <label className="label">E-mail do administrador</label>
              <input className="input" type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" />
            </div>
            <div style={{ marginBottom: 12 }}>
              <label className="label">Código de ativação</label>
              <input className="input" type="password" required value={code} onChange={e => setCode(e.target.value)} autoComplete="off" />
            </div>
            <div style={{ marginBottom: 12 }}>
              <label className="label">Nova senha (mín. 8 caracteres)</label>
              <input className="input" type="password" required value={senha} onChange={e => setSenha(e.target.value)} autoComplete="new-password" />
            </div>
            <div style={{ marginBottom: 18 }}>
              <label className="label">Confirmar senha</label>
              <input className="input" type="password" required value={confirmar} onChange={e => setConfirmar(e.target.value)} autoComplete="new-password" />
            </div>
            {erro && (
              <div style={{ fontSize: 12, color: 'var(--red)', marginBottom: 14, background: 'rgba(232,100,91,0.08)', border: '1px solid rgba(232,100,91,0.2)', borderRadius: 7, padding: '8px 12px' }}>
                {erro}
              </div>
            )}
            <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%', justifyContent: 'center', padding: '10px 16px', fontSize: 13 }}>
              {loading ? 'Salvando...' : 'Definir senha'}
            </button>
            <div style={{ marginTop: 14, textAlign: 'center', fontSize: 12 }}>
              <Link to="/login" style={{ color: 'var(--text3)' }}>Voltar ao login</Link>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

import React, { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { authAPI } from './lib/supabase.js'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
import DefinirSenha from './pages/DefinirSenha.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Pipeline from './pages/Pipeline.jsx'
import Clientes from './pages/Clientes.jsx'
import Projetos from './pages/Projetos.jsx'
import Financeiro from './pages/Financeiro.jsx'
import Proposta from './pages/Proposta.jsx'
import Portal from './pages/Portal.jsx'
import Dados from './pages/Dados.jsx'
import Agenda from './pages/Agenda.jsx'
import Tarefas from './pages/Tarefas.jsx'
import Gestao from './pages/Gestao.jsx'
import Onboarding from './pages/Onboarding.jsx'
import Relatorios from './pages/Relatorios.jsx'
import Timesheet from './pages/Timesheet.jsx'
import KnowledgeBase from './pages/KnowledgeBase.jsx'
import Conteudo from './pages/Conteudo.jsx'
import Indicacoes from './pages/Indicacoes.jsx'
import Precificacao from './pages/Precificacao.jsx'
import Reativacao from './pages/Reativacao.jsx'
import GoogleCalendar from './pages/GoogleCalendar.jsx'
import SaasManager from './pages/SaasManager.jsx'
import Nipponflex from './pages/Nipponflex.jsx'
import NipponflexAdmin from './pages/NipponflexAdmin.jsx'
import CRMAccess from './pages/CRMAccess.jsx'
import CRMAccessAdmin from './pages/CRMAccessAdmin.jsx'

function PrivateRoute({ session, children }) {
  if (session === null) return <Navigate to="/login" replace />
  if (session === undefined) return <div style={{ display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',color:'var(--text3)' }}>Carregando...</div>
  return children
}

export default function App() {
  const [session, setSession] = useState(undefined)

  useEffect(() => {
    let done = false
    const finish = (s) => { if (!done) { done = true; setSession(s) } }
    authAPI.getSession()
      .then(({ data }) => finish(data.session))
      .catch(() => finish(null))
    const timeout = setTimeout(() => finish(null), 5000)
    const { data: { subscription } } = authAPI.onAuthChange((_event, s) => setSession(s))
    return () => { clearTimeout(timeout); subscription.unsubscribe() }
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={session ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/definir-senha" element={<DefinirSenha />} />
        <Route path="/portal" element={<Portal />} />
        <Route path="/nipponflex" element={<Nipponflex />} />
        <Route path="/acesso" element={<CRMAccess />} />
        <Route path="/" element={
          <PrivateRoute session={session}>
            <Layout />
          </PrivateRoute>
        }>
          <Route index element={<Dashboard />} />
          <Route path="pipeline" element={<Pipeline />} />
          <Route path="clientes" element={<Clientes />} />
          <Route path="projetos" element={<Projetos />} />
          <Route path="financeiro" element={<Financeiro />} />
          <Route path="proposta" element={<Proposta />} />
          <Route path="dados" element={<Dados />} />
          <Route path="agenda" element={<Agenda />} />
          <Route path="tarefas" element={<Tarefas />} />
          <Route path="gestao" element={<Gestao />} />
          {/* Novos módulos */}
          <Route path="onboarding" element={<Onboarding />} />
          <Route path="relatorios" element={<Relatorios />} />
          <Route path="timesheet" element={<Timesheet />} />
          <Route path="knowledge" element={<KnowledgeBase />} />
          <Route path="conteudo" element={<Conteudo />} />
          <Route path="indicacoes" element={<Indicacoes />} />
          <Route path="precificacao" element={<Precificacao />} />
          <Route path="reativacao" element={<Reativacao />} />
          <Route path="google-calendar" element={<GoogleCalendar />} />
          <Route path="saas" element={<SaasManager />} />
          <Route path="nipponflex-admin" element={<NipponflexAdmin />} />
          <Route path="crm-access" element={<CRMAccessAdmin />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

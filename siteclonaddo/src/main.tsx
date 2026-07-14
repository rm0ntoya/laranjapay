import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import AuthPage from './pages/AuthPage.tsx'
import PainelPage from './pages/PainelPage.tsx'
import ReceberPage from './pages/ReceberPage.tsx'
import EnviarPage from './pages/EnviarPage.tsx'
import TransferirPage from './pages/TransferirPage.tsx'
import SaqueAutomaticoPage from './pages/SaqueAutomaticoPage.tsx'
import LinkPagamentoPage from './pages/LinkPagamentoPage.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/entrar" element={<AuthPage />} />
        <Route path="/painel" element={<PainelPage />} />
        <Route path="/painel/receber" element={<ReceberPage />} />
        <Route path="/painel/enviar" element={<EnviarPage />} />
        <Route path="/painel/transferir" element={<TransferirPage />} />
        <Route path="/painel/saque-automatico" element={<SaqueAutomaticoPage />} />
        <Route path="/painel/link-pagamento" element={<LinkPagamentoPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)

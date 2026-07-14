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
import LinkPagamentoListaPage from './pages/LinkPagamentoListaPage.tsx'
import CobrarEmailPage from './pages/CobrarEmailPage.tsx'
import CobrarWhatsAppPage from './pages/CobrarWhatsAppPage.tsx'
import RelatoriosPage from './pages/RelatoriosPage.tsx'
import ProdutosPage from './pages/ProdutosPage.tsx'
import ProdutoDetalhePage from './pages/ProdutoDetalhePage.tsx'
import MeusFluxosPage from './pages/MeusFluxosPage.tsx'
import FunilEditorPage from './pages/FunilEditorPage.tsx'
import ExtratoPage from './pages/ExtratoPage.tsx'
import ConquistasPage from './pages/ConquistasPage.tsx'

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
        <Route path="/painel/link-pagamento" element={<LinkPagamentoListaPage />} />
        <Route path="/painel/link-pagamento/novo" element={<LinkPagamentoPage />} />
        <Route path="/painel/cobrar-email" element={<CobrarEmailPage />} />
        <Route path="/painel/cobrar-whatsapp" element={<CobrarWhatsAppPage />} />
        <Route path="/painel/relatorios" element={<RelatoriosPage />} />
        <Route path="/painel/produtos" element={<ProdutosPage />} />
        <Route path="/painel/produtos/:id" element={<ProdutoDetalhePage />} />
        <Route path="/painel/meus-fluxos" element={<MeusFluxosPage />} />
        <Route path="/painel/meus-fluxos/:id" element={<FunilEditorPage />} />
        <Route path="/painel/extrato" element={<ExtratoPage />} />
        <Route path="/painel/conquistas" element={<ConquistasPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)

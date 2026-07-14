import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import AuthPage from './pages/AuthPage.tsx'
import PainelPage from './pages/PainelPage.tsx'
import ReceberPage from './pages/ReceberPage.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/entrar" element={<AuthPage />} />
        <Route path="/painel" element={<PainelPage />} />
        <Route path="/painel/receber" element={<ReceberPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)

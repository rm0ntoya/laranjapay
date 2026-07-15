import { createContext, useContext, type ReactNode } from 'react'
import type { getDashboardFn } from '@/lib/api/dashboard.functions'
import type { listarVendedoresDestaquePublicoFn } from '@/lib/api/vendedores-destaque-public.functions'
import type { AutoWithdrawView } from '@/adapters/auto-withdraw'
import type { Notificacao, PrimeiroPasso, Transacao, TrendPoint, Vendedor } from './painel-mock'

type DashboardResult = Awaited<ReturnType<typeof getDashboardFn>>
type VendedoresResult = Awaited<ReturnType<typeof listarVendedoresDestaquePublicoFn>>

/** Shape idêntico ao `painelMock`, porém alimentado com dados reais do backend. */
export type PainelData = {
  user: {
    nome: string
    primeiroNome: string
    kycStatus: 'pending' | 'approved'
    iniciais: string
  }
  saldoReais: number
  saldoPorCarteira: { principal: number; plus: number }
  saldoPendenteCartao: number
  variacaoDia: { valor: number; pct: number; direction: 'up' | 'down' }
  statsHoje: { recebidoHoje: number; enviadoHoje: number; cobrancasPendentes: number; taxaMediaPct: number }
  trend: { d7: TrendPoint[]; d30: TrendPoint[] }
  transacoes: Transacao[]
  autoWithdraw: { enabled: boolean; chavePix: string; thresholdReais: number }
  /** AutoWithdraw cru (necessário pro SacarAgoraModal real) — null se não configurado. */
  autoWithdrawRaw: AutoWithdrawView | null
  notificacoes: Notificacao[]
  primeirosPassos: PrimeiroPasso[]
  topVendedores: Vendedor[]
}

function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return '?'
  const first = partes[0][0] ?? ''
  const last = partes.length > 1 ? partes[partes.length - 1][0] ?? '' : ''
  return (first + last).toUpperCase()
}

/** Converte o retorno de `getDashboardFn` (+ ranking de vendedores) pro shape do mock. */
export function mapDashboardToPainelData(
  dash: DashboardResult,
  vendedores: VendedoresResult = [],
): PainelData {
  const aw = dash.autoWithdraw
  return {
    user: {
      nome: dash.user.nome,
      primeiroNome: dash.user.primeiroNome,
      kycStatus: dash.user.kycStatus === 'approved' ? 'approved' : 'pending',
      iniciais: iniciaisDe(dash.user.nome),
    },
    saldoReais: dash.user.saldo,
    saldoPorCarteira: {
      // Rótulos voltados ao usuário: onlyup = "PIX Principal", ggpix = "PIX Plus".
      // O nome do provedor nunca vaza.
      principal: dash.saldoPorCarteira.onlyup,
      plus: dash.saldoPorCarteira.ggpix,
    },
    // Backend não expõe saldo pendente de cartão — 0 esconde a linha (sem inventar valor).
    saldoPendenteCartao: 0,
    variacaoDia: dash.variacaoDia,
    statsHoje: dash.statsHoje,
    trend: dash.trend,
    transacoes: dash.transacoes.map((t): Transacao => ({
      id: t.id,
      tipo: t.tipo === 'recebido' ? 'cash_in' : 'cash_out',
      valor: t.valor,
      contraparte: t.contraparte,
      descricao: '',
      data: t.data,
      status: t.status,
    })),
    autoWithdraw: {
      enabled: aw?.enabled ?? false,
      chavePix: aw?.pixKey ?? '',
      thresholdReais: aw?.thresholdReais ?? 0,
    },
    autoWithdrawRaw: aw,
    // Notificações reais são geridas pelo shell (topbar). O dashboard não as consome.
    notificacoes: [],
    // Primeiros passos: `done` real onde há fonte limpa; demais ficam falsos (sem fabricar).
    primeirosPassos: [
      { id: 'p1', label: 'Verificar conta', done: dash.user.kycStatus === 'approved' },
      { id: 'p2', label: 'Conectar WhatsApp', done: false },
      { id: 'p3', label: 'Criar primeiro link', done: false },
      { id: 'p4', label: 'Configurar saque automático', done: aw?.enabled ?? false },
    ],
    topVendedores: vendedores.map((v, i): Vendedor => ({
      pos: i + 1,
      nome: v.nomeExibicao,
      valor: v.valorAtualCents / 100,
    })),
  }
}

const PainelDataContext = createContext<PainelData | null>(null)

export function PainelDataProvider({ value, children }: { value: PainelData; children: ReactNode }) {
  return <PainelDataContext.Provider value={value}>{children}</PainelDataContext.Provider>
}

export function usePainelData(): PainelData {
  const ctx = useContext(PainelDataContext)
  if (!ctx) throw new Error('usePainelData deve ser usado dentro de <PainelDataProvider>')
  return ctx
}

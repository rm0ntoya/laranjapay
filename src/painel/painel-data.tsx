import { createContext, useContext, type ReactNode } from 'react'
import type { getDashboardFn } from '@/lib/api/dashboard.functions'
import type { listarVendedoresDestaquePublicoFn } from '@/lib/api/vendedores-destaque-public.functions'
import type { listarLinksFn } from '@/lib/api/payment-link.functions'
import type { statusSegurancaFn } from '@/lib/api/seguranca.functions'
import type { AutoWithdrawView } from '@/adapters/auto-withdraw'
import type { Notificacao, PrimeiroPasso, Transacao, TrendPoint, Vendedor } from './painel-mock'

type DashboardResult = Awaited<ReturnType<typeof getDashboardFn>>
type VendedoresResult = Awaited<ReturnType<typeof listarVendedoresDestaquePublicoFn>>
type LinksResult = Awaited<ReturnType<typeof listarLinksFn>>
type SegurancaResult = Awaited<ReturnType<typeof statusSegurancaFn>>

/** Shape idêntico ao `painelMock`, porém alimentado com dados reais do backend. */
export type PainelData = {
  user: {
    nome: string
    primeiroNome: string
    kycStatus: 'pending' | 'approved'
    /** KYC exigido pela plataforma (toggle do admin). Se false, verificação não se aplica. */
    kycRequired: boolean
    iniciais: string
  }
  saldoReais: number
  /** Breakdown por carteira — só as relevantes (ativa OU com saldo > 0). */
  carteiras: { key: 'onlyup' | 'ggpix' | 'asaas' | 'efi'; label: string; saldo: number }[]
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
  /** Conta já passou pela verificação (ou verificação está desativada na plataforma). */
  contaVerificada: boolean
  /** Usuário já tem WhatsApp cadastrado no perfil. */
  whatsappCadastrado: boolean
}

/** Rótulos de carteira voltados ao usuário — o nome do provedor nunca vaza. */
const WALLET_LABELS = { onlyup: 'PIX Principal', ggpix: 'PIX Plus', asaas: 'PIX Turbo', efi: 'PIX Temporário' } as const

function iniciaisDe(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return '?'
  const first = partes[0][0] ?? ''
  const last = partes.length > 1 ? partes[partes.length - 1][0] ?? '' : ''
  return (first + last).toUpperCase()
}

/** Converte o retorno de `getDashboardFn` (+ links, segurança, ranking de vendedores) pro shape do mock. */
export function mapDashboardToPainelData(
  dash: DashboardResult,
  vendedores: VendedoresResult = [],
  links: LinksResult = [],
  seguranca: SegurancaResult | null = null,
): PainelData {
  const aw = dash.autoWithdraw
  // Verificação não se aplica se o KYC estiver desativado na plataforma (toggle do admin).
  const contaVerificada = !dash.user.kycRequired || dash.user.kycStatus === 'approved'
  const whatsappCadastrado = !!seguranca?.whatsapp
  const temLinks = links.length > 0
  return {
    user: {
      nome: dash.user.nome,
      primeiroNome: dash.user.primeiroNome,
      kycStatus: dash.user.kycStatus === 'approved' ? 'approved' : 'pending',
      kycRequired: dash.user.kycRequired,
      iniciais: iniciaisDe(dash.user.nome),
    },
    saldoReais: dash.user.saldo,
    // Carteira "relevante": ativa OU com saldo > 0 (desativada mas com dinheiro parado
    // nela ainda merece aparecer, só pra saque). Mesma regra usada no resto do app.
    carteiras: (Object.keys(WALLET_LABELS) as Array<keyof typeof WALLET_LABELS>)
      .filter((key) => dash.walletsEnabled[key] || dash.saldoPorCarteira[key] > 0)
      .map((key) => ({ key, label: WALLET_LABELS[key], saldo: dash.saldoPorCarteira[key] })),
    saldoPendenteCartao: dash.saldoPendenteCartao,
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
    // Primeiros passos: todos os 4 com `done` real (sem fabricar nada).
    primeirosPassos: [
      { id: 'p1', label: 'Verificar conta', done: contaVerificada },
      { id: 'p2', label: 'Conectar WhatsApp', done: whatsappCadastrado },
      { id: 'p3', label: 'Criar primeiro link', done: temLinks },
      { id: 'p4', label: 'Configurar saque automático', done: aw?.enabled ?? false },
    ],
    topVendedores: vendedores.map((v, i): Vendedor => ({
      pos: i + 1,
      nome: v.nomeExibicao,
      valor: v.valorAtualCents / 100,
    })),
    contaVerificada,
    whatsappCadastrado,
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

export type TrendPoint = { date: string; value: number }

export type Transacao = {
  id: string
  tipo: 'cash_in' | 'cash_out'
  valor: number // reais
  contraparte: string
  descricao: string
  data: string // ISO
  status: 'concluido' | 'pendente' | 'falhou'
}

export type Notificacao = { id: string; titulo: string; mensagem: string; tempo: string; lida: boolean }
export type PrimeiroPasso = { id: string; label: string; done: boolean }
export type Vendedor = { pos: number; nome: string; valor: number }

export function formatBRL(reais: number): string {
  return reais.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 })
}

const dia = (offset: number, value: number): TrendPoint => {
  // datas fixas a partir de 2026-07-13, offset negativo = dias atrás
  const base = new Date('2026-07-13T00:00:00Z')
  base.setUTCDate(base.getUTCDate() + offset)
  return { date: base.toISOString().slice(0, 10), value }
}

const d7: TrendPoint[] = [
  dia(-6, 1240), dia(-5, 2180), dia(-4, 1760), dia(-3, 3050),
  dia(-2, 2640), dia(-1, 4120), dia(0, 3890),
]

const d30: TrendPoint[] = Array.from({ length: 30 }, (_, i) => {
  const offset = i - 29
  // curva suave fixa (sem random): senoide + tendência de alta
  const base = 1500 + i * 90
  const wave = Math.round(Math.sin(i / 3) * 600)
  return dia(offset, Math.max(300, base + wave))
})

export const painelMock = {
  user: {
    nome: 'Ruan Pablo',
    primeiroNome: 'Ruan',
    kycStatus: 'pending' as 'pending' | 'approved',
    iniciais: 'RP',
  },
  saldoReais: 12450.9,
  saldoPorCarteira: {
    principal: 8230.4, // PIX Principal
    plus: 4220.5, // PIX Plus
  },
  saldoPendenteCartao: 1890.0,
  variacaoDia: { valor: 3890.0, pct: 12.4, direction: 'up' as 'up' | 'down' },
  statsHoje: {
    recebidoHoje: 3890.0,
    enviadoHoje: 1240.5,
    cobrancasPendentes: 7,
    taxaMediaPct: 2.0,
  },
  trend: { d7, d30 },
  transacoes: [
    { id: 't1', tipo: 'cash_in', valor: 297.0, contraparte: 'Maria Silva', descricao: 'Pedido #1042', data: '2026-07-13T14:22:00Z', status: 'concluido' },
    { id: 't2', tipo: 'cash_in', valor: 49.9, contraparte: 'João Pedro', descricao: 'Assinatura Pro', data: '2026-07-13T12:08:00Z', status: 'concluido' },
    { id: 't3', tipo: 'cash_out', valor: 1200.0, contraparte: 'Saque — conta pessoal', descricao: 'Saque automático', data: '2026-07-13T09:30:00Z', status: 'concluido' },
    { id: 't4', tipo: 'cash_in', valor: 89.9, contraparte: 'Ana Costa', descricao: 'Rifa #12', data: '2026-07-12T21:47:00Z', status: 'concluido' },
    { id: 't5', tipo: 'cash_in', valor: 590.0, contraparte: 'Carlos Mendes', descricao: 'Pedido #1039', data: '2026-07-12T18:15:00Z', status: 'pendente' },
  ] satisfies Transacao[],
  autoWithdraw: { enabled: true, chavePix: 'ruan@email.com', thresholdReais: 500 },
  notificacoes: [
    { id: 'n1', titulo: 'Pagamento recebido', mensagem: 'R$ 297,00 de Maria Silva', tempo: 'há 2 min', lida: false },
    { id: 'n2', titulo: 'Saque concluído', mensagem: 'R$ 1.200,00 na sua conta', tempo: 'há 5 h', lida: false },
    { id: 'n3', titulo: 'Nova venda', mensagem: 'Assinatura Pro — R$ 49,90', tempo: 'ontem', lida: true },
  ] satisfies Notificacao[],
  primeirosPassos: [
    { id: 'p1', label: 'Verificar conta', done: false },
    { id: 'p2', label: 'Conectar WhatsApp', done: false },
    { id: 'p3', label: 'Criar primeiro link', done: true },
    { id: 'p4', label: 'Configurar saque automático', done: true },
  ] satisfies PrimeiroPasso[],
  topVendedores: [
    { pos: 1, nome: 'InfoMonks', valor: 89400 },
    { pos: 2, nome: 'DropZilla', valor: 62100 },
    { pos: 3, nome: 'PixelStore', valor: 47800 },
    { pos: 4, nome: 'Você', valor: 31200 },
    { pos: 5, nome: 'Assinly', valor: 28900 },
  ] satisfies Vendedor[],
}

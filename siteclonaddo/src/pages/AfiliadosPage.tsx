import { useState } from 'react'
import {
  Gift, Copy, Check, SlidersHorizontal, Wallet, Percent, Users, ArrowDownLeft, ArrowUpRight, X,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL } from '../lib/painel-mock'

type ComissaoStatus = 'pendente' | 'disponivel' | 'paga' | 'cancelada' | 'bloqueada' | 'em_analise'
type SaqueStatus = 'solicitado' | 'aprovado' | 'pago' | 'recusado'

type Comissao = { id: string; data: string; valorTransacao: number; comissao: number; status: ComissaoStatus }
type Saque = { id: string; data: string; valor: number; chavePix: string; status: SaqueStatus }
type TransacaoDemo = { id: string; data: string; descricao: string; valor: number; tipo: 'entrada' | 'saida' }

const AFILIADO = {
  code: 'RUAN2026',
  saldoDisponivel: 2340.5,
  saldoDemo: 890.0,
  commissionRateBps: 1500,
  withdrawalMin: 50,
  canWithdrawDemoBalance: true,
}

const COMISSOES: Comissao[] = [
  { id: 'c1', data: '2026-07-12', valorTransacao: 890, comissao: 133.5, status: 'disponivel' },
  { id: 'c2', data: '2026-07-10', valorTransacao: 420, comissao: 63, status: 'paga' },
  { id: 'c3', data: '2026-07-08', valorTransacao: 1250, comissao: 187.5, status: 'disponivel' },
  { id: 'c4', data: '2026-07-05', valorTransacao: 310, comissao: 46.5, status: 'pendente' },
  { id: 'c5', data: '2026-07-02', valorTransacao: 680, comissao: 102, status: 'em_analise' },
  { id: 'c6', data: '2026-06-28', valorTransacao: 195, comissao: 29.25, status: 'cancelada' },
]

const SAQUES: Saque[] = [
  { id: 's1', data: '2026-07-01', valor: 450, chavePix: 'ruan****@gmail.com', status: 'pago' },
  { id: 's2', data: '2026-06-18', valor: 620, chavePix: '***.***.***-11', status: 'pago' },
  { id: 's3', data: '2026-07-13', valor: 300, chavePix: 'ruan****@gmail.com', status: 'solicitado' },
]

const TRANSACOES_DEMO: TransacaoDemo[] = [
  { id: 'd1', data: '2026-07-12', descricao: 'Indicação — cadastro concluído', valor: 50, tipo: 'entrada' },
  { id: 'd2', data: '2026-07-10', descricao: 'Bônus de ativação', valor: 120, tipo: 'entrada' },
  { id: 'd3', data: '2026-07-09', descricao: 'Ajuste de saldo', valor: 30, tipo: 'saida' },
  { id: 'd4', data: '2026-07-06', descricao: 'Indicação — cadastro concluído', valor: 50, tipo: 'entrada' },
  { id: 'd5', data: '2026-07-01', descricao: 'Indicação — cadastro concluído', valor: 50, tipo: 'entrada' },
]

const COMISSAO_LABEL: Record<ComissaoStatus, { label: string; className: string }> = {
  pendente: { label: 'Pendente', className: 'bg-white/[0.08] text-white/50' },
  disponivel: { label: 'Disponível', className: 'bg-emerald-500/15 text-emerald-400' },
  paga: { label: 'Paga', className: 'bg-[#ff8a3d]/15 text-[#ff8a3d]' },
  cancelada: { label: 'Cancelada', className: 'bg-red-500/15 text-red-400' },
  bloqueada: { label: 'Bloqueada', className: 'bg-red-500/15 text-red-400' },
  em_analise: { label: 'Em análise', className: 'bg-[#ffb566]/15 text-[#ffb566]' },
}

const SAQUE_LABEL: Record<SaqueStatus, { label: string; className: string }> = {
  solicitado: { label: 'Solicitado', className: 'bg-[#ffb566]/15 text-[#ffb566]' },
  aprovado: { label: 'Aprovado', className: 'bg-[#ff8a3d]/15 text-[#ff8a3d]' },
  pago: { label: 'Pago', className: 'bg-emerald-500/15 text-emerald-400' },
  recusado: { label: 'Recusado', className: 'bg-red-500/15 text-red-400' },
}

function formatData(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
}

export default function AfiliadosPage() {
  const [modo, setModo] = useState<'padrao' | 'alternativo'>('padrao')
  const [copiado, setCopiado] = useState(false)
  const [saques, setSaques] = useState(SAQUES)
  const [dialogAberto, setDialogAberto] = useState(false)
  const [valor, setValor] = useState('')
  const [chavePix, setChavePix] = useState('')

  const saldoExibido = modo === 'alternativo' ? AFILIADO.saldoDemo : AFILIADO.saldoDisponivel
  const podeSacar = AFILIADO.saldoDisponivel >= AFILIADO.withdrawalMin
  const link = `laranjapay.com/r/${AFILIADO.code}`

  function copiarLink() {
    navigator.clipboard.writeText(`https://${link}`)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 1500)
  }

  function confirmarSaque() {
    const valorNum = Number(valor.replace(',', '.'))
    if (!valorNum || !chavePix.trim()) return
    setSaques((prev) => [{ id: `s${Date.now()}`, data: new Date().toISOString().slice(0, 10), valor: valorNum, chavePix, status: 'solicitado' }, ...prev])
    setDialogAberto(false)
    setValor('')
    setChavePix('')
  }

  return (
    <PainelShell title="Afiliados">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Hero com link de indicação */}
        <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-[#1a0e05] via-black to-black">
          <div className="grid gap-0 lg:grid-cols-[1.3fr_1fr]">
            <div className="p-7 sm:p-9">
              <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-[#ff8a3d] to-[#c24f00] text-white">
                  <Gift className="h-5 w-5" />
                </span>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/40">Programa de afiliados</p>
              </div>
              <h2 className="mt-4 text-2xl font-medium tracking-tight text-white sm:text-3xl">Indique e ganhe {AFILIADO.commissionRateBps / 100}% de comissão</h2>
              <p className="mt-2 max-w-md text-[13.5px] leading-relaxed text-white/55">
                Compartilhe seu link exclusivo. A cada venda feita por quem se cadastrar através dele, você recebe uma comissão automática.
              </p>

              <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex flex-1 items-center gap-2 rounded-2xl border border-white/[0.1] bg-white/[0.03] px-4 py-3">
                  <span className="truncate font-mono text-[13px] text-white/75">{link}</span>
                </div>
                <button
                  onClick={copiarLink}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-[#ff8a3d]/40 bg-[#ff8a3d]/10 px-4 py-3 text-[13px] font-semibold text-[#ff8a3d] transition-colors hover:bg-[#ff8a3d]/20"
                >
                  {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiado ? 'Copiado' : 'Copiar link'}
                </button>
              </div>
              <p className="mt-2 font-mono text-[11px] text-white/30">Código: {AFILIADO.code}</p>
            </div>

            <div className="flex flex-col justify-center gap-4 border-t border-white/[0.06] bg-black/30 p-7 sm:p-9 lg:border-l lg:border-t-0">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
                  {modo === 'alternativo' ? 'Saldo demonstração' : 'Saldo disponível'}
                </p>
                {AFILIADO.canWithdrawDemoBalance && (
                  <button
                    onClick={() => setModo((m) => (m === 'padrao' ? 'alternativo' : 'padrao'))}
                    title="Alternar visão"
                    className="grid h-8 w-8 place-items-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>
                )}
              </div>
              <p className="text-4xl font-semibold tabular-nums text-white">{formatBRL(saldoExibido)}</p>
              <button
                onClick={() => setDialogAberto(true)}
                disabled={!podeSacar}
                className="btn-brand w-full rounded-2xl py-3 text-[13.5px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                Solicitar saque
              </button>
              {!podeSacar && (
                <p className="text-center text-[11.5px] text-white/35">Mínimo de {formatBRL(AFILIADO.withdrawalMin)} para sacar</p>
              )}
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid gap-3.5 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
            <div className="flex items-center gap-2 text-white/40"><Wallet className="h-4 w-4" /><p className="font-mono text-[11px] uppercase tracking-[0.12em]">Saldo disponível</p></div>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-white">{formatBRL(AFILIADO.saldoDisponivel)}</p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
            <div className="flex items-center gap-2 text-white/40"><Percent className="h-4 w-4" /><p className="font-mono text-[11px] uppercase tracking-[0.12em]">Comissão</p></div>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-white">{AFILIADO.commissionRateBps / 100}%</p>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
            <div className="flex items-center gap-2 text-white/40"><Users className="h-4 w-4" /><p className="font-mono text-[11px] uppercase tracking-[0.12em]">Indicações</p></div>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-white">{modo === 'alternativo' ? TRANSACOES_DEMO.filter((t) => t.tipo === 'entrada').length : COMISSOES.length}</p>
          </div>
        </div>

        {modo === 'padrao' ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Comissões</h3>
              {COMISSOES.length === 0 ? (
                <p className="mt-6 text-center text-sm text-white/35">Nenhuma comissão ainda.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-white/[0.06] text-white/35">
                        <th className="pb-2 font-normal">Data</th>
                        <th className="pb-2 font-normal">Transação</th>
                        <th className="pb-2 font-normal">Comissão</th>
                        <th className="pb-2 font-normal">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {COMISSOES.map((c) => (
                        <tr key={c.id} className="border-b border-white/[0.04] last:border-0">
                          <td className="py-2.5 text-white/60">{formatData(c.data)}</td>
                          <td className="py-2.5 tabular-nums text-white/70">{formatBRL(c.valorTransacao)}</td>
                          <td className="py-2.5 font-semibold tabular-nums text-white">{formatBRL(c.comissao)}</td>
                          <td className="py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${COMISSAO_LABEL[c.status].className}`}>{COMISSAO_LABEL[c.status].label}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Histórico de saques</h3>
              {saques.length === 0 ? (
                <p className="mt-6 text-center text-sm text-white/35">Nenhum saque ainda.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-white/[0.06] text-white/35">
                        <th className="pb-2 font-normal">Data</th>
                        <th className="pb-2 font-normal">Valor</th>
                        <th className="pb-2 font-normal">Chave PIX</th>
                        <th className="pb-2 font-normal">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {saques.map((s) => (
                        <tr key={s.id} className="border-b border-white/[0.04] last:border-0">
                          <td className="py-2.5 text-white/60">{formatData(s.data)}</td>
                          <td className="py-2.5 font-semibold tabular-nums text-white">{formatBRL(s.valor)}</td>
                          <td className="py-2.5 font-mono text-[12px] text-white/60">{s.chavePix}</td>
                          <td className="py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${SAQUE_LABEL[s.status].className}`}>{SAQUE_LABEL[s.status].label}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Extrato</h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-white/[0.06] text-white/35">
                    <th className="pb-2 font-normal">Data</th>
                    <th className="pb-2 font-normal">Descrição</th>
                    <th className="pb-2 font-normal">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {TRANSACOES_DEMO.map((t) => (
                    <tr key={t.id} className="border-b border-white/[0.04] last:border-0">
                      <td className="py-2.5 text-white/60">{formatData(t.data)}</td>
                      <td className="py-2.5 text-white/70">{t.descricao}</td>
                      <td className={`py-2.5 flex items-center gap-1 font-semibold tabular-nums ${t.tipo === 'entrada' ? 'text-emerald-400' : 'text-red-400'}`}>
                        {t.tipo === 'entrada' ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                        {t.tipo === 'entrada' ? '+' : '-'}{formatBRL(t.valor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/bobo-da-corte.png"
            alt="Pintura de um bobo da corte sentado sozinho à mesa, em tons de laranja"
            className="h-[180px] w-full object-cover sm:h-[220px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Ganhe indicando</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Sua rede, sua renda</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Quanto mais gente você traz pra LaranjaPay, mais comissão cai automaticamente na sua conta.
            </p>
          </div>
        </div>
      </div>

      {dialogAberto && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/[0.1] bg-[#0a0705] p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium tracking-tight text-white">Solicitar saque</h3>
              <button onClick={() => setDialogAberto(false)} className="grid h-8 w-8 place-items-center rounded-lg text-white/40 hover:bg-white/[0.06] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <label className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/40">Valor</label>
                <input
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  placeholder="0,00"
                  className="mt-1.5 w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-[14px] text-white placeholder:text-white/25 focus:border-[#ff8a3d]/50 focus:outline-none"
                />
                <p className="mt-1 text-[11.5px] text-white/35">Disponível: {formatBRL(AFILIADO.saldoDisponivel)} · Mínimo: {formatBRL(AFILIADO.withdrawalMin)}</p>
              </div>
              <div>
                <label className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/40">Chave PIX</label>
                <input
                  value={chavePix}
                  onChange={(e) => setChavePix(e.target.value)}
                  placeholder="CPF, e-mail, telefone ou aleatória"
                  className="mt-1.5 w-full rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-[14px] text-white placeholder:text-white/25 focus:border-[#ff8a3d]/50 focus:outline-none"
                />
              </div>
              <button onClick={confirmarSaque} className="btn-brand w-full rounded-xl py-3 text-[13.5px] font-semibold text-white">
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </PainelShell>
  )
}

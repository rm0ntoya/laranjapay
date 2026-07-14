import { useState } from 'react'
import {
  Mail, Send, CheckCircle2, Clock, XCircle, Zap, Gem, BellRing, QrCode,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL } from '../lib/painel-mock'

type Wallet = 'principal' | 'plus'
type Status = 'pago' | 'pendente' | 'expirado'
type Cobranca = { id: string; email: string; valor: number; descricao: string; status: Status; enviadoEm: string }

const HISTORICO: Cobranca[] = [
  { id: 'e1', email: 'cliente1@gmail.com', valor: 350, descricao: 'Mentoria — sessão avulsa', status: 'pago', enviadoEm: '12/07 às 14:20' },
  { id: 'e2', email: 'financeiro@empresa.com', valor: 1200, descricao: 'Fatura #0892', status: 'pendente', enviadoEm: '13/07 às 09:05' },
  { id: 'e3', email: 'ana.beatriz@outlook.com', valor: 89.9, descricao: '', status: 'expirado', enviadoEm: '10/07 às 18:47' },
]

function StatusBadge({ status }: { status: Status }) {
  const map = {
    pago: { icon: CheckCircle2, cls: 'bg-emerald-500/15 text-emerald-400', label: 'Pago' },
    pendente: { icon: Clock, cls: 'bg-[#ffb566]/15 text-[#ffb566]', label: 'Pendente' },
    expirado: { icon: XCircle, cls: 'bg-red-500/15 text-red-400', label: 'Expirado' },
  } as const
  const { icon: Icon, cls, label } = map[status]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide ${cls}`}>
      <Icon className="h-3 w-3" /> {label}
    </span>
  )
}

export default function CobrarEmailPage() {
  const [valor, setValor] = useState('')
  const [email, setEmail] = useState('')
  const [descricao, setDescricao] = useState('')
  const [wallet, setWallet] = useState<Wallet>('principal')
  const [lembretes, setLembretes] = useState(true)
  const [sent, setSent] = useState<{ email: string; valor: number } | null>(null)

  const numericValor = Number(valor.replace(/\D/g, '')) / 100
  const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const podeEnviar = numericValor > 0 && emailValido

  function handleValor(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 9)
    setValor(digits ? formatBRL(Number(digits) / 100).replace('R$', '').trim() : '')
  }

  function enviar() {
    if (!podeEnviar) return
    setSent({ email: email.trim(), valor: numericValor })
    setValor('')
    setEmail('')
    setDescricao('')
  }

  return (
    <PainelShell title="Cobrar por Email">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Vendas</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Cobrar por e-mail</h2>
          <p className="mt-1.5 text-sm text-white/55">
            Envia uma cobrança PIX direto pro e-mail de quem vai pagar, com QR code e código copia-e-cola prontos.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl sm:p-7">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Valor</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-white/40">R$</span>
                  <input
                    value={valor}
                    onChange={(e) => handleValor(e.target.value)}
                    inputMode="decimal"
                    placeholder="0,00"
                    className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-11 pr-4 text-base font-semibold tabular-nums text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                  E-mail do destinatário
                </label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  placeholder="cliente@email.com"
                  className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Carteira de recebimento</label>
              <div className="inline-flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
                {(['principal', 'plus'] as Wallet[]).map((w) => (
                  <button
                    key={w}
                    onClick={() => setWallet(w)}
                    className={`flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${
                      wallet === w ? 'bg-[#ff6a00] text-white' : 'text-white/55 hover:text-white'
                    }`}
                  >
                    {w === 'principal' ? <Zap className="h-3.5 w-3.5" /> : <Gem className="h-3.5 w-3.5" />}
                    {w === 'principal' ? 'PIX Principal' : 'PIX Plus'}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                Descrição <span className="normal-case tracking-normal text-white/30">(opcional)</span>
              </label>
              <input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value.slice(0, 140))}
                placeholder="Ex.: Fatura #123"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>

            <label className="mt-4 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm">
              <input
                type="checkbox"
                checked={lembretes}
                onChange={(e) => setLembretes(e.target.checked)}
                className="h-4 w-4 accent-[#ff6a00]"
              />
              <span className="flex items-center gap-1.5 text-white/70">
                <BellRing className="h-3.5 w-3.5 text-white/40" />
                <span className="font-medium text-white/90">Enviar lembretes automáticos</span> se o cliente não pagar em 24h.
              </span>
            </label>

            <button
              onClick={enviar}
              disabled={!podeEnviar}
              className="btn-brand mt-5 flex h-12 items-center justify-center gap-2 rounded-xl px-8 text-sm font-semibold text-white disabled:opacity-40"
            >
              <Send className="h-4 w-4" /> Enviar cobrança por e-mail
            </button>

            {sent && (
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                <p className="text-sm text-white/80">
                  Cobrança de <span className="font-semibold text-white">{formatBRL(sent.valor)}</span> enviada pra{' '}
                  <span className="font-semibold text-white">{sent.email}</span>.
                </p>
              </div>
            )}
          </div>

          {/* Preview do email */}
          <div className="lg:sticky lg:top-6">
            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
              <p className="mb-3 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
                <Mail className="h-3.5 w-3.5" /> Prévia do e-mail
              </p>
              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0d0906]">
                <div className="space-y-1 border-b border-white/[0.06] px-4 py-3 text-[12px]">
                  <p className="text-white/40">
                    De: <span className="text-white/70">LaranjaPay &lt;cobrancas@laranjapay.com&gt;</span>
                  </p>
                  <p className="text-white/40">
                    Para: <span className="text-white/70">{email || 'cliente@email.com'}</span>
                  </p>
                  <p className="text-white/40">
                    Assunto: <span className="text-white/70">Você recebeu uma cobrança{descricao ? ` — ${descricao}` : ''}</span>
                  </p>
                </div>
                <div className="p-5 text-center">
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">Valor a pagar</p>
                  <p className="mt-1 text-3xl font-semibold tabular-nums text-white">
                    {numericValor > 0 ? formatBRL(numericValor) : 'R$ 0,00'}
                  </p>
                  <div className="mx-auto mt-4 grid h-24 w-24 place-items-center rounded-xl border border-white/[0.1] bg-white/[0.03] text-white/25">
                    <QrCode className="h-9 w-9" />
                  </div>
                  <button className="btn-brand mt-4 flex h-10 w-full items-center justify-center rounded-lg text-[13px] font-semibold text-white">
                    Pagar com PIX
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Histórico */}
        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <h3 className="mb-4 text-sm font-semibold text-white">Cobranças enviadas</h3>
          {HISTORICO.length === 0 ? (
            <p className="py-8 text-center text-sm text-white/40">Nenhuma cobrança por e-mail enviada ainda.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06] font-mono text-[10px] uppercase tracking-wide text-white/35">
                    <th className="pb-2.5 pr-4 font-medium">Destinatário</th>
                    <th className="pb-2.5 pr-4 font-medium">Valor</th>
                    <th className="pb-2.5 pr-4 font-medium">Descrição</th>
                    <th className="pb-2.5 pr-4 font-medium">Status</th>
                    <th className="pb-2.5 font-medium">Enviado em</th>
                  </tr>
                </thead>
                <tbody>
                  {HISTORICO.map((c) => (
                    <tr key={c.id} className="border-b border-white/[0.04] last:border-0">
                      <td className="py-3 pr-4 font-medium text-white/85">{c.email}</td>
                      <td className="py-3 pr-4 tabular-nums text-white/70">{formatBRL(c.valor)}</td>
                      <td className="py-3 pr-4 text-white/45">{c.descricao || '—'}</td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="py-3 text-white/40">{c.enviadoEm}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/email-banner.png"
            alt="Pintura de uma máscara com bigode e capuz vermelho, em tons de laranja"
            className="h-[200px] w-full object-cover sm:h-[240px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Direto na caixa de entrada</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Cobrança que ninguém ignora</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              QR code, código copia-e-cola e lembrete automático — tudo isso já dentro do e-mail que o cliente recebe.
            </p>
          </div>
        </div>
      </div>
    </PainelShell>
  )
}

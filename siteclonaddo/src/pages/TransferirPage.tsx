import { useState } from 'react'
import { motion } from 'motion/react'
import { Search, Users, Check, ArrowLeftRight, Delete, ShieldCheck } from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL, painelMock } from '../lib/painel-mock'

type Contato = { id: string; username: string; nome: string; iniciais: string }

const CONTATOS: Contato[] = [
  { id: 'c1', username: 'anacosta', nome: 'Ana Costa', iniciais: 'AC' },
  { id: 'c2', username: 'carlosmendes', nome: 'Carlos Mendes', iniciais: 'CM' },
  { id: 'c3', username: 'juliateixeira', nome: 'Julia Teixeira', iniciais: 'JT' },
  { id: 'c4', username: 'pedroalves', nome: 'Pedro Alves', iniciais: 'PA' },
]

const PRESETS = [20, 50, 100, 200]

function Keypad({ onComplete }: { onComplete: () => void }) {
  const [digits, setDigits] = useState('')
  function press(d: string) {
    if (digits.length >= 6) return
    const next = digits + d
    setDigits(next)
    if (next.length === 6) setTimeout(onComplete, 350)
  }
  return (
    <div className="mx-auto max-w-[240px]">
      <div className="mb-5 flex justify-center gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={i} className={`h-3 w-3 rounded-full border ${i < digits.length ? 'border-[#ff6a00] bg-[#ff6a00]' : 'border-white/20'}`} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            onClick={() => press(d)}
            className="grid h-12 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] font-medium text-white transition-colors hover:bg-white/[0.07] active:scale-[0.95]"
          >
            {d}
          </button>
        ))}
        <div />
        <button
          onClick={() => press('0')}
          className="grid h-12 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] font-medium text-white transition-colors hover:bg-white/[0.07] active:scale-[0.95]"
        >
          0
        </button>
        <button
          onClick={() => setDigits((d) => d.slice(0, -1))}
          className="grid h-12 place-items-center rounded-xl text-white/40 transition-colors hover:bg-white/[0.05] hover:text-white active:scale-[0.95]"
        >
          <Delete className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

export default function TransferirPage() {
  const [busca, setBusca] = useState('')
  const [selecionado, setSelecionado] = useState<Contato | null>(null)
  const [valor, setValor] = useState(0)
  const [custom, setCustom] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [done, setDone] = useState(false)

  const filtrados = CONTATOS.filter(
    (c) => !busca.trim() || c.nome.toLowerCase().includes(busca.toLowerCase()) || c.username.includes(busca.toLowerCase())
  )

  function handleCustom(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 9)
    setCustom(digits)
    if (digits) setValor(Number(digits) / 100)
  }

  function reiniciar() {
    setSelecionado(null)
    setBusca('')
    setValor(0)
    setCustom('')
    setConfirmando(false)
    setDone(false)
  }

  return (
    <PainelShell title="Transferir">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Transferência interna</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Transferir para outro LaranjaPay</h2>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl sm:p-7">
            {done ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="py-6 text-center"
              >
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-400">
                  <Check className="h-7 w-7" />
                </span>
                <h3 className="mt-3 text-lg font-semibold text-white">Transferência realizada!</h3>
                <p className="mt-1 text-sm text-white/55">
                  {formatBRL(valor)} enviados para <span className="font-medium text-white/85">{selecionado?.nome}</span>
                </p>
                <p className="mt-0.5 text-xs text-white/40">Sem taxa — transferência interna LaranjaPay</p>
                <button onClick={reiniciar} className="btn-brand mt-6 h-11 w-full rounded-xl text-sm font-semibold text-white">
                  Nova transferência
                </button>
              </motion.div>
            ) : !selecionado ? (
              <>
                <div className="mb-5 flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
                    <Users className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-white">Quem vai receber?</h3>
                    <p className="text-[13px] text-white/45">Busque pelo @usuário LaranjaPay</p>
                  </div>
                </div>

                <div className="relative">
                  <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
                  <input
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="@usuário ou nome"
                    className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-11 pr-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                  />
                </div>

                <p className="mb-2 mt-5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
                  {busca ? 'Resultados' : 'Contatos recentes'}
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {filtrados.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setSelecionado(c)}
                      className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 transition-colors hover:border-white/20 hover:bg-white/[0.04]"
                    >
                      <span className="grid h-11 w-11 place-items-center rounded-full bg-[#ff6a00]/10 text-sm font-semibold text-[#ff8a3d]">
                        {c.iniciais}
                      </span>
                      <span className="truncate text-[13px] font-medium text-white/85">{c.nome.split(' ')[0]}</span>
                    </button>
                  ))}
                  {filtrados.length === 0 && (
                    <p className="col-span-full py-6 text-center text-sm text-white/40">Nenhum contato encontrado.</p>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-[#ff6a00]/10 text-sm font-semibold text-[#ff8a3d]">
                      {selecionado.iniciais}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">{selecionado.nome}</p>
                      <p className="text-[12px] text-white/45">@{selecionado.username} · LaranjaPay</p>
                    </div>
                  </div>
                  <button onClick={() => setSelecionado(null)} className="text-xs font-medium text-white/45 hover:text-white/80">
                    Trocar
                  </button>
                </div>

                {!confirmando ? (
                  <>
                    <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Valor</label>
                    <div className="relative">
                      <span className="absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-semibold text-white/30">R$</span>
                      <input
                        inputMode="numeric"
                        value={custom ? formatBRL(Number(custom) / 100).replace('R$', '').trim() : ''}
                        onChange={(e) => handleCustom(e.target.value)}
                        placeholder="0,00"
                        className="h-[4.5rem] w-full rounded-2xl border border-white/[0.08] bg-white/[0.03] py-4 pl-16 pr-5 text-4xl font-semibold tabular-nums tracking-tight text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {PRESETS.map((v) => (
                        <button
                          key={v}
                          onClick={() => {
                            setValor(v)
                            setCustom(String(v * 100))
                          }}
                          className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 font-mono text-[12px] tabular-nums text-white/60 transition-colors hover:border-white/20 hover:text-white"
                        >
                          {formatBRL(v)}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs font-medium text-emerald-400">Sem taxa — transferência interna</p>

                    <button
                      onClick={() => valor > 0 && setConfirmando(true)}
                      disabled={valor <= 0}
                      className="btn-brand mt-5 flex h-12 w-full items-center justify-center rounded-xl text-sm font-semibold text-white disabled:opacity-40"
                    >
                      Continuar
                    </button>
                  </>
                ) : (
                  <>
                    <div className="mb-5 space-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-sm">
                      <div className="flex justify-between">
                        <span className="text-white/45">Para</span>
                        <span className="font-medium text-white/85">{selecionado.nome}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-white/45">Valor</span>
                        <span className="font-semibold tabular-nums text-white">{formatBRL(valor)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-white/45">Taxa</span>
                        <span className="font-medium text-emerald-400">Grátis</span>
                      </div>
                    </div>
                    <p className="mb-4 flex items-center justify-center gap-1.5 text-center text-xs text-white/45">
                      <ShieldCheck className="h-3.5 w-3.5" /> Digite sua chave de segurança pra confirmar
                    </p>
                    <Keypad onComplete={() => setDone(true)} />
                  </>
                )}
              </>
            )}
          </div>

          <div className="lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-4">
            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Transferindo de</p>
              <div className="flex items-center gap-3 rounded-2xl border border-[#ff6a00]/30 bg-[#ff6a00]/[0.06] px-4 py-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
                  <ArrowLeftRight className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-white/70">PIX Principal</p>
                  <p className="truncate text-lg font-semibold tabular-nums text-white">
                    {formatBRL(painelMock.saldoPorCarteira.principal)}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
              <p className="text-sm font-semibold text-white">Entre contas LaranjaPay</p>
              <p className="mt-2 text-[13px] leading-relaxed text-white/50">
                Transferências pra outro usuário LaranjaPay caem na hora e nunca têm taxa — diferente do
                PIX pra fora, que tem a taxa fixa de envio.
              </p>
            </div>
          </div>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/transferir-banner.png"
            alt="Pintura de um homem de boné, olhar direto, em tons de laranja"
            className="h-[200px] w-full object-cover sm:h-[240px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Rede LaranjaPay</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Fica tudo em família</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Quanto mais gente na rede LaranjaPay, menos taxa circula — convide quem também recebe PIX.
            </p>
          </div>
        </div>
      </div>
    </PainelShell>
  )
}

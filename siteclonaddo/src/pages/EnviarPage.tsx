import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Zap, Gem, ArrowUpRight, Check, ChevronDown, ShieldCheck, Delete, Download, User, KeyRound,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL, painelMock } from '../lib/painel-mock'

type Wallet = 'principal' | 'plus'
type Step = 1 | 2 | 3 | 4

const WALLET_LABEL: Record<Wallet, string> = { principal: 'PIX Principal', plus: 'PIX Plus' }
const TAXA_FIXA = 1.99
const PRESETS = [20, 50, 100, 200, 500]

type ChaveTipo = 'cpf' | 'email' | 'telefone' | 'aleatória'

function detectarTipo(chave: string): ChaveTipo | null {
  const v = chave.trim()
  if (!v) return null
  if (/^\d{11}$/.test(v.replace(/\D/g, '')) && v.replace(/\D/g, '').length === 11) return 'cpf'
  if (/@/.test(v)) return 'email'
  if (/^\+?\d{10,13}$/.test(v.replace(/\D/g, '')) && v.replace(/\D/g, '').length >= 10) return 'telefone'
  if (v.length >= 20) return 'aleatória'
  return null
}

function StepRow({
  n,
  active,
  done,
  title,
  summary,
  onEdit,
  children,
}: {
  n: number
  active: boolean
  done: boolean
  title: string
  summary?: string
  onEdit?: () => void
  children?: React.ReactNode
}) {
  return (
    <div className="flex gap-4">
      <div className="flex flex-col items-center">
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-mono text-[13px] font-semibold transition-colors ${
            done
              ? 'bg-emerald-500/15 text-emerald-400'
              : active
                ? 'bg-[#ff6a00] text-white'
                : 'bg-white/[0.05] text-white/35'
          }`}
        >
          {done ? <Check className="h-4 w-4" /> : n}
        </span>
        <span className={`mt-1 w-px flex-1 ${done ? 'bg-emerald-500/25' : 'bg-white/[0.08]'}`} />
      </div>
      <div className="min-w-0 flex-1 pb-8">
        <button
          onClick={done ? onEdit : undefined}
          className={`flex w-full items-center justify-between gap-3 text-left ${done ? 'cursor-pointer' : 'cursor-default'}`}
        >
          <p className={`text-[15px] font-semibold ${active || done ? 'text-white' : 'text-white/35'}`}>{title}</p>
          {done && (
            <span className="flex items-center gap-1 text-[13px] text-white/45">
              {summary}
              <ChevronDown className="h-3.5 w-3.5" />
            </span>
          )}
        </button>
        <AnimatePresence initial={false}>
          {active && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="pt-4">{children}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function Keypad({ onComplete }: { onComplete: () => void }) {
  const [digits, setDigits] = useState<string>('')

  function press(d: string) {
    if (digits.length >= 6) return
    const next = digits + d
    setDigits(next)
    if (next.length === 6) setTimeout(onComplete, 350)
  }

  return (
    <div className="mx-auto max-w-[260px]">
      <div className="mb-6 flex justify-center gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <span
            key={i}
            className={`h-3 w-3 rounded-full border transition-colors ${
              i < digits.length ? 'border-[#ff6a00] bg-[#ff6a00]' : 'border-white/20'
            }`}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            onClick={() => press(d)}
            className="grid h-14 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-lg font-medium text-white transition-colors hover:bg-white/[0.07] active:scale-[0.95]"
          >
            {d}
          </button>
        ))}
        <div />
        <button
          onClick={() => press('0')}
          className="grid h-14 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-lg font-medium text-white transition-colors hover:bg-white/[0.07] active:scale-[0.95]"
        >
          0
        </button>
        <button
          onClick={() => setDigits((d) => d.slice(0, -1))}
          className="grid h-14 place-items-center rounded-2xl text-white/40 transition-colors hover:bg-white/[0.05] hover:text-white active:scale-[0.95]"
        >
          <Delete className="h-5 w-5" />
        </button>
      </div>
    </div>
  )
}

export default function EnviarPage() {
  const [step, setStep] = useState<Step>(1)
  const [wallet, setWallet] = useState<Wallet>('principal')
  const [valor, setValor] = useState(100)
  const [custom, setCustom] = useState('')
  const [chave, setChave] = useState('')
  const [nome, setNome] = useState('')
  const [done, setDone] = useState(false)

  const tipoChave = detectarTipo(chave)
  const total = valor + TAXA_FIXA
  const transacaoId = `TX${Math.abs(chave.length * 7919 + nome.length * 104729 + Math.round(valor * 100)).toString(16).toUpperCase().slice(0, 10)}`

  function handleCustom(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 9)
    setCustom(digits)
    if (digits) setValor(Number(digits) / 100)
  }

  const step1Ok = valor > 0
  const step2Ok = chave.trim().length >= 3 && nome.trim().length >= 3

  function reiniciar() {
    setStep(1)
    setWallet('principal')
    setValor(100)
    setCustom('')
    setChave('')
    setNome('')
    setDone(false)
  }

  return (
    <PainelShell title="Enviar">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Enviar via PIX</p>
            <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Transferir dinheiro</h2>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-black/30 px-4 py-2.5">
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
              <ArrowUpRight className="h-3 w-3" /> Enviado hoje
            </p>
            <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-white">
              {formatBRL(painelMock.statsHoje.enviadoHoje)}
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        {done ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="rounded-3xl border border-white/[0.08] bg-black/40 backdrop-blur-xl"
          >
            <div className="flex flex-col items-center gap-2 border-b border-white/[0.06] px-6 pb-6 pt-8 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-400">
                <Check className="h-7 w-7" />
              </span>
              <h3 className="mt-1 text-lg font-semibold text-white">Comprovante de transferência</h3>
              <p className="text-3xl font-semibold tabular-nums text-white">{formatBRL(valor)}</p>
              <p className="font-mono text-[12px] text-white/40">
                {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date())}
              </p>
            </div>
            <dl className="space-y-2.5 px-6 py-5 text-sm">
              {[
                ['Destinatário', nome.trim()],
                ['Chave PIX', chave.trim()],
                ['Carteira', WALLET_LABEL[wallet]],
                ['Taxa', formatBRL(TAXA_FIXA)],
                ['Total debitado', formatBRL(total)],
                ['ID da transação', transacaoId],
              ].map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-3">
                  <dt className="text-white/45">{k}</dt>
                  <dd className="max-w-[60%] break-all text-right font-medium text-white/85">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="flex gap-3 px-6 pb-6">
              <button className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.1] text-sm font-medium text-white/80 transition-colors hover:border-white/25 hover:text-white">
                <Download className="h-4 w-4" /> Exportar PDF
              </button>
              <button onClick={reiniciar} className="btn-brand h-12 flex-1 rounded-xl text-sm font-semibold text-white">
                Nova transferência
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl sm:p-7">
            <StepRow
              n={1}
              active={step === 1}
              done={step > 1}
              title="Carteira e valor"
              summary={`${WALLET_LABEL[wallet]} · ${formatBRL(valor)}`}
              onEdit={() => setStep(1)}
            >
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
                    {WALLET_LABEL[w]}
                  </button>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {PRESETS.map((v) => (
                  <button
                    key={v}
                    onClick={() => {
                      setValor(v)
                      setCustom('')
                    }}
                    className={`h-11 rounded-xl border text-sm font-semibold tabular-nums transition-colors ${
                      valor === v && !custom
                        ? 'border-transparent bg-[#ff6a00] text-white'
                        : 'border-white/[0.08] bg-white/[0.02] text-white/70 hover:bg-white/[0.05]'
                    }`}
                  >
                    {formatBRL(v)}
                  </button>
                ))}
              </div>
              <div className="relative mt-2">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-white/40">R$</span>
                <input
                  inputMode="numeric"
                  value={custom ? formatBRL(Number(custom) / 100).replace('R$', '').trim() : ''}
                  onChange={(e) => handleCustom(e.target.value)}
                  placeholder="Outro valor"
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-11 pr-4 text-sm font-semibold tabular-nums text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                />
              </div>

              <button
                onClick={() => step1Ok && setStep(2)}
                disabled={!step1Ok}
                className="btn-brand mt-5 flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white disabled:opacity-40"
              >
                Continuar
              </button>
            </StepRow>

            <StepRow
              n={2}
              active={step === 2}
              done={step > 2}
              title="Destinatário"
              summary={nome ? `${nome.split(' ')[0]} · ${chave}` : undefined}
              onEdit={() => setStep(2)}
            >
              <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-white/80">
                <KeyRound className="h-3.5 w-3.5 text-white/40" /> Chave PIX do destinatário
              </label>
              <input
                value={chave}
                onChange={(e) => setChave(e.target.value)}
                placeholder="CPF, e-mail, telefone ou chave aleatória"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
              {tipoChave && (
                <p className="mt-1.5 text-xs text-white/40">
                  Tipo detectado: <span className="text-white/60">{tipoChave}</span>
                </p>
              )}

              <label className="mb-1.5 mt-4 flex items-center gap-1.5 text-sm font-medium text-white/80">
                <User className="h-3.5 w-3.5 text-white/40" /> Nome completo
              </label>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Carlos Mendes Silva"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />

              <button
                onClick={() => step2Ok && setStep(3)}
                disabled={!step2Ok}
                className="btn-brand mt-5 flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white disabled:opacity-40"
              >
                Continuar
              </button>
            </StepRow>

            <StepRow n={3} active={step === 3} done={step > 3} title="Revisar e confirmar">
              <div className="space-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-white/45">Destinatário</span>
                  <span className="font-medium text-white/85">{nome}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/45">Chave PIX</span>
                  <span className="max-w-[60%] truncate text-right font-medium text-white/85">{chave}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/45">Valor</span>
                  <span className="tabular-nums text-white/85">{formatBRL(valor)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/45">Taxa</span>
                  <span className="tabular-nums text-white/85">{formatBRL(TAXA_FIXA)}</span>
                </div>
                <div className="flex justify-between border-t border-white/[0.06] pt-1.5">
                  <span className="font-medium text-white/70">Total debitado</span>
                  <span className="font-semibold tabular-nums text-white">{formatBRL(total)}</span>
                </div>
              </div>
              <button
                onClick={() => setStep(4)}
                className="btn-brand mt-4 flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white"
              >
                Confirmar transferência
              </button>
            </StepRow>

            <StepRow n={4} active={step === 4} done={false} title="Chave de segurança">
              <p className="mb-5 flex items-center justify-center gap-1.5 text-center text-xs text-white/45">
                <ShieldCheck className="h-3.5 w-3.5" /> Digite sua chave de 6 dígitos pra confirmar
              </p>
              <Keypad onComplete={() => setDone(true)} />
            </StepRow>
          </div>
        )}

        <div className="lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-4">
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
            <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Saldo por carteira</p>
            <div className="space-y-2.5">
              {(['principal', 'plus'] as Wallet[]).map((w) => (
                <div
                  key={w}
                  className={`flex items-center gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                    wallet === w ? 'border-[#ff6a00]/40 bg-[#ff6a00]/[0.06]' : 'border-white/[0.06] bg-white/[0.02]'
                  }`}
                >
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                      w === 'principal' ? 'bg-[#ff6a00]/15 text-[#ff8a3d]' : 'bg-white/[0.08] text-white/80'
                    }`}
                  >
                    {w === 'principal' ? <Zap className="h-4 w-4" /> : <Gem className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-white/70">{WALLET_LABEL[w]}</p>
                    <p className="truncate text-lg font-semibold tabular-nums text-white">
                      {formatBRL(painelMock.saldoPorCarteira[w])}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            {valor > painelMock.saldoPorCarteira[wallet] && (
              <p className="mt-3 text-xs text-red-400">Saldo insuficiente na {WALLET_LABEL[wallet]} pra esse valor.</p>
            )}
          </div>

          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
            <p className="text-sm font-semibold text-white">Sobre a taxa</p>
            <p className="mt-2 text-[13px] leading-relaxed text-white/50">
              Toda transferência PIX tem uma taxa fixa de {formatBRL(TAXA_FIXA)}, cobrada de quem envia — o
              destinatário sempre recebe o valor cheio.
            </p>
          </div>
        </div>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/enviar-banner.png"
            alt="Pintura de duas mãos se estendendo uma em direção à outra, em tons de laranja"
            className="h-[200px] w-full object-cover sm:h-[240px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Confirmação instantânea</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Manda sem pensar duas vezes</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              PIX cai na hora, com chave de segurança própria — sem depender de senha de banco.
            </p>
          </div>
        </div>
      </div>
    </PainelShell>
  )
}

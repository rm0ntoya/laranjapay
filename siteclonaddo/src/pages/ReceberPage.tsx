import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Zap, Gem, Copy, Check, ArrowDownLeft, Clock, Percent, QrCode, Loader2, X } from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL, painelMock } from '../lib/painel-mock'

type Wallet = 'principal' | 'plus'

const WALLET_LABEL: Record<Wallet, string> = { principal: 'PIX Principal', plus: 'PIX Plus' }
const WALLET_MIN_REAIS = 5
const TAXA_PCT = 0.02
const CHIPS = [50, 100, 200, 500]

function calcularTaxa(valor: number, feeMode: 'absorb' | 'pass') {
  if (feeMode === 'pass') {
    const payerPaysReais = valor / (1 - TAXA_PCT)
    return { payerPaysReais, feeReais: payerPaysReais - valor, netCreditReais: valor }
  }
  const feeReais = valor * TAXA_PCT
  return { payerPaysReais: valor, feeReais, netCreditReais: valor - feeReais }
}

function PseudoQR({ seed, dim }: { seed: string; dim?: boolean }) {
  const size = 21
  const cells: boolean[] = []
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  for (let i = 0; i < size * size; i++) {
    h = (h * 1103515245 + 12345) & 0x7fffffff
    cells.push((h >> 8) % 2 === 0)
  }
  const isFinder = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7)
  return (
    <div className={`rounded-2xl bg-white p-3 transition-opacity duration-300 ${dim ? 'opacity-30' : 'opacity-100'}`}>
      <div className="grid gap-px" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, width: 176, height: 176 }}>
        {cells.map((on, i) => {
          const r = Math.floor(i / size)
          const c = i % size
          const finder = isFinder(r, c)
          return <div key={i} className={`h-full w-full ${finder ? 'bg-[#1a1a1a]' : on ? 'bg-[#2b2b2b]' : 'bg-transparent'}`} />
        })}
      </div>
    </div>
  )
}

export default function ReceberPage() {
  const [wallet, setWallet] = useState<Wallet>('principal')
  const [feeMode, setFeeMode] = useState<'absorb' | 'pass'>('absorb')
  const [valor, setValor] = useState('')
  const [descricao, setDescricao] = useState('')
  const [copied, setCopied] = useState(false)
  const [gerado, setGerado] = useState(false)
  const [received, setReceived] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)

  const numericValor = Number(valor.replace(/\D/g, '')) / 100
  const hasValor = numericValor >= WALLET_MIN_REAIS
  const preview = hasValor ? calcularTaxa(numericValor, feeMode) : null
  const codigoPix = `00020126580014BR.GOV.BCB.PIX0136laranjapay-mock-520400005303986540${numericValor.toFixed(2)}5802BR5913LARANJAPAY6009SAOPAULO`

  function invalidar() {
    setGerado(false)
    setReceived(false)
    setModalOpen(false)
  }

  function confirmarPagamento() {
    setReceived(true)
    setModalOpen(true)
  }

  function handleValorChange(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 9)
    setValor(digits ? formatBRL(Number(digits) / 100).replace('R$', '').trim() : '')
    invalidar()
  }

  function handleCopy() {
    navigator.clipboard?.writeText(codigoPix)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <PainelShell title="Receber">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Receber via PIX</p>
            <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Cobrar um cliente</h2>
          </div>
          <div className="flex gap-2.5">
            <div className="rounded-xl border border-white/[0.08] bg-black/30 px-4 py-2.5">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
                <ArrowDownLeft className="h-3 w-3" /> Hoje
              </p>
              <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-white">
                {formatBRL(painelMock.statsHoje.recebidoHoje)}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-black/30 px-4 py-2.5">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
                <Clock className="h-3 w-3" /> Pendentes
              </p>
              <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-white">
                {painelMock.statsHoje.cobrancasPendentes}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-black/30 px-4 py-2.5">
              <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
                <Percent className="h-3 w-3" /> Taxa média
              </p>
              <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-white">
                {painelMock.statsHoje.taxaMediaPct.toFixed(1)}%
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
          {/* Builder */}
          <div className="space-y-5 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl sm:p-7">
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
              {(['principal', 'plus'] as Wallet[]).map((w) => (
                <button
                  key={w}
                  onClick={() => {
                    setWallet(w)
                    invalidar()
                  }}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${
                    wallet === w ? 'bg-[#ff6a00] text-white' : 'text-white/55 hover:text-white'
                  }`}
                >
                  {w === 'principal' ? <Zap className="h-3.5 w-3.5" /> : <Gem className="h-3.5 w-3.5" />}
                  {WALLET_LABEL[w]}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
                Quanto você quer cobrar?
              </label>
              <div className="relative">
                <span className="absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-semibold text-white/30">R$</span>
                <input
                  inputMode="numeric"
                  value={valor}
                  onChange={(e) => handleValorChange(e.target.value)}
                  placeholder="0,00"
                  className="h-20 w-full rounded-2xl border border-white/[0.08] bg-white/[0.03] pl-16 pr-5 text-5xl font-semibold tabular-nums tracking-tight text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {CHIPS.map((v) => (
                  <button
                    key={v}
                    onClick={() => handleValorChange(String(v * 100))}
                    className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 font-mono text-[12px] tabular-nums text-white/60 transition-colors hover:border-white/20 hover:text-white"
                  >
                    +{formatBRL(v)}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs tabular-nums text-white/40">Valor mínimo: {formatBRL(WALLET_MIN_REAIS)}</p>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
              <div className="pr-4">
                <p className="text-sm font-medium text-white/80">Repassar taxas ao pagador</p>
                <p className="mt-0.5 text-[12px] text-white/45">
                  {feeMode === 'pass' ? 'Você recebe o valor cheio.' : 'Taxa descontada do que você recebe.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={feeMode === 'pass'}
                onClick={() => {
                  setFeeMode(feeMode === 'pass' ? 'absorb' : 'pass')
                  invalidar()
                }}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${feeMode === 'pass' ? 'bg-[#ff6a00]' : 'bg-white/[0.12]'}`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                    feeMode === 'pass' ? 'left-[calc(100%-1.375rem)]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-white/80">Descrição (opcional)</label>
              <input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex.: Pedido #123"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
          </div>

          {/* Resumo / QR */}
          <div className="lg:sticky lg:top-6">
            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 text-center backdrop-blur-xl">
              {received ? (
                <div className="space-y-2.5 py-8">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-400">
                    <Check className="h-7 w-7" />
                  </span>
                  <p className="text-lg font-semibold text-white">Pagamento recebido</p>
                  <p className="text-sm tabular-nums text-white/55">{formatBRL(numericValor)} caiu na {WALLET_LABEL[wallet]}</p>
                </div>
              ) : gerado ? (
                <>
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Aguardando pagamento</p>
                  <p className="mt-1.5 text-3xl font-semibold tabular-nums text-white">{formatBRL(numericValor)}</p>
                  {descricao && <p className="mt-1 truncate text-[13px] text-white/50">{descricao}</p>}

                  <div className="mt-5 flex justify-center">
                    <PseudoQR seed={codigoPix} />
                  </div>

                  <div className="mt-4">
                    <button
                      onClick={handleCopy}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] text-[13px] font-medium text-white/80 transition-colors hover:border-white/20 hover:text-white"
                    >
                      {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                      {copied ? 'Copiado!' : 'Copiar código PIX'}
                    </button>
                  </div>

                  <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#ffb566]/[0.1] py-2.5 text-[13px] font-medium text-[#ffb566]">
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Aguardando confirmação
                  </div>

                  <button onClick={confirmarPagamento} className="mt-3 text-xs font-medium text-[#ff8a3d] hover:underline">
                    (Simular pagamento recebido)
                  </button>
                  <button
                    onClick={() => setGerado(false)}
                    className="mt-3 block w-full text-xs font-medium text-white/40 hover:text-white/70"
                  >
                    Cancelar cobrança
                  </button>
                </>
              ) : (
                <>
                  <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Prévia da cobrança</p>
                  <p className="mt-1.5 text-3xl font-semibold tabular-nums text-white">
                    {hasValor ? formatBRL(numericValor) : '—'}
                  </p>
                  {descricao && hasValor && <p className="mt-1 truncate text-[13px] text-white/50">{descricao}</p>}

                  <div className="mt-5 grid h-[176px] place-items-center rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02]">
                    <div className="text-white/25">
                      <QrCode className="mx-auto h-9 w-9" />
                      <p className="mt-2 text-[12px]">O QR é gerado ao confirmar</p>
                    </div>
                  </div>

                  {preview && (
                    <div className="mt-4 space-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-left text-[13px]">
                      <div className="flex items-center justify-between">
                        <span className="text-white/45">Taxa (2%)</span>
                        <span className="tabular-nums text-white/60">− {formatBRL(preview.feeReais)}</span>
                      </div>
                      <div className="flex items-center justify-between border-t border-white/[0.06] pt-1.5">
                        <span className="font-medium text-white/70">Você recebe</span>
                        <span className="font-semibold tabular-nums text-emerald-400">{formatBRL(preview.netCreditReais)}</span>
                      </div>
                    </div>
                  )}

                  <button
                    onClick={() => setGerado(true)}
                    disabled={!hasValor}
                    className="btn-brand mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
                  >
                    Gerar cobrança
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/bobo-da-corte.png"
            alt="Pintura de um bobo da corte sentado sozinho à mesa, referência ao tema de taxas escondidas"
            className="h-[200px] w-full object-cover sm:h-[240px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Sem letra miúda</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">2% é 2%, sempre</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Nada de taxa escalonada ou surpresa no extrato — a mesma porcentagem em qualquer valor que você cobrar.
            </p>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {modalOpen && (
          <motion.div
            className="fixed inset-0 z-[70] grid place-items-center bg-black/70 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setModalOpen(false)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              className="relative mx-4 w-full max-w-sm overflow-hidden rounded-3xl border border-white/[0.1] bg-[#0a0705] p-8 text-center shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]"
              initial={{ opacity: 0, scale: 0.85, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 10 }}
              transition={{ type: 'spring', stiffness: 300, damping: 24 }}
            >
              <button
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-emerald-500/[0.08] via-transparent to-transparent" />

              <motion.span
                className="relative mx-auto grid h-20 w-20 place-items-center rounded-full bg-emerald-500/15 text-emerald-400"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }}
              >
                <motion.span
                  className="absolute inset-0 rounded-full border border-emerald-400/30"
                  initial={{ scale: 1, opacity: 0.6 }}
                  animate={{ scale: 1.6, opacity: 0 }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: 'easeOut' }}
                />
                <Check className="h-10 w-10" strokeWidth={2.5} />
              </motion.span>

              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2, duration: 0.4 }}
                className="relative mt-5 font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/80"
              >
                Pagamento confirmado
              </motion.p>
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.28, duration: 0.4 }}
                className="relative mt-1.5 text-4xl font-semibold tabular-nums tracking-tight text-white"
              >
                {formatBRL(numericValor)}
              </motion.p>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.36, duration: 0.4 }}
                className="relative mt-1.5 text-sm text-white/50"
              >
                Creditado na {WALLET_LABEL[wallet]}
                {descricao && ` · ${descricao}`}
              </motion.p>

              <motion.button
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.44, duration: 0.4 }}
                onClick={() => setModalOpen(false)}
                className="btn-brand relative mt-6 flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white"
              >
                Continuar
              </motion.button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </PainelShell>
  )
}

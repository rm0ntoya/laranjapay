import { useState } from 'react'
import { QrCode, Zap, Gem, Wallet as WalletIcon, Copy, Loader2, CheckCircle2 } from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL } from '../lib/painel-mock'

type Wallet = 'principal' | 'plus'

const WALLET_LABEL: Record<Wallet, string> = { principal: 'PIX Principal', plus: 'PIX Plus' }
const WALLET_MIN_REAIS = 5

const TAXA_PCT = 0.02

function calcularTaxa(valor: number, feeMode: 'absorb' | 'pass') {
  if (feeMode === 'pass') {
    const payerPaysReais = valor / (1 - TAXA_PCT)
    return { payerPaysReais, feeReais: payerPaysReais - valor, netCreditReais: valor }
  }
  const feeReais = valor * TAXA_PCT
  return { payerPaysReais: valor, feeReais, netCreditReais: valor - feeReais }
}

function WalletCard({ wallet, selected, onClick }: { wallet: Wallet; selected: boolean; onClick: () => void }) {
  const isPrincipal = wallet === 'principal'
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-1 items-center gap-3 rounded-2xl border p-4 text-left transition-colors ${
        selected ? 'border-[#ff6a00]/50 bg-[#ff6a00]/[0.06]' : 'border-white/[0.08] bg-black/30 hover:border-white/20'
      }`}
    >
      <span
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
          isPrincipal ? 'bg-[#ff6a00]/15 text-[#ff8a3d]' : 'bg-white/[0.08] text-white/80'
        }`}
      >
        {isPrincipal ? <Zap className="h-5 w-5" /> : <Gem className="h-5 w-5" />}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-white">{WALLET_LABEL[wallet]}</p>
        <p className="text-[12px] tabular-nums text-white/45">mín. {formatBRL(WALLET_MIN_REAIS)}</p>
      </div>
    </button>
  )
}

function PseudoQR({ seed }: { seed: string }) {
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
    <div className="rounded-2xl border border-white/[0.08] bg-white p-4">
      <div className="grid gap-px" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, width: 220, height: 220 }}>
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
  const [step, setStep] = useState<'form' | 'charge'>('form')
  const [wallet, setWallet] = useState<Wallet>('principal')
  const [feeMode, setFeeMode] = useState<'absorb' | 'pass'>('absorb')
  const [valor, setValor] = useState('')
  const [descricao, setDescricao] = useState('')
  const [payerNome, setPayerNome] = useState('')
  const [error, setError] = useState('')
  const [paid, setPaid] = useState(false)

  const numericValor = Number(valor.replace(/\D/g, '')) / 100
  const hasValor = numericValor >= WALLET_MIN_REAIS
  const preview = hasValor ? calcularTaxa(numericValor, feeMode) : null

  function handleValorChange(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 9)
    setValor(digits ? formatBRL(Number(digits) / 100).replace('R$', '').trim() : '')
  }

  function gerar() {
    if (!hasValor) {
      setError(`Valor mínimo é ${formatBRL(WALLET_MIN_REAIS)}.`)
      return
    }
    setError('')
    setStep('charge')
  }

  const codigoPix = '00020126580014BR.GOV.BCB.PIX0136laranjapay-mock-5204000053039865802BR5913LARANJAPAY6009SAOPAULO'

  if (step === 'charge') {
    return (
      <PainelShell title="Receber">
        <div className="mx-auto max-w-md space-y-5">
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 text-center backdrop-blur-xl">
            {paid ? (
              <div className="space-y-3 py-6">
                <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" />
                <h2 className="text-xl font-semibold text-white">Pagamento recebido!</h2>
                <p className="text-sm text-white/55">
                  Você recebeu <span className="font-semibold text-white">{formatBRL(numericValor)}</span>.
                </p>
                <button
                  onClick={() => {
                    setStep('form')
                    setPaid(false)
                    setValor('')
                  }}
                  className="btn-brand mt-2 inline-flex h-11 items-center justify-center rounded-xl px-6 text-sm font-semibold text-white"
                >
                  Nova cobrança
                </button>
              </div>
            ) : (
              <>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Valor a receber</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums text-white">{formatBRL(numericValor)}</p>
                {descricao && <p className="mt-1 text-sm text-white/55">{descricao}</p>}

                <div className="mt-5 flex justify-center">
                  <PseudoQR seed={codigoPix} />
                </div>

                <div className="mt-5 text-left">
                  <p className="mb-1.5 text-sm font-medium text-white/80">Código copia e cola</p>
                  <div className="flex items-stretch gap-2">
                    <p className="min-w-0 flex-1 truncate rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 font-mono text-[11px] text-white/50">
                      {codigoPix}
                    </p>
                    <button
                      onClick={() => navigator.clipboard?.writeText(codigoPix)}
                      className="btn-brand inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-white"
                    >
                      <Copy className="h-4 w-4" /> Copiar
                    </button>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-[#ffb566]/[0.1] py-2.5 text-sm font-medium text-[#ffb566]">
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Aguardando pagamento
                </div>
                <button onClick={() => setPaid(true)} className="mt-3 text-xs font-medium text-[#ff8a3d] hover:underline">
                  (Simular pagamento recebido)
                </button>
              </>
            )}
          </div>
          {!paid && (
            <button
              onClick={() => setStep('form')}
              className="mx-auto block text-sm font-medium text-white/45 transition-colors hover:text-white/80"
            >
              Cancelar cobrança
            </button>
          )}
        </div>
      </PainelShell>
    )
  }

  return (
    <PainelShell title="Receber">
      <div className="mx-auto max-w-5xl">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Receber via PIX</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Gerar cobrança</h2>
          <p className="mt-1.5 text-sm text-white/55">Gere uma cobrança e receba pagamentos instantaneamente.</p>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <QrCode className="h-5 w-5" />
              </span>
              <h3 className="text-lg font-semibold text-white">Detalhes da cobrança</h3>
            </div>

            <p className="mb-2 text-sm font-medium text-white/80">Carteira de recebimento</p>
            <div className="mb-5 flex gap-3">
              <WalletCard wallet="principal" selected={wallet === 'principal'} onClick={() => setWallet('principal')} />
              <WalletCard wallet="plus" selected={wallet === 'plus'} onClick={() => setWallet('plus')} />
            </div>

            <label className="mb-1.5 block text-sm font-medium text-white/80">Valor</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-white/40">R$</span>
              <input
                inputMode="numeric"
                value={valor}
                onChange={(e) => handleValorChange(e.target.value)}
                placeholder="0,00"
                className="h-14 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-12 pr-4 text-2xl font-semibold tabular-nums text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
            {!error ? (
              <p className="mt-1.5 text-xs tabular-nums text-white/45">Valor mínimo: {formatBRL(WALLET_MIN_REAIS)}</p>
            ) : (
              <p role="alert" className="mt-1.5 text-sm text-red-400">
                {error}
              </p>
            )}

            <div className="mt-4 flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
              <div className="pr-4">
                <p className="text-sm font-medium text-white/80">Repassar taxas ao pagador</p>
                <p className="mt-0.5 text-[12px] text-white/45">
                  {feeMode === 'pass'
                    ? 'Você recebe o valor digitado; pagador paga as taxas.'
                    : 'Pagador paga o valor digitado; taxas descontadas do que você recebe.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={feeMode === 'pass'}
                onClick={() => setFeeMode(feeMode === 'pass' ? 'absorb' : 'pass')}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${feeMode === 'pass' ? 'bg-[#ff6a00]' : 'bg-white/[0.12]'}`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                    feeMode === 'pass' ? 'left-[calc(100%-1.375rem)]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {preview && (
              <div className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-white/50">Pagador paga</span>
                  <span className="font-semibold tabular-nums text-white">{formatBRL(preview.payerPaysReais)}</span>
                </div>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-white/50">Taxa da plataforma (2%)</span>
                  <span className="tabular-nums text-white/50">− {formatBRL(preview.feeReais)}</span>
                </div>
                <div className="mt-1.5 flex items-center justify-between border-t border-white/[0.06] pt-1.5">
                  <span className="font-medium text-white/80">Você recebe</span>
                  <span className="font-semibold tabular-nums text-emerald-400">{formatBRL(preview.netCreditReais)}</span>
                </div>
              </div>
            )}

            <label className="mb-1.5 mt-4 block text-sm font-medium text-white/80">
              Nome do pagador <span className="font-normal text-white/40">(opcional)</span>
            </label>
            <input
              value={payerNome}
              onChange={(e) => setPayerNome(e.target.value)}
              placeholder="Ex.: João Silva"
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
            />

            <label className="mb-1.5 mt-4 block text-sm font-medium text-white/80">Descrição</label>
            <input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex.: Pedido #123"
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
            />
            <p className="mt-1 text-xs text-white/40">Opcional — ajuda você a identificar esse recebimento depois.</p>

            <button
              onClick={gerar}
              className="btn-brand mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white transition-transform hover:scale-[1.005] active:scale-[0.99]"
            >
              Gerar cobrança
            </button>
          </div>

          <div className="hidden gap-4 lg:sticky lg:top-6 lg:flex lg:flex-col">
            {preview ? (
              <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Você vai receber</p>
                <p className="mt-2 flex items-center gap-2 text-2xl font-semibold tabular-nums text-white">
                  <WalletIcon className="h-5 w-5 text-[#ff8a3d]" /> {formatBRL(preview.netCreditReais)}
                </p>
                <p className="mt-1.5 text-[13px] text-white/45">
                  {feeMode === 'pass' ? 'Taxas repassadas ao pagador' : 'Taxas descontadas do valor'}
                </p>
              </div>
            ) : (
              <div className="rounded-3xl border border-white/[0.08] bg-black/30 p-5 text-center backdrop-blur-xl">
                <p className="text-sm font-medium text-white/70">Prévia da cobrança</p>
                <p className="mt-1.5 text-[13px] text-white/45">
                  Digite um valor a partir de {formatBRL(WALLET_MIN_REAIS)} para ver quanto você vai receber.
                </p>
              </div>
            )}

            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
              <p className="mb-3 text-sm font-semibold text-white">Sobre as carteiras</p>
              <div className="space-y-3 text-xs text-white/50">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[#ff6a00]/15 text-[#ff8a3d]">
                    <Zap className="h-3.5 w-3.5" />
                  </span>
                  <p>
                    <span className="font-semibold text-white/80">{WALLET_LABEL.principal}</span> — pagador pode ficar
                    anônimo (nome e CPF/CNPJ opcionais).
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white/[0.08] text-white/70">
                    <Gem className="h-3.5 w-3.5" />
                  </span>
                  <p>
                    <span className="font-semibold text-white/80">{WALLET_LABEL.plus}</span> — exige identificação do
                    pagador (nome e CPF/CNPJ).
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PainelShell>
  )
}

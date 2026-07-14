import { useState } from 'react'
import { Zap, KeyRound, UserRound, Info, Check } from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL, painelMock } from '../lib/painel-mock'

type ChaveTipo = 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria'

const TIPOS: { value: ChaveTipo; label: string }[] = [
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'email', label: 'E-mail' },
  { value: 'telefone', label: 'Telefone' },
  { value: 'aleatoria', label: 'Aleatória' },
]

const DOC_OBRIGATORIO: ChaveTipo[] = ['email', 'telefone', 'aleatoria']

export default function SaqueAutomaticoPage() {
  const cfg = painelMock.autoWithdraw
  const [enabled, setEnabled] = useState(cfg.enabled)
  const [threshold, setThreshold] = useState(String(cfg.thresholdReais * 100))
  const [nome, setNome] = useState('Ruan Pablo')
  const [tipo, setTipo] = useState<ChaveTipo>('email')
  const [chave, setChave] = useState(cfg.chavePix)
  const [doc, setDoc] = useState('')
  const [saved, setSaved] = useState(false)

  const docObrigatorio = DOC_OBRIGATORIO.includes(tipo)

  function handleThreshold(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 9)
    setThreshold(digits)
  }

  function salvar() {
    setSaved(true)
    setTimeout(() => setSaved(false), 2200)
  }

  const inputCls =
    'h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50'
  const labelCls = 'mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40'

  return (
    <PainelShell title="Saque Automático">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Configuração</p>
            <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Saque automático</h2>
          </div>
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              enabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.06] text-white/45'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${enabled ? 'bg-emerald-400' : 'bg-white/40'}`} />
            {enabled ? 'Ativo' : 'Inativo'}
          </span>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/receber-banner.png"
            alt="Pintura de um rosto parcialmente coberto pelo braço, olhar atento, em tons de laranja"
            className="h-[180px] w-full object-cover sm:h-[220px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Zero esforço</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Não deixe dinheiro parado</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Assim que o saldo bater o gatilho, a gente varre tudo pra sua chave PIX — sem você precisar lembrar.
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
          <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <div className="mb-5 flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#ff8a3d]" />
              <h3 className="text-sm font-semibold text-white">Regra de saque</h3>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3.5">
              <span>
                <span className="block text-sm font-medium text-white/85">Saque por limite</span>
                <span className="block text-[12px] text-white/45">Quando saldo ≥ gatilho, dispara o saque</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => setEnabled((v) => !v)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${enabled ? 'bg-[#ff6a00]' : 'bg-white/[0.12]'}`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                    enabled ? 'left-[calc(100%-1.375rem)]' : 'left-0.5'
                  }`}
                />
              </button>
            </label>

            <div className="mt-5">
              <label className={labelCls}>Valor gatilho</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-white/40">R$</span>
                <input
                  inputMode="numeric"
                  value={threshold ? formatBRL(Number(threshold) / 100).replace('R$', '').trim() : ''}
                  onChange={(e) => handleThreshold(e.target.value)}
                  placeholder="0,00"
                  className="h-14 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-12 pr-4 text-2xl font-semibold tabular-nums text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                />
              </div>
              <p className="mt-1.5 text-xs text-white/45">Saca todo o saldo disponível ao atingir este valor.</p>
            </div>

            <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#ffb566]/25 bg-[#ffb566]/[0.08] p-3 text-xs leading-relaxed text-[#ffb566]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>O saque respeita o saldo disponível na conta; varre até o máximo possível, descontada a taxa.</span>
            </div>

            <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-[13px] text-white/45">
              {cfg.enabled ? 'Último saque automático: hoje às 06:30' : 'Nenhum saque automático executado ainda.'}
            </div>
          </section>

          <section className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <div className="mb-5 flex items-center gap-2">
              <UserRound className="h-4 w-4 text-[#ff8a3d]" />
              <h3 className="text-sm font-semibold text-white">Conta de destino</h3>
            </div>

            <div className="space-y-4">
              <div>
                <label className={labelCls}>Nome do recebedor</label>
                <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: João Silva" className={inputCls} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Tipo de chave</label>
                  <select value={tipo} onChange={(e) => setTipo(e.target.value as ChaveTipo)} className={`${inputCls} appearance-none`}>
                    {TIPOS.map((t) => (
                      <option key={t.value} value={t.value} className="bg-[#0a0705]">
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>CPF/CNPJ</label>
                  <input
                    inputMode="numeric"
                    value={doc}
                    onChange={(e) => setDoc(e.target.value)}
                    placeholder="000.000.000-00"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Chave PIX</label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
                  <input
                    value={chave}
                    onChange={(e) => setChave(e.target.value)}
                    placeholder="Chave PIX do recebedor"
                    className={`${inputCls} pl-10`}
                  />
                </div>
                <p className="mt-1.5 text-xs text-white/40">
                  {docObrigatorio ? 'CPF/CNPJ obrigatório para e-mail, telefone ou aleatória.' : 'CPF/CNPJ opcional para chaves CPF/CNPJ.'}
                </p>
              </div>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-white/[0.08] bg-black/30 px-6 py-4">
          <button
            onClick={salvar}
            className="btn-brand flex h-11 min-w-40 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold text-white"
          >
            {saved ? (
              <>
                <Check className="h-4 w-4" /> Salvo!
              </>
            ) : (
              'Salvar configuração'
            )}
          </button>
        </div>
      </div>
    </PainelShell>
  )
}

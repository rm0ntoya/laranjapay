import { useState } from 'react'
import {
  Mail, MessageCircle, Clock, Percent, Gift, Check, AlertTriangle, Sparkles,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'

type Canal = 'email' | 'whatsapp'

type Passo = {
  enabled: boolean
  delayMinutes: number
  discountPercent: number
  messageTemplate: string
  bumpEnabled: boolean
  bumpTitle: string
  bumpAmountCents: number
  bumpDescription: string
}

const VARIAVEIS = [
  '{{nome}}', '{{valor}}', '{{descricao}}', '{{link}}', '{{desconto}}',
  '{{codigo_pix}}', '{{bump_titulo}}', '{{bump_valor}}', '{{bump_link}}',
]

function passoPadrao(delay: number, desconto: number, msg: string): Passo {
  return {
    enabled: true,
    delayMinutes: delay,
    discountPercent: desconto,
    messageTemplate: msg,
    bumpEnabled: false,
    bumpTitle: '',
    bumpAmountCents: 0,
    bumpDescription: '',
  }
}

const SEED: Record<Canal, { passos: Passo[]; agradecimento: { enabled: boolean; messageTemplate: string } }> = {
  email: {
    passos: [
      passoPadrao(15, 0, 'Oi {{nome}}, notamos que sua cobrança de {{valor}} ainda não foi paga. Finalize aqui: {{link}}'),
      passoPadrao(60 * 6, 10, '{{nome}}, separamos {{desconto}}% de desconto pra você fechar agora. Código: {{codigo_pix}}. Link: {{link}}'),
      passoPadrao(60 * 24, 15, 'Última chance, {{nome}}! {{desconto}}% off expira em breve. {{link}}'),
    ],
    agradecimento: { enabled: true, messageTemplate: 'Recebemos seu pagamento de {{valor}}, {{nome}}! Muito obrigado 💛' },
  },
  whatsapp: {
    passos: [
      passoPadrao(10, 0, 'Oi {{nome}} 👋 sua cobrança de {{valor}} tá esperando. Paga aqui: {{link}}'),
      passoPadrao(120, 10, '{{nome}}, consegui {{desconto}}% de desconto pra você! {{link}}'),
      passoPadrao(60 * 12, 20, 'Fechando aqui pra você, {{nome}} — {{desconto}}% off só até hoje. {{link}}'),
    ],
    agradecimento: { enabled: true, messageTemplate: 'Pagamento de {{valor}} confirmado, {{nome}}! 🎉' },
  },
}

type Disparo = {
  data: string
  canal: Canal
  kind: string
  status: 'enviado' | 'falhou'
  erro?: string
}

const DISPAROS: Disparo[] = [
  { data: '14/07 08:41', canal: 'whatsapp', kind: 'Lembrete 1', status: 'enviado' },
  { data: '14/07 08:12', canal: 'email', kind: 'Agradecimento', status: 'enviado' },
  { data: '14/07 06:55', canal: 'whatsapp', kind: 'Lembrete 2', status: 'falhou', erro: 'Número inválido / sem WhatsApp' },
  { data: '13/07 22:30', canal: 'email', kind: 'Lembrete 1', status: 'enviado' },
  { data: '13/07 20:14', canal: 'whatsapp', kind: 'Agradecimento', status: 'enviado' },
  { data: '13/07 18:02', canal: 'email', kind: 'Lembrete 3', status: 'enviado' },
  { data: '13/07 15:47', canal: 'whatsapp', kind: 'Lembrete 1', status: 'enviado' },
  { data: '13/07 11:19', canal: 'email', kind: 'Lembrete 2', status: 'falhou', erro: 'Timeout no provedor SMTP' },
  { data: '12/07 21:03', canal: 'whatsapp', kind: 'Lembrete 3', status: 'enviado' },
  { data: '12/07 09:26', canal: 'email', kind: 'Agradecimento', status: 'enviado' },
]

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-[#ff6a00]' : 'bg-white/[0.12]'}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[calc(100%-1.375rem)]' : 'left-0.5'}`} />
    </button>
  )
}

const inputCls = 'h-10 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 text-[13px] text-white outline-none transition-colors focus:border-[#ff6a00]/50'

function formatDelay(min: number) {
  if (min < 60) return `${min} min`
  if (min < 60 * 24) return `${Math.round(min / 60)} h`
  return `${Math.round(min / (60 * 24))} d`
}

export default function LembretesPage() {
  const [canal, setCanal] = useState<Canal>('email')
  const [config, setConfig] = useState(SEED)
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)

  const atual = config[canal]

  function updatePasso(i: number, patch: Partial<Passo>) {
    setConfig((prev) => ({
      ...prev,
      [canal]: { ...prev[canal], passos: prev[canal].passos.map((p, idx) => (idx === i ? { ...p, ...patch } : p)) },
    }))
    setDirty(true)
  }

  function updateAgradecimento(patch: Partial<{ enabled: boolean; messageTemplate: string }>) {
    setConfig((prev) => ({ ...prev, [canal]: { ...prev[canal], agradecimento: { ...prev[canal].agradecimento, ...patch } } }))
    setDirty(true)
  }

  function salvar() {
    setDirty(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <PainelShell title="Lembretes">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Automação de cobrança</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Lembretes de pagamento</h2>
          <p className="mt-1.5 text-sm text-white/55">
            Uma sequência automática de mensagens pra recuperar cobranças pendentes, com desconto progressivo.
          </p>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/email-banner.png"
            alt="Pintura em tons de laranja representando comunicação e mensagens"
            className="h-[180px] w-full object-cover sm:h-[220px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Recuperação automática</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Nunca mais perca uma cobrança pendente</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Dispare lembretes com desconto crescente, no horário certo, sem levantar um dedo.
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-6">
            {/* Canal tabs */}
            <div className="flex gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1.5">
              {([
                { key: 'email' as const, label: 'Email', icon: Mail },
                { key: 'whatsapp' as const, label: 'WhatsApp', icon: MessageCircle },
              ]).map((c) => (
                <button
                  key={c.key}
                  onClick={() => setCanal(c.key)}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-medium transition-colors ${
                    canal === c.key ? 'bg-[#ff6a00] text-white' : 'text-white/55 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <c.icon className="h-4 w-4" /> {c.label}
                </button>
              ))}
            </div>

            {/* Timeline vertical de lembretes */}
            <div className="relative rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
              <h3 className="mb-6 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Sequência de disparo</h3>

              <div className="relative space-y-0">
                <div className="absolute left-[27px] top-3 bottom-3 w-px bg-gradient-to-b from-[#ff6a00]/50 via-white/10 to-white/5" />

                {atual.passos.map((p, i) => (
                  <div key={i} className="relative flex gap-5 pb-8 last:pb-0">
                    <div className="relative z-10 flex shrink-0 flex-col items-center">
                      <span
                        className={`grid h-14 w-14 place-items-center rounded-full border-2 font-mono text-[15px] font-semibold ${
                          p.enabled
                            ? 'border-[#ff8a3d] bg-gradient-to-b from-[#ff8a3d] to-[#c24f00] text-white shadow-[0_0_20px_-4px_rgba(255,106,0,0.6)]'
                            : 'border-white/[0.12] bg-white/[0.03] text-white/30'
                        }`}
                      >
                        {i + 1}
                      </span>
                      {i > 0 && (
                        <span className="mt-1 flex items-center gap-1 font-mono text-[10px] text-white/35">
                          <Clock className="h-3 w-3" /> +{formatDelay(p.delayMinutes)}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
                      <div className="mb-3.5 flex items-center justify-between gap-3">
                        <p className="text-[14px] font-semibold text-white">Lembrete {i + 1}</p>
                        <Toggle checked={p.enabled} onChange={(v) => updatePasso(i, { enabled: v })} />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
                            <Clock className="h-3 w-3" /> Enviar após (minutos)
                          </label>
                          <input
                            type="number"
                            value={p.delayMinutes}
                            onChange={(e) => updatePasso(i, { delayMinutes: Number(e.target.value) || 0 })}
                            className={`${inputCls} tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
                            <Percent className="h-3 w-3" /> Desconto (%)
                          </label>
                          <input
                            type="number"
                            value={p.discountPercent}
                            onChange={(e) => updatePasso(i, { discountPercent: Math.min(100, Number(e.target.value) || 0) })}
                            className={`${inputCls} tabular-nums`}
                          />
                        </div>
                      </div>

                      <div className="mt-3">
                        <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">Mensagem</label>
                        <textarea
                          rows={3}
                          value={p.messageTemplate}
                          onChange={(e) => updatePasso(i, { messageTemplate: e.target.value })}
                          className="w-full resize-none rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-[13px] leading-relaxed text-white outline-none focus:border-[#ff6a00]/50"
                        />
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {VARIAVEIS.map((v) => (
                            <button
                              key={v}
                              onClick={() => updatePasso(i, { messageTemplate: p.messageTemplate + ' ' + v })}
                              className="rounded-md bg-white/[0.05] px-2 py-1 font-mono text-[10.5px] text-white/45 transition-colors hover:bg-[#ff6a00]/15 hover:text-[#ff8a3d]"
                            >
                              {v}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mt-3.5 rounded-xl border border-white/[0.06] bg-black/20 p-3">
                        <div className="flex items-center justify-between gap-3">
                          <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-white/70">
                            <Gift className="h-3.5 w-3.5 text-[#ff8a3d]" /> Order bump nesse lembrete
                          </p>
                          <Toggle checked={p.bumpEnabled} onChange={(v) => updatePasso(i, { bumpEnabled: v })} />
                        </div>
                        {p.bumpEnabled && (
                          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                            <input
                              value={p.bumpTitle}
                              onChange={(e) => updatePasso(i, { bumpTitle: e.target.value })}
                              placeholder="Título do bump"
                              className={`${inputCls} h-9 text-[12.5px]`}
                            />
                            <input
                              value={p.bumpAmountCents ? (p.bumpAmountCents / 100).toString() : ''}
                              onChange={(e) => updatePasso(i, { bumpAmountCents: Math.round(Number(e.target.value.replace(',', '.')) * 100) || 0 })}
                              placeholder="Valor (R$)"
                              className={`${inputCls} h-9 text-[12.5px] tabular-nums`}
                            />
                            <textarea
                              rows={2}
                              value={p.bumpDescription}
                              onChange={(e) => updatePasso(i, { bumpDescription: e.target.value })}
                              placeholder="Descrição curta do bump"
                              className="sm:col-span-2 w-full resize-none rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[12.5px] text-white outline-none focus:border-[#ff6a00]/50"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {/* Agradecimento como etapa final da timeline */}
                <div className="relative flex gap-5">
                  <div className="relative z-10 flex shrink-0 flex-col items-center">
                    <span
                      className={`grid h-14 w-14 place-items-center rounded-full border-2 ${
                        atual.agradecimento.enabled
                          ? 'border-emerald-400/60 bg-gradient-to-b from-emerald-500/80 to-emerald-700/60 text-white shadow-[0_0_20px_-4px_rgba(16,185,129,0.6)]'
                          : 'border-white/[0.12] bg-white/[0.03] text-white/30'
                      }`}
                    >
                      <Sparkles className="h-5 w-5" />
                    </span>
                    <span className="mt-1 flex items-center gap-1 font-mono text-[10px] text-white/35">
                      <Check className="h-3 w-3" /> ao pagar
                    </span>
                  </div>
                  <div className="flex-1 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <p className="text-[14px] font-semibold text-white">Mensagem de agradecimento</p>
                      <Toggle checked={atual.agradecimento.enabled} onChange={(v) => updateAgradecimento({ enabled: v })} />
                    </div>
                    <textarea
                      rows={2}
                      value={atual.agradecimento.messageTemplate}
                      onChange={(e) => updateAgradecimento({ messageTemplate: e.target.value })}
                      className="w-full resize-none rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-[13px] leading-relaxed text-white outline-none focus:border-[#ff6a00]/50"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar sticky */}
          <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Salvar</p>
              <p className="mb-3 text-[13px] text-white/50">
                {saved ? <span className="text-emerald-400">Configuração salva.</span> : dirty ? 'Alterações não salvas.' : 'Tudo salvo.'}
              </p>
              <button
                onClick={salvar}
                disabled={!dirty}
                className="btn-brand flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold text-white disabled:opacity-40"
              >
                Salvar alterações
              </button>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Últimos disparos</p>
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {DISPAROS.map((d, i) => {
                  const Icon = d.canal === 'email' ? Mail : MessageCircle
                  return (
                    <div key={i} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[12px] font-medium text-white/80">
                          <Icon className="h-3.5 w-3.5 text-white/40" /> {d.kind}
                        </div>
                        <span
                          className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                            d.status === 'enviado' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
                          }`}
                        >
                          {d.status === 'enviado' ? <Check className="h-2.5 w-2.5" /> : <AlertTriangle className="h-2.5 w-2.5" />}
                          {d.status === 'enviado' ? 'Enviado' : 'Falhou'}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10.5px] text-white/35">{d.data}</p>
                      {d.erro && <p className="mt-1 truncate text-[11px] text-red-400/70">{d.erro}</p>}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </PainelShell>
  )
}

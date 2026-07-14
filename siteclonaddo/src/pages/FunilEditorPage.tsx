import { useState, useSyncExternalStore } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Bot, MessageSquareText, ListChecks, ArrowUpCircle, ArrowDownCircle, PackagePlus, Trophy,
  Wallet, RefreshCw, MousePointerClick, LineChart, Workflow, Plus, Trash2, Image as ImageIcon,
  Check, ChevronDown,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL, painelMock } from '../lib/painel-mock'
import { getFunil, subscribe, atualizarStatus, atualizarPlansCount, type FunilStatus } from '../lib/fluxos-store'

type TabKey =
  | 'bots' | 'welcome' | 'plans' | 'orderBump' | 'upsell' | 'downsell'
  | 'packs' | 'payment' | 'subscription' | 'ranking' | 'buttons' | 'conversions'

const TABS: { key: TabKey; label: string; icon: typeof Bot }[] = [
  { key: 'bots', label: 'Bots', icon: Bot },
  { key: 'welcome', label: 'Boas-vindas', icon: MessageSquareText },
  { key: 'plans', label: 'Planos', icon: ListChecks },
  { key: 'orderBump', label: 'Order Bump', icon: PackagePlus },
  { key: 'upsell', label: 'Upsell', icon: ArrowUpCircle },
  { key: 'downsell', label: 'Downsell', icon: ArrowDownCircle },
  { key: 'packs', label: 'Packs', icon: PackagePlus },
  { key: 'payment', label: 'Pagamento', icon: Wallet },
  { key: 'subscription', label: 'Assinatura', icon: RefreshCw },
  { key: 'ranking', label: 'Top Assinantes', icon: Trophy },
  { key: 'buttons', label: 'Botões', icon: MousePointerClick },
  { key: 'conversions', label: 'Conversões', icon: LineChart },
]

const STATUS_LABEL: Record<FunilStatus, string> = { draft: 'Rascunho', active: 'Ativo', paused: 'Pausado', archived: 'Arquivado' }

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-[#ff6a00]' : 'bg-white/[0.12]'}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[calc(100%-1.375rem)]' : 'left-0.5'}`}
      />
    </button>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">{label}</label>
      {children}
    </div>
  )
}

const inputCls =
  'h-10 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 text-[13px] text-white outline-none transition-colors focus:border-[#ff6a00]/50'

function ToggleCard({
  title,
  enabled,
  onToggle,
  children,
}: {
  title: string
  enabled: boolean
  onToggle: (v: boolean) => void
  children?: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-white/85">{title}</p>
        <Toggle checked={enabled} onChange={onToggle} />
      </div>
      {enabled && children && <div className="mt-4 space-y-3">{children}</div>}
    </div>
  )
}

function MediaSlot({ label }: { label: string }) {
  return (
    <div>
      <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">{label}</label>
      <button className="flex h-24 w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/[0.14] bg-white/[0.02] text-white/35 transition-colors hover:border-white/25 hover:text-white/60">
        <ImageIcon className="h-5 w-5" />
        <span className="text-[12px]">Enviar imagem ou vídeo</span>
      </button>
    </div>
  )
}

/* ---------------------------------- Tabs ---------------------------------- */

function BotsTab({ onDirty }: { onDirty: () => void }) {
  const [bots, setBots] = useState([
    { id: 'b1', nome: '@laranjapay_vip_bot', vinculado: true },
    { id: 'b2', nome: '@sinaispro_bot', vinculado: false },
  ])
  const [chatId, setChatId] = useState('')
  const [suporte, setSuporte] = useState('@suporte')

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-3 text-sm font-semibold text-white">Bots vinculados</p>
        <div className="space-y-2">
          {bots.map((b) => (
            <div key={b.id} className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <Bot className="h-4 w-4 text-white/40" />
                <span className="text-[13.5px] text-white/85">{b.nome}</span>
              </div>
              <button
                onClick={() => {
                  setBots((prev) => prev.map((x) => (x.id === b.id ? { ...x, vinculado: !x.vinculado } : x)))
                  onDirty()
                }}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  b.vinculado ? 'bg-emerald-500/15 text-emerald-400' : 'border border-white/[0.1] text-white/50 hover:text-white'
                }`}
              >
                {b.vinculado ? 'Vinculado' : 'Vincular'}
              </button>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-white/35">Até 5 bots por funil.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Chat ID de cache de mídia">
          <input value={chatId} onChange={(e) => { setChatId(e.target.value); onDirty() }} placeholder="-100123456789" className={inputCls} />
        </Field>
        <Field label="Username de suporte">
          <input value={suporte} onChange={(e) => { setSuporte(e.target.value); onDirty() }} className={inputCls} />
        </Field>
      </div>
    </div>
  )
}

function WelcomeTab({ onDirty }: { onDirty: () => void }) {
  const [mensagem, setMensagem] = useState('Bem-vindo(a)! 🎉 Você está a um passo de entrar pro grupo VIP.')
  const [secundaria, setSecundaria] = useState(false)
  const [msgSecundaria, setMsgSecundaria] = useState('')
  const [cta, setCta] = useState(true)
  const [botoes, setBotoes] = useState([{ texto: 'Falar com humano', url: '' }])
  const [miniApp, setMiniApp] = useState(false)

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <MediaSlot label="Banner de boas-vindas" />
        <Field label="Mensagem principal">
          <textarea
            value={mensagem}
            onChange={(e) => { setMensagem(e.target.value); onDirty() }}
            rows={3}
            className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none focus:border-[#ff6a00]/50"
          />
        </Field>

        <ToggleCard title="Mensagem secundária" enabled={secundaria} onToggle={(v) => { setSecundaria(v); onDirty() }}>
          <textarea
            value={msgSecundaria}
            onChange={(e) => { setMsgSecundaria(e.target.value); onDirty() }}
            rows={2}
            placeholder="Texto extra enviado logo em seguida"
            className="w-full resize-none rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[13px] text-white outline-none focus:border-[#ff6a00]/40"
          />
        </ToggleCard>

        <ToggleCard title="Botão de call-to-action (“ver planos”)" enabled={cta} onToggle={(v) => { setCta(v); onDirty() }} />

        <div>
          <p className="mb-2 text-sm font-medium text-white/85">Botões personalizados</p>
          <div className="space-y-2">
            {botoes.map((b, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={b.texto}
                  onChange={(e) => {
                    setBotoes((prev) => prev.map((x, idx) => (idx === i ? { ...x, texto: e.target.value } : x)))
                    onDirty()
                  }}
                  placeholder="Texto do botão"
                  className={inputCls}
                />
                <input
                  value={b.url}
                  onChange={(e) => {
                    setBotoes((prev) => prev.map((x, idx) => (idx === i ? { ...x, url: e.target.value } : x)))
                    onDirty()
                  }}
                  placeholder="https://…"
                  className={inputCls}
                />
                <button
                  onClick={() => { setBotoes((prev) => prev.filter((_, idx) => idx !== i)); onDirty() }}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white/35 hover:bg-red-500/15 hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          {botoes.length < 3 && (
            <button
              onClick={() => setBotoes((prev) => [...prev, { texto: '', url: '' }])}
              className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-[#ff8a3d] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" /> Adicionar botão
            </button>
          )}
        </div>

        <ToggleCard title="Prévia de comunidade (Mini App)" enabled={miniApp} onToggle={(v) => { setMiniApp(v); onDirty() }} />
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#0d0906] p-4">
        <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">Prévia do Telegram</p>
        <div className="rounded-2xl bg-white/[0.03] p-3">
          <div className="h-28 w-full rounded-xl bg-white/[0.05]" />
          <p className="mt-2.5 text-[13px] leading-relaxed text-white/80">{mensagem}</p>
          {secundaria && msgSecundaria && <p className="mt-1.5 text-[13px] text-white/60">{msgSecundaria}</p>}
          {cta && <div className="mt-3 rounded-lg bg-[#ff6a00] py-2 text-center text-[13px] font-medium text-white">Ver planos</div>}
          {botoes.filter((b) => b.texto).map((b, i) => (
            <div key={i} className="mt-2 rounded-lg border border-white/[0.1] py-2 text-center text-[13px] text-white/70">
              {b.texto}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const DURACOES = ['Único', 'Diário', 'Semanal', 'Mensal', 'Trimestral', 'Semestral', 'Anual', 'Vitalício']

function PlansTab({ onDirty, onCountChange }: { onDirty: () => void; onCountChange: (n: number) => void }) {
  const [plans, setPlans] = useState([
    { id: 1, nome: 'Mensal', preco: 4990, duracao: 'Mensal' },
    { id: 2, nome: 'Trimestral', preco: 12990, duracao: 'Trimestral' },
    { id: 3, nome: 'Vitalício', preco: 29700, duracao: 'Vitalício' },
  ])

  function addPlan() {
    if (plans.length >= 10) return
    const next = [...plans, { id: Date.now(), nome: 'Novo plano', preco: 0, duracao: 'Mensal' }]
    setPlans(next)
    onCountChange(next.length)
    onDirty()
  }
  function removePlan(id: number) {
    const next = plans.filter((p) => p.id !== id)
    setPlans(next)
    onCountChange(next.length)
    onDirty()
  }

  return (
    <div className="space-y-3">
      {plans.map((p) => (
        <div key={p.id} className="grid items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:grid-cols-[1fr_140px_160px_auto]">
          <input
            value={p.nome}
            onChange={(e) => { setPlans((prev) => prev.map((x) => (x.id === p.id ? { ...x, nome: e.target.value } : x))); onDirty() }}
            className={inputCls}
          />
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-white/40">R$</span>
            <input
              value={(p.preco / 100).toFixed(2).replace('.', ',')}
              onChange={(e) => {
                const cents = Math.round(parseFloat(e.target.value.replace(',', '.') || '0') * 100)
                setPlans((prev) => prev.map((x) => (x.id === p.id ? { ...x, preco: cents } : x)))
                onDirty()
              }}
              inputMode="decimal"
              className={`${inputCls} pl-8 tabular-nums`}
            />
          </div>
          <select
            value={p.duracao}
            onChange={(e) => { setPlans((prev) => prev.map((x) => (x.id === p.id ? { ...x, duracao: e.target.value } : x))); onDirty() }}
            className={`${inputCls} appearance-none`}
          >
            {DURACOES.map((d) => (
              <option key={d} value={d} className="bg-[#0a0705]">{d}</option>
            ))}
          </select>
          <button onClick={() => removePlan(p.id)} className="grid h-10 w-10 place-items-center rounded-lg text-white/35 hover:bg-red-500/15 hover:text-red-400">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      {plans.length < 10 && (
        <button onClick={addPlan} className="flex items-center gap-1.5 text-[13px] font-medium text-[#ff8a3d] hover:underline">
          <Plus className="h-3.5 w-3.5" /> Adicionar plano
        </button>
      )}
      <p className="text-xs text-white/35">Máximo 10 planos por funil.</p>
    </div>
  )
}

function OfferCard({ title, onDirty }: { title: string; onDirty: () => void }) {
  const [enabled, setEnabled] = useState(true)
  const [nome, setNome] = useState(title)
  const [preco, setPreco] = useState('19,90')
  return (
    <ToggleCard title={title} enabled={enabled} onToggle={(v) => { setEnabled(v); onDirty() }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome da oferta">
          <input value={nome} onChange={(e) => { setNome(e.target.value); onDirty() }} className={inputCls} />
        </Field>
        <Field label="Preço (R$)">
          <input value={preco} onChange={(e) => { setPreco(e.target.value); onDirty() }} inputMode="decimal" className={`${inputCls} tabular-nums`} />
        </Field>
      </div>
      <Field label="Mensagem de oferta">
        <textarea rows={2} onChange={onDirty} className="w-full resize-none rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[13px] text-white outline-none focus:border-[#ff6a00]/40" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Texto do botão (aceitar)">
          <input defaultValue="Sim, quero!" onChange={onDirty} className={inputCls} />
        </Field>
        <Field label="Texto do botão (recusar)">
          <input defaultValue="Agora não" onChange={onDirty} className={inputCls} />
        </Field>
      </div>
      <MediaSlot label="Mídia da oferta" />
    </ToggleCard>
  )
}

function OrderBumpTab({ onDirty }: { onDirty: () => void }) {
  const [reuseUpsell, setReuseUpsell] = useState(false)
  const [reuseDownsell, setReuseDownsell] = useState(false)
  const [reusePacks, setReusePacks] = useState(false)
  return (
    <div className="space-y-4">
      <OfferCard title="Oferta inicial (order bump)" onDirty={onDirty} />
      <div className="grid gap-3 sm:grid-cols-3">
        <ToggleCard title="Reusar no Upsell" enabled={reuseUpsell} onToggle={(v) => { setReuseUpsell(v); onDirty() }} />
        <ToggleCard title="Reusar no Downsell" enabled={reuseDownsell} onToggle={(v) => { setReuseDownsell(v); onDirty() }} />
        <ToggleCard title="Reusar nos Packs" enabled={reusePacks} onToggle={(v) => { setReusePacks(v); onDirty() }} />
      </div>
    </div>
  )
}

type Sequencia = { id: number; delay: string; desconto: string; mensagem: string }

function SequenceEditor({ onDirty, max = 20 }: { onDirty: () => void; max?: number }) {
  const [items, setItems] = useState<Sequencia[]>([{ id: 1, delay: '10', desconto: '20', mensagem: 'Última chance com desconto especial!' }])
  return (
    <div className="space-y-3">
      {items.map((s) => (
        <div key={s.id} className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Atraso (min)">
              <input
                value={s.delay}
                onChange={(e) => { setItems((prev) => prev.map((x) => (x.id === s.id ? { ...x, delay: e.target.value } : x))); onDirty() }}
                inputMode="numeric"
                className={`${inputCls} tabular-nums`}
              />
            </Field>
            <Field label="Desconto (%)">
              <input
                value={s.desconto}
                onChange={(e) => { setItems((prev) => prev.map((x) => (x.id === s.id ? { ...x, desconto: e.target.value } : x))); onDirty() }}
                inputMode="numeric"
                className={`${inputCls} tabular-nums`}
              />
            </Field>
            <div className="flex items-end">
              <button
                onClick={() => setItems((prev) => prev.filter((x) => x.id !== s.id))}
                className="flex h-10 items-center gap-1.5 text-[13px] font-medium text-red-400 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remover
              </button>
            </div>
          </div>
          <Field label="Mensagem">
            <textarea
              value={s.mensagem}
              onChange={(e) => { setItems((prev) => prev.map((x) => (x.id === s.id ? { ...x, mensagem: e.target.value } : x))); onDirty() }}
              rows={2}
              className="w-full resize-none rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[13px] text-white outline-none focus:border-[#ff6a00]/40"
            />
          </Field>
        </div>
      ))}
      {items.length < max && (
        <button
          onClick={() => { setItems((prev) => [...prev, { id: Date.now(), delay: '10', desconto: '10', mensagem: '' }]); onDirty() }}
          className="flex items-center gap-1.5 text-[13px] font-medium text-[#ff8a3d] hover:underline"
        >
          <Plus className="h-3.5 w-3.5" /> Adicionar oferta na sequência
        </button>
      )}
    </div>
  )
}

function UpsellTab({ onDirty }: { onDirty: () => void }) {
  const [enabled, setEnabled] = useState(true)
  return (
    <div className="space-y-5">
      <ToggleCard title="Upsell ativo" enabled={enabled} onToggle={(v) => { setEnabled(v); onDirty() }} />
      {enabled && (
        <>
          <SequenceEditor onDirty={onDirty} />
          <div>
            <p className="mb-3 text-sm font-semibold text-white">Planos exclusivos de upsell</p>
            <p className="mb-3 text-[13px] text-white/40">Não aparecem na lista normal de planos — só nessa oferta.</p>
            <PlansTab onDirty={onDirty} onCountChange={() => {}} />
          </div>
        </>
      )}
    </div>
  )
}

function DownsellTab({ onDirty }: { onDirty: () => void }) {
  const [sub, setSub] = useState<'geral' | 'pix'>('geral')
  return (
    <div className="space-y-5">
      <div className="inline-flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
        {(['geral', 'pix'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setSub(s)}
            className={`rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${
              sub === s ? 'bg-[#ff6a00] text-white' : 'text-white/55 hover:text-white'
            }`}
          >
            {s === 'geral' ? 'Geral' : 'PIX Gerado'}
          </button>
        ))}
      </div>
      <SequenceEditor key={sub} onDirty={onDirty} />
    </div>
  )
}

function PacksTab({ onDirty }: { onDirty: () => void }) {
  const [enabled, setEnabled] = useState(true)
  const [packs, setPacks] = useState([1, 2])
  return (
    <div className="space-y-4">
      <ToggleCard title="Packs ativos" enabled={enabled} onToggle={(v) => { setEnabled(v); onDirty() }} />
      {enabled && (
        <>
          {packs.map((id) => (
            <OfferCard key={id} title={`Pack #${id}`} onDirty={onDirty} />
          ))}
          {packs.length < 20 && (
            <button
              onClick={() => setPacks((prev) => [...prev, (prev[prev.length - 1] ?? 0) + 1])}
              className="flex items-center gap-1.5 text-[13px] font-medium text-[#ff8a3d] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" /> Adicionar pack
            </button>
          )}
        </>
      )}
    </div>
  )
}

function PaymentTab({ onDirty }: { onDirty: () => void }) {
  const [sub, setSub] = useState<'pix' | 'aprovado'>('pix')
  const [layout, setLayout] = useState('Padrão')
  const [mostrarQr, setMostrarQr] = useState(true)
  const [codigoMesma, setCodigoMesma] = useState(true)
  const [botaoStatus, setBotaoStatus] = useState(true)
  const [botaoCopiar, setBotaoCopiar] = useState(true)
  const [botaoAcesso, setBotaoAcesso] = useState(true)

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <div className="inline-flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
          {(['pix', 'aprovado'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSub(s)}
              className={`rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${
                sub === s ? 'bg-[#ff6a00] text-white' : 'text-white/55 hover:text-white'
              }`}
            >
              {s === 'pix' ? 'PIX gerado' : 'Pagamento aprovado'}
            </button>
          ))}
        </div>

        {sub === 'pix' ? (
          <div className="space-y-4">
            <Field label="Layout">
              <select value={layout} onChange={(e) => { setLayout(e.target.value); onDirty() }} className={`${inputCls} appearance-none`}>
                {['Padrão', 'Compacto', 'Confirmação do plano', 'Apenas código PIX'].map((l) => (
                  <option key={l} value={l} className="bg-[#0a0705]">{l}</option>
                ))}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <ToggleCard title="Mostrar QR code" enabled={mostrarQr} onToggle={(v) => { setMostrarQr(v); onDirty() }} />
              <ToggleCard title="Código na mesma mensagem" enabled={codigoMesma} onToggle={(v) => { setCodigoMesma(v); onDirty() }} />
              <ToggleCard title="Botão “verificar status”" enabled={botaoStatus} onToggle={(v) => { setBotaoStatus(v); onDirty() }} />
              <ToggleCard title="Botão “copiar código”" enabled={botaoCopiar} onToggle={(v) => { setBotaoCopiar(v); onDirty() }} />
            </div>
            <Field label="Texto antes do QR">
              <textarea rows={2} onChange={onDirty} defaultValue="Escaneie o QR code ou copie o código abaixo pra pagar." className="w-full resize-none rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[13px] text-white outline-none focus:border-[#ff6a00]/40" />
            </Field>
          </div>
        ) : (
          <div className="space-y-4">
            <Field label="Mensagem de pagamento aprovado">
              <textarea rows={3} onChange={onDirty} defaultValue="Pagamento confirmado! 🎉 Aqui está seu acesso." className="w-full resize-none rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[13px] text-white outline-none focus:border-[#ff6a00]/40" />
            </Field>
            <MediaSlot label="Mídia" />
            <ToggleCard title="Botão de acesso" enabled={botaoAcesso} onToggle={(v) => { setBotaoAcesso(v); onDirty() }}>
              <input defaultValue="Entrar no grupo" onChange={onDirty} className={inputCls} />
            </ToggleCard>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#0d0906] p-4">
        <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">Prévia do Telegram</p>
        <div className="rounded-2xl bg-white/[0.03] p-3 text-center">
          {sub === 'pix' ? (
            <>
              <p className="text-[13px] text-white/70">Escaneie o QR code ou copie o código abaixo pra pagar.</p>
              {mostrarQr && <div className="mx-auto mt-3 h-28 w-28 rounded-xl bg-white/90" />}
              {botaoCopiar && <div className="mt-3 rounded-lg border border-white/[0.1] py-2 text-[13px] text-white/70">Copiar código</div>}
              {botaoStatus && <div className="mt-2 rounded-lg bg-[#ff6a00] py-2 text-[13px] font-medium text-white">Verificar status</div>}
            </>
          ) : (
            <>
              <p className="text-[13px] text-white/70">Pagamento confirmado! 🎉 Aqui está seu acesso.</p>
              <div className="mt-3 rounded-lg bg-[#ff6a00] py-2 text-[13px] font-medium text-white">Entrar no grupo</div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

const DIAS = [14, 7, 5, 3, 2, 1, 0]

function SubscriptionTab({ onDirty }: { onDirty: () => void }) {
  const [renewalDelivery, setRenewalDelivery] = useState(false)
  const [reminders, setReminders] = useState(true)
  const [diasAtivos, setDiasAtivos] = useState<number[]>([7, 3, 1])
  const [expDay, setExpDay] = useState(true)
  const [horarios, setHorarios] = useState(['09:00'])
  const [msgExpiracao, setMsgExpiracao] = useState(true)
  const [descontoRenovacao, setDescontoRenovacao] = useState(true)
  const [desconto, setDesconto] = useState('15')

  function toggleDia(d: number) {
    setDiasAtivos((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))
    onDirty()
  }

  return (
    <div className="space-y-4">
      <ToggleCard title="Entrega diferente na renovação" enabled={renewalDelivery} onToggle={(v) => { setRenewalDelivery(v); onDirty() }} />

      <ToggleCard title="Lembretes antes de expirar" enabled={reminders} onToggle={(v) => { setReminders(v); onDirty() }}>
        <div className="flex flex-wrap gap-2">
          {DIAS.map((d) => (
            <button
              key={d}
              onClick={() => toggleDia(d)}
              className={`rounded-lg px-3 py-1.5 font-mono text-[12px] tabular-nums transition-colors ${
                diasAtivos.includes(d) ? 'bg-[#ff6a00] text-white' : 'border border-white/[0.1] text-white/50'
              }`}
            >
              {d === 0 ? 'dia D' : `${d}d antes`}
            </button>
          ))}
        </div>
        <textarea rows={2} onChange={onDirty} defaultValue="Sua assinatura expira em breve — renove pra não perder o acesso." className="w-full resize-none rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[13px] text-white outline-none focus:border-[#ff6a00]/40" />
      </ToggleCard>

      <ToggleCard title="Horários de aviso no dia da expiração" enabled={expDay} onToggle={(v) => { setExpDay(v); onDirty() }}>
        <div className="flex flex-wrap gap-2">
          {horarios.map((h, i) => (
            <span key={i} className="flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 py-1.5 font-mono text-[12px] tabular-nums text-white/70">
              {h}
              <button onClick={() => { setHorarios((prev) => prev.filter((_, idx) => idx !== i)); onDirty() }} className="text-white/30 hover:text-red-400">
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
          <button
            onClick={() => { setHorarios((prev) => [...prev, '18:00']); onDirty() }}
            className="flex items-center gap-1 rounded-lg border border-dashed border-white/[0.15] px-3 py-1.5 text-[12px] text-white/40 hover:text-white/70"
          >
            <Plus className="h-3 w-3" /> Horário
          </button>
        </div>
      </ToggleCard>

      <ToggleCard title="Mensagem de expiração" enabled={msgExpiracao} onToggle={(v) => { setMsgExpiracao(v); onDirty() }}>
        <textarea rows={2} onChange={onDirty} defaultValue="Sua assinatura expirou. Renove agora com desconto especial!" className="w-full resize-none rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[13px] text-white outline-none focus:border-[#ff6a00]/40" />
      </ToggleCard>

      <ToggleCard title="Desconto de renovação" enabled={descontoRenovacao} onToggle={(v) => { setDescontoRenovacao(v); onDirty() }}>
        <div className="flex items-center gap-2">
          <input
            value={desconto}
            onChange={(e) => { setDesconto(e.target.value.replace(/\D/g, '').slice(0, 3)); onDirty() }}
            inputMode="numeric"
            className={`${inputCls} w-24 tabular-nums`}
          />
          <span className="text-sm text-white/50">% de desconto</span>
        </div>
      </ToggleCard>

      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
        <p className="mb-3 text-sm font-medium text-white/85">Ao expirar</p>
        <div className="space-y-2 text-[13px] text-white/60">
          {['Remover do grupo/canal', 'Remover selo VIP', 'Marcar como não-VIP'].map((l) => (
            <label key={l} className="flex items-center gap-2.5">
              <input type="checkbox" defaultChecked onChange={onDirty} className="h-3.5 w-3.5 accent-[#ff6a00]" />
              {l}
            </label>
          ))}
        </div>
      </div>
    </div>
  )
}

function RankingTab({ onDirty }: { onDirty: () => void }) {
  const [enabled, setEnabled] = useState(true)
  return (
    <ToggleCard title="Ranking de assinantes ativo" enabled={enabled} onToggle={(v) => { setEnabled(v); onDirty() }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Critério">
          <select className={`${inputCls} appearance-none`} onChange={onDirty}>
            {['Valor gasto', 'Nº de compras', 'Tempo de assinatura'].map((o) => (
              <option key={o} className="bg-[#0a0705]">{o}</option>
            ))}
          </select>
        </Field>
        <Field label="Período">
          <select className={`${inputCls} appearance-none`} onChange={onDirty}>
            {['Diário', 'Semanal', 'Mensal', 'Todo o período'].map((o) => (
              <option key={o} className="bg-[#0a0705]">{o}</option>
            ))}
          </select>
        </Field>
        <Field label="Limite">
          <select className={`${inputCls} appearance-none`} onChange={onDirty}>
            {['3', '5', '10'].map((o) => (
              <option key={o} className="bg-[#0a0705]">{o}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Mensagem (use {ranking} pra inserir a lista)">
        <textarea rows={3} onChange={onDirty} defaultValue={'🏆 Top assinantes da semana:\n\n{ranking}'} className="w-full resize-none rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[13px] text-white outline-none focus:border-[#ff6a00]/40" />
      </Field>
    </ToggleCard>
  )
}

const ACOES = ['Mostrar planos/packs', 'Mostrar ranking', 'Falar com suporte', 'URL externa', 'Renovar assinatura', 'Verificar status do pagamento']

function ButtonsTab({ onDirty }: { onDirty: () => void }) {
  const [botoes, setBotoes] = useState([
    { id: 1, enabled: true, texto: 'Ver planos', acao: 'Mostrar planos/packs', url: '' },
    { id: 2, enabled: true, texto: 'Suporte', acao: 'Falar com suporte', url: '' },
  ])
  return (
    <div className="space-y-3">
      {botoes.map((b) => (
        <div key={b.id} className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Toggle
                checked={b.enabled}
                onChange={(v) => { setBotoes((prev) => prev.map((x) => (x.id === b.id ? { ...x, enabled: v } : x))); onDirty() }}
              />
              <input
                value={b.texto}
                onChange={(e) => { setBotoes((prev) => prev.map((x) => (x.id === b.id ? { ...x, texto: e.target.value } : x))); onDirty() }}
                className={`${inputCls} w-40`}
              />
            </div>
            <button
              onClick={() => { setBotoes((prev) => prev.filter((x) => x.id !== b.id)); onDirty() }}
              className="grid h-9 w-9 place-items-center rounded-lg text-white/35 hover:bg-red-500/15 hover:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <select
              value={b.acao}
              onChange={(e) => { setBotoes((prev) => prev.map((x) => (x.id === b.id ? { ...x, acao: e.target.value } : x))); onDirty() }}
              className={`${inputCls} appearance-none`}
            >
              {ACOES.map((a) => (
                <option key={a} value={a} className="bg-[#0a0705]">{a}</option>
              ))}
            </select>
            {b.acao === 'URL externa' && (
              <input
                value={b.url}
                onChange={(e) => { setBotoes((prev) => prev.map((x) => (x.id === b.id ? { ...x, url: e.target.value } : x))); onDirty() }}
                placeholder="https://…"
                className={inputCls}
              />
            )}
          </div>
        </div>
      ))}
      <button
        onClick={() => { setBotoes((prev) => [...prev, { id: Date.now(), enabled: true, texto: 'Novo botão', acao: ACOES[0], url: '' }]); onDirty() }}
        className="flex items-center gap-1.5 text-[13px] font-medium text-[#ff8a3d] hover:underline"
      >
        <Plus className="h-3.5 w-3.5" /> Adicionar botão
      </button>
    </div>
  )
}

const PERIODOS = ['Hoje', 'Ontem', '7 dias', '30 dias', 'Mês', 'Personalizado']

function ConversionsTab() {
  const [periodo, setPeriodo] = useState('7 dias')
  const metrics = [
    { label: 'Leads', valor: '842' },
    { label: 'PIX gerados', valor: '310' },
    { label: 'PIX pagos', valor: '186' },
    { label: 'Taxa de conversão', valor: '22.1%' },
    { label: 'Receita total', valor: formatBRL(9240) },
    { label: 'Ticket médio', valor: formatBRL(49.7) },
    { label: 'Assinaturas ativas', valor: '164' },
    { label: 'Assinaturas expiradas', valor: '38' },
  ]
  const origem = [
    { label: 'Order Bump', valor: 1840, cor: '#ff6a00' },
    { label: 'Upsell', valor: 2640, cor: '#ffb566' },
    { label: 'Downsell', valor: 980, cor: '#34d399' },
    { label: 'Pack', valor: 1120, cor: '#7dd3fc' },
  ]
  const max = Math.max(...origem.map((o) => o.valor))

  return (
    <div className="space-y-5">
      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
        {PERIODOS.map((p) => (
          <button
            key={p}
            onClick={() => setPeriodo(p)}
            className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
              periodo === p ? 'bg-[#ff6a00] text-white' : 'text-white/55 hover:text-white'
            }`}
          >
            {p}
          </button>
        ))}
      </div>
      {periodo === 'Personalizado' && (
        <div className="grid grid-cols-2 gap-3 sm:w-80">
          <input type="date" className={inputCls} />
          <input type="date" className={inputCls} />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map((m) => (
          <div key={m.label} className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">{m.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-white">{m.valor}</p>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
        <p className="mb-4 text-sm font-semibold text-white">Receita por origem</p>
        <div className="space-y-3">
          {origem.map((o) => (
            <div key={o.label}>
              <div className="mb-1 flex items-center justify-between text-[13px]">
                <span className="text-white/70">{o.label}</span>
                <span className="tabular-nums text-white/50">{formatBRL(o.valor)}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.05]">
                <div className="h-full rounded-full" style={{ width: `${(o.valor / max) * 100}%`, backgroundColor: o.cor }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------- Page ---------------------------------- */

export default function FunilEditorPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const funil = useSyncExternalStore(subscribe, () => getFunil(id ?? ''))
  const [tab, setTab] = useState<TabKey>('bots')
  const [dirty, setDirty] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [saved, setSaved] = useState(false)

  if (!funil) {
    return (
      <PainelShell title="Meus Fluxos">
        <div className="mx-auto max-w-6xl">
          <p className="text-sm text-white/50">Funil não encontrado.</p>
          <button onClick={() => navigate('/painel/meus-fluxos')} className="mt-3 text-sm font-medium text-[#ff8a3d] hover:underline">
            Voltar pra Meus Fluxos
          </button>
        </div>
      </PainelShell>
    )
  }

  function salvar() {
    setDirty(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <PainelShell title="Meus Fluxos">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
              <Workflow className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-white">{funil.name}</h2>
              <p className="text-[13px] text-white/45">{painelMock.user.primeiroNome} · {TABS.length} etapas configuráveis</p>
            </div>
          </div>

          <div className="relative">
            <button
              onClick={() => setStatusOpen((v) => !v)}
              className="flex h-10 items-center gap-2 rounded-xl border border-white/[0.1] px-4 text-[13px] font-medium text-white/80 transition-colors hover:border-white/25"
            >
              {STATUS_LABEL[funil.status]} <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {statusOpen && (
              <div className="absolute right-0 z-20 mt-1.5 w-44 overflow-hidden rounded-xl border border-white/[0.1] bg-[#0a0705] shadow-xl">
                {(Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[]).map((s) => (
                  <button
                    key={s}
                    onClick={() => { atualizarStatus(funil.id, s); setStatusOpen(false) }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13px] text-white/75 hover:bg-white/[0.06]"
                  >
                    {STATUS_LABEL[s]}
                    {funil.status === s && <Check className="h-3.5 w-3.5 text-[#ff8a3d]" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Save bar */}
        <div className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3">
          <p className="text-[13px] text-white/50">
            {saved ? <span className="text-emerald-400">Configuração salva.</span> : dirty ? 'Alterações não salvas.' : 'Tudo salvo.'}
          </p>
          <button
            onClick={salvar}
            disabled={!dirty}
            className="btn-brand flex h-9 items-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold text-white disabled:opacity-40"
          >
            Salvar configuração
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1.5">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors ${
                tab === t.key ? 'bg-[#ff6a00] text-white' : 'text-white/55 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <t.icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          ))}
        </div>

        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          {tab === 'bots' && <BotsTab onDirty={() => setDirty(true)} />}
          {tab === 'welcome' && <WelcomeTab onDirty={() => setDirty(true)} />}
          {tab === 'plans' && (
            <PlansTab onDirty={() => setDirty(true)} onCountChange={(n) => atualizarPlansCount(funil.id, n)} />
          )}
          {tab === 'orderBump' && <OrderBumpTab onDirty={() => setDirty(true)} />}
          {tab === 'upsell' && <UpsellTab onDirty={() => setDirty(true)} />}
          {tab === 'downsell' && <DownsellTab onDirty={() => setDirty(true)} />}
          {tab === 'packs' && <PacksTab onDirty={() => setDirty(true)} />}
          {tab === 'payment' && <PaymentTab onDirty={() => setDirty(true)} />}
          {tab === 'subscription' && <SubscriptionTab onDirty={() => setDirty(true)} />}
          {tab === 'ranking' && <RankingTab onDirty={() => setDirty(true)} />}
          {tab === 'buttons' && <ButtonsTab onDirty={() => setDirty(true)} />}
          {tab === 'conversions' && <ConversionsTab />}
        </div>
      </div>
    </PainelShell>
  )
}

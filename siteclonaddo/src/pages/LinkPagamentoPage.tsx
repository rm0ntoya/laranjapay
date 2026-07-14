import { useState } from 'react'
import {
  Zap, Building2, Layers, Sparkles, Plus, Copy, Check, Link2, Eye,
  ChevronDown, Calendar, Hash, Truck, Tag, Palette,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import { formatBRL } from '../lib/painel-mock'

type Template = 'simples' | 'formal' | 'completo' | 'creator'
type PriceMode = 'fixed' | 'open' | 'offer'
type FieldMode = 'off' | 'optional' | 'required'
type Pack = { label: string; priceCents: number; description: string; featured: boolean; delivery: string }

const TEMPLATES: { id: Template; title: string; subtitle: string; icon: typeof Zap }[] = [
  { id: 'simples', title: 'Simples / Express', subtitle: 'Mínimo de fricção — ideal pra produto digital', icon: Zap },
  { id: 'formal', title: 'Formal / Corporativo', subtitle: '2 colunas, todos os campos, ar profissional', icon: Building2 },
  { id: 'completo', title: 'Completo / Multi-etapas', subtitle: 'PIX + cartão + boleto + carteiras', icon: Layers },
  { id: 'creator', title: 'Creator / Premium', subtitle: 'Prévias, packs de preço, conteúdo exclusivo', icon: Sparkles },
]

const OFERTAS = [
  { id: 'o1', nome: 'Mentoria 1:1 — Pacote mensal' },
  { id: 'o2', nome: 'E-book: Growth pra criadores' },
]

const packInicial = (): Pack[] => [
  { label: 'Básico', priceCents: 2900, description: '10 fotos', featured: false, delivery: '' },
  { label: 'Premium', priceCents: 5900, description: '30 fotos + 5 vídeos', featured: true, delivery: '' },
  { label: 'VIP', priceCents: 9900, description: 'Tudo + chat exclusivo', featured: false, delivery: '' },
]

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Zap
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <div className="mb-4 flex items-center gap-2.5">
        <Icon className="h-4 w-4 text-[#ff8a3d]" />
        <h3 className="text-sm font-semibold text-white">{title}</h3>
      </div>
      {children}
    </div>
  )
}

function FieldModeSelect({
  label,
  value,
  onChange,
}: {
  label: string
  value: FieldMode
  onChange: (v: FieldMode) => void
}) {
  return (
    <div>
      <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as FieldMode)}
        className="h-10 w-full appearance-none rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-[13px] text-white outline-none transition-colors focus:border-[#ff6a00]/50"
      >
        <option value="off" className="bg-[#0a0705]">Não coletar</option>
        <option value="optional" className="bg-[#0a0705]">Opcional</option>
        <option value="required" className="bg-[#0a0705]">Obrigatório</option>
      </select>
    </div>
  )
}

export default function LinkPagamentoPage() {
  const [titulo, setTitulo] = useState('Consultoria de carreira — 1h')
  const [descricao, setDescricao] = useState('Sessão individual por chamada de vídeo, com plano de ação por escrito.')
  const [template, setTemplate] = useState<Template>('simples')
  const [priceMode, setPriceMode] = useState<PriceMode>('fixed')
  const [amount, setAmount] = useState('19700')
  const [min, setMin] = useState('2000')
  const [max, setMax] = useState('50000')
  const [offerId, setOfferId] = useState(OFERTAS[0].id)
  const [feeMode, setFeeMode] = useState<'absorb' | 'pass'>('absorb')
  const [packs, setPacks] = useState<Pack[]>(packInicial())
  const [primaryColor, setPrimaryColor] = useState('#ff6a00')
  const [nameFieldMode, setNameFieldMode] = useState<FieldMode>('required')
  const [emailFieldMode, setEmailFieldMode] = useState<FieldMode>('off')
  const [cpfFieldMode, setCpfFieldMode] = useState<FieldMode>('off')
  const [expiresAt, setExpiresAt] = useState('')
  const [maxUses, setMaxUses] = useState('')
  const [hasDelivery, setHasDelivery] = useState(true)
  const [deliveryContent, setDeliveryContent] = useState('Obrigado pela compra! Em até 24h você recebe o link de agendamento por e-mail.')
  const [copied, setCopied] = useState(false)

  const isCreator = template === 'creator'
  const effectivePriceMode: PriceMode = isCreator ? 'offer' : priceMode

  function updatePack(i: number, patch: Partial<Pack>) {
    setPacks((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)))
  }

  function copyLink() {
    navigator.clipboard?.writeText('https://laranjapay.com/pay/consultoria-carreira')
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const precoDisplay = isCreator
    ? `${formatBRL(Math.min(...packs.map((p) => p.priceCents)) / 100)} – ${formatBRL(Math.max(...packs.map((p) => p.priceCents)) / 100)}`
    : effectivePriceMode === 'fixed'
      ? formatBRL(Number(amount || 0) / 100)
      : effectivePriceMode === 'open'
        ? `${formatBRL(Number(min || 0) / 100)} – ${formatBRL(Number(max || 0) / 100)}`
        : OFERTAS.find((o) => o.id === offerId)?.nome ?? '—'

  return (
    <PainelShell title="Link de pagamento">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Vendas</p>
            <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Link de pagamento</h2>
          </div>
          <button
            onClick={copyLink}
            className="btn-brand flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copiado!' : 'Copiar link'}
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:items-start">
          <div className="space-y-6">
            <Section icon={Link2} title="Informações básicas">
              <input
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Título do link"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-[15px] font-medium text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
              <textarea
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Descrição (opcional)"
                rows={2}
                className="mt-3 w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </Section>

            <Section icon={Sparkles} title="Modelo de checkout">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {TEMPLATES.map((t) => {
                  const Icon = t.icon
                  const active = template === t.id
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTemplate(t.id)}
                      className={`flex flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition-colors ${
                        active ? 'border-[#ff6a00]/50 bg-[#ff6a00]/[0.06]' : 'border-white/[0.06] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <Icon className={`h-[18px] w-[18px] ${active ? 'text-[#ff8a3d]' : 'text-white/50'}`} />
                      <p className={`text-[13.5px] font-semibold ${active ? 'text-white' : 'text-white/80'}`}>{t.title}</p>
                      <p className="text-[12px] text-white/45">{t.subtitle}</p>
                    </button>
                  )
                })}
              </div>
            </Section>

            <Section icon={Tag} title="Preço">
              {isCreator ? (
                <>
                  <p className="mb-4 rounded-xl border border-[#ffb566]/25 bg-[#ffb566]/[0.08] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#ffb566]">
                    Modelo Creator ativo — o preço vem dos packs abaixo, cada um com seu próprio valor.
                    Não é possível definir um valor fixo ou fazer o cliente escolher enquanto esse modelo estiver selecionado.
                  </p>
                  <div className="space-y-3">
                    {packs.map((pack, i) => (
                      <div key={i} className="space-y-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                        <div className="flex items-center gap-2">
                          <input
                            value={pack.label}
                            onChange={(e) => updatePack(i, { label: e.target.value })}
                            placeholder="Nome do pack"
                            className="h-9 flex-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-[13px] text-white outline-none focus:border-[#ff6a00]/50"
                          />
                          <div className="relative w-28 shrink-0">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] text-white/40">R$</span>
                            <input
                              value={(pack.priceCents / 100).toFixed(2).replace('.', ',')}
                              onChange={(e) =>
                                updatePack(i, { priceCents: Math.round(parseFloat(e.target.value.replace(',', '.') || '0') * 100) })
                              }
                              inputMode="decimal"
                              className="h-9 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] py-1.5 pl-8 pr-2 text-[13px] tabular-nums text-white outline-none focus:border-[#ff6a00]/50"
                            />
                          </div>
                          {pack.featured && (
                            <span className="shrink-0 rounded-full bg-[#ff6a00]/15 px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-[#ff8a3d]">
                              Popular
                            </span>
                          )}
                        </div>
                        <input
                          value={pack.description}
                          onChange={(e) => updatePack(i, { description: e.target.value })}
                          placeholder="Descrição (ex.: 30 fotos + 5 vídeos)"
                          className="h-9 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-[13px] text-white outline-none focus:border-[#ff6a00]/50"
                        />
                        <div className="flex items-center justify-between gap-3">
                          <label className="flex items-center gap-2 text-[12.5px] text-white/55">
                            <input
                              type="checkbox"
                              checked={pack.featured}
                              onChange={(e) => updatePack(i, { featured: e.target.checked })}
                              className="h-3.5 w-3.5 accent-[#ff6a00]"
                            />
                            Destacar como popular
                          </label>
                        </div>
                        <div>
                          <label className="mb-1 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/35">
                            <Truck className="h-3 w-3" /> Entrega deste pack
                          </label>
                          <textarea
                            value={pack.delivery}
                            onChange={(e) => updatePack(i, { delivery: e.target.value })}
                            placeholder={`O que o cliente recebe ao comprar "${pack.label || 'este pack'}"`}
                            rows={2}
                            className="w-full resize-none rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[12.5px] text-white/80 outline-none focus:border-[#ff6a00]/40"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-4 inline-flex flex-wrap gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
                    {(['fixed', 'open', 'offer'] as PriceMode[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => setPriceMode(m)}
                        className={`rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors ${
                          priceMode === m ? 'bg-[#ff6a00] text-white' : 'text-white/55 hover:text-white'
                        }`}
                      >
                        {m === 'fixed' ? 'Valor fixo' : m === 'open' ? 'Cliente escolhe' : 'Oferta de produto'}
                      </button>
                    ))}
                  </div>

                  {priceMode === 'fixed' && (
                    <div>
                      <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Valor</label>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-white/30">R$</span>
                        <input
                          value={(Number(amount || 0) / 100).toFixed(2).replace('.', ',')}
                          onChange={(e) => setAmount(String(Math.round(parseFloat(e.target.value.replace(',', '.') || '0') * 100)))}
                          inputMode="decimal"
                          className="h-14 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-12 pr-4 text-2xl font-semibold tabular-nums text-white outline-none focus:border-[#ff6a00]/50"
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-white/40">Valor mínimo: R$ 5,00</p>
                    </div>
                  )}

                  {priceMode === 'open' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Mínimo</label>
                        <input
                          value={(Number(min || 0) / 100).toFixed(2).replace('.', ',')}
                          onChange={(e) => setMin(String(Math.round(parseFloat(e.target.value.replace(',', '.') || '0') * 100)))}
                          inputMode="decimal"
                          className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm tabular-nums text-white outline-none focus:border-[#ff6a00]/50"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Máximo</label>
                        <input
                          value={(Number(max || 0) / 100).toFixed(2).replace('.', ',')}
                          onChange={(e) => setMax(String(Math.round(parseFloat(e.target.value.replace(',', '.') || '0') * 100)))}
                          inputMode="decimal"
                          className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm tabular-nums text-white outline-none focus:border-[#ff6a00]/50"
                        />
                      </div>
                    </div>
                  )}

                  {priceMode === 'offer' && (
                    <div>
                      <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Oferta</label>
                      <select
                        value={offerId}
                        onChange={(e) => setOfferId(e.target.value)}
                        className="h-11 w-full appearance-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none focus:border-[#ff6a00]/50"
                      >
                        {OFERTAS.map((o) => (
                          <option key={o.id} value={o.id} className="bg-[#0a0705]">
                            {o.nome}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <label className="mt-4 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm">
                    <input
                      type="checkbox"
                      checked={feeMode === 'pass'}
                      onChange={(e) => setFeeMode(e.target.checked ? 'pass' : 'absorb')}
                      className="h-4 w-4 accent-[#ff6a00]"
                    />
                    <span className="text-white/70">
                      <span className="font-medium text-white/90">Repassar taxa ao cliente.</span> Ligado: o cliente paga a mais
                      e você recebe o valor cheio.
                    </span>
                  </label>
                </>
              )}
            </Section>

            {!isCreator && (
              <Section icon={Truck} title="Entrega">
                <label className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm">
                  <input
                    type="checkbox"
                    checked={hasDelivery}
                    onChange={(e) => setHasDelivery(e.target.checked)}
                    className="h-4 w-4 accent-[#ff6a00]"
                  />
                  <span className="text-white/70">
                    <span className="font-medium text-white/90">Fazer entrega após pagamento.</span> Envia um e-mail
                    automático com o conteúdo abaixo assim que o pagamento for confirmado.
                  </span>
                </label>
                {hasDelivery && (
                  <textarea
                    value={deliveryContent}
                    onChange={(e) => setDeliveryContent(e.target.value)}
                    placeholder="O que o cliente recebe após o pagamento"
                    rows={3}
                    className="mt-3 w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none focus:border-[#ff6a00]/50"
                  />
                )}
              </Section>
            )}

            <Section icon={Palette} title="Aparência">
              <div className="flex items-center gap-4">
                <div>
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Cor de destaque</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="h-10 w-14 cursor-pointer rounded-lg border border-white/[0.08] bg-transparent"
                    />
                    <span className="font-mono text-[12px] text-white/50">{primaryColor}</span>
                  </div>
                </div>
                <button className="mt-5 flex h-10 items-center gap-2 rounded-xl border border-dashed border-white/[0.15] px-4 text-[13px] text-white/50 transition-colors hover:border-white/30 hover:text-white/80">
                  <Plus className="h-3.5 w-3.5" /> Enviar banner do checkout
                </button>
              </div>
            </Section>

            <Section icon={Calendar} title="Regras">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                    Validade (opcional)
                  </label>
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none focus:border-[#ff6a00]/50"
                  />
                </div>
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                    <Hash className="h-3 w-3" /> Limite de pagamentos
                  </label>
                  <input
                    value={maxUses}
                    onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ''))}
                    inputMode="numeric"
                    placeholder="Ilimitado"
                    className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm tabular-nums text-white outline-none focus:border-[#ff6a00]/50"
                  />
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FieldModeSelect label="Nome" value={nameFieldMode} onChange={setNameFieldMode} />
                <FieldModeSelect label="E-mail" value={emailFieldMode} onChange={setEmailFieldMode} />
                <FieldModeSelect label="CPF" value={cpfFieldMode} onChange={setCpfFieldMode} />
              </div>
            </Section>

            <button className="btn-brand flex h-12 w-full items-center justify-center rounded-xl text-sm font-semibold text-white">
              Salvar link de pagamento
            </button>
          </div>

          {/* Preview */}
          <div className="lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-4">
            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
              <p className="mb-3 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
                <Eye className="h-3.5 w-3.5" /> Prévia do checkout
              </p>

              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0d0906]">
                <div className="flex h-24 items-center justify-center bg-gradient-to-br from-white/[0.06] to-transparent text-white/20">
                  <span className="font-mono text-[11px] uppercase tracking-[0.1em]">Banner do checkout</span>
                </div>
                <div className="p-5">
                  <p className="truncate text-[15px] font-semibold text-white">{titulo || 'Título do link'}</p>
                  {descricao && <p className="mt-1 line-clamp-2 text-[12.5px] text-white/50">{descricao}</p>}

                  {isCreator ? (
                    <div className="mt-4 space-y-2">
                      {packs.map((p, i) => (
                        <div
                          key={i}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                            p.featured ? 'border-[#ff6a00]/40 bg-[#ff6a00]/[0.06]' : 'border-white/[0.08] bg-white/[0.02]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-white">{p.label || 'Pack'}</p>
                            <p className="truncate text-[11px] text-white/45">{p.description}</p>
                          </div>
                          <span className="shrink-0 text-[13px] font-semibold tabular-nums text-white">
                            {formatBRL(p.priceCents / 100)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : effectivePriceMode === 'open' ? (
                    <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
                      <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.1em] text-white/35">Quanto quer pagar?</p>
                      <p className="text-2xl font-semibold tabular-nums text-white">R$ 0,00</p>
                      <p className="mt-1 text-[11px] text-white/35">
                        de {formatBRL(Number(min || 0) / 100)} a {formatBRL(Number(max || 0) / 100)}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-4 text-3xl font-semibold tabular-nums text-white">{precoDisplay}</p>
                  )}

                  <button
                    style={{ backgroundColor: primaryColor }}
                    className="mt-5 flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white"
                  >
                    Pagar com PIX
                  </button>
                  <p className="mt-2 flex items-center justify-center gap-1 text-center text-[11px] text-white/30">
                    <ChevronDown className="h-3 w-3 rotate-180" /> laranjapay.com/pay/…
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
              <p className="text-sm font-semibold text-white">Modelo escolhido</p>
              <p className="mt-2 text-[13px] leading-relaxed text-white/50">
                {isCreator
                  ? 'Creator trava o preço fixo/aberto e libera até 3 packs com preço e entrega próprios.'
                  : 'Fora do modelo Creator, o preço fica livre — fixo, faixa aberta ou vinculado a uma oferta.'}
              </p>
            </div>
          </div>
        </div>

        {/* Banner */}
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
          <img
            src="/images/link-banner.png"
            alt="Pintura de uma máscara de V de Vingança, em tons de laranja"
            className="h-[200px] w-full object-cover sm:h-[240px]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:max-w-md sm:px-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Identidade própria</p>
            <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Seu link, sua cara</h3>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
              Banner, cor de destaque e modelo de checkout — o link de pagamento veste a identidade do seu negócio.
            </p>
          </div>
        </div>
      </div>
    </PainelShell>
  )
}

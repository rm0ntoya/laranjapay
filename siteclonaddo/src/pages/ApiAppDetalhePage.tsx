import { useState, useSyncExternalStore } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, KeyRound, RefreshCw, Power, Activity, TrendingUp, ShieldCheck, Layers,
  Copy, Check, AlertTriangle, X, Plus,
} from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import {
  getApp, subscribe, toggleActive, atualizarApp, rolarCredenciais,
  type ApiScope, type ApiUseCase,
} from '../lib/api-apps-store'

const SCOPE_LABELS: Record<ApiScope, string> = {
  'pix.receive': 'Receber',
  'pix.send': 'Enviar',
  'balance.read': 'Saldo',
  'transactions.read': 'Extrato',
  'profile.read': 'Perfil',
}

const USE_CASE_LABELS: Record<ApiUseCase, string> = {
  checkout: 'Checkout',
  ecommerce: 'E-commerce',
  fintech: 'Fintech',
  igaming: 'iGaming',
  infoproduto: 'Infoproduto',
  marketplace: 'Marketplace',
  saas: 'SaaS',
  outro: 'Outro',
}

const SCOPE_GROUPS: { heading: string; scopes: ApiScope[] }[] = [
  { heading: 'Recebimentos e pagamentos', scopes: ['pix.receive', 'pix.send'] },
  { heading: 'Consultas', scopes: ['balance.read', 'transactions.read', 'profile.read'] },
]

const PER_DAY = [42, 58, 31, 67, 74, 39, 82, 91, 55, 63, 48, 70, 88, 60, 77, 95, 51, 66, 73, 84, 40, 59, 68, 92, 47, 61, 79, 86, 53, 71]
const STATUS_BREAKDOWN = [
  { code: '200', total: 842, ok: true },
  { code: '201', total: 96, ok: true },
  { code: '401', total: 12, ok: false },
  { code: '422', total: 5, ok: false },
]

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">{label}</p>
      <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2.5">
        <code className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-[#ffb566]">{value}</code>
        <button
          onClick={() => {
            navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  )
}

export default function ApiAppDetalhePage() {
  const { id } = useParams()
  const app = useSyncExternalStore(subscribe, () => getApp(id ?? ''))
  const [tab, setTab] = useState<'overview' | 'settings'>('overview')
  const [reveal, setReveal] = useState<{ clientSecret: string; signingKey: string } | null>(null)

  const [name, setName] = useState(app?.name ?? '')
  const [description, setDescription] = useState(app?.description ?? '')
  const [useCase, setUseCase] = useState<ApiUseCase>(app?.useCase ?? 'outro')
  const [webhookUrl, setWebhookUrl] = useState(app?.webhookUrl ?? '')
  const [scopes, setScopes] = useState<ApiScope[]>(app?.scopes ?? [])
  const [ipList, setIpList] = useState<string[]>(app?.ipWhitelist ?? [])
  const [ipDraft, setIpDraft] = useState('')

  if (!app) {
    return (
      <PainelShell title="Detalhes do aplicativo">
        <div className="mx-auto max-w-6xl">
          <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-16 text-center">
            <p className="text-sm font-medium text-white/60">Aplicativo não encontrado.</p>
            <Link to="/painel/api" className="mt-3 inline-block text-sm font-medium text-[#ff8a3d] hover:underline">
              Voltar pra API
            </Link>
          </div>
        </div>
      </PainelShell>
    )
  }

  const successPct = Math.round(
    (STATUS_BREAKDOWN.filter((s) => s.ok).reduce((s, x) => s + x.total, 0) /
      STATUS_BREAKDOWN.reduce((s, x) => s + x.total, 0)) *
      100
  )
  const totalToday = PER_DAY[PER_DAY.length - 1]
  const total30 = PER_DAY.reduce((s, v) => s + v, 0)
  const maxDay = Math.max(...PER_DAY)

  function toggleScope(s: ApiScope) {
    setScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]))
  }

  function addIp() {
    const v = ipDraft.trim()
    if (!v || ipList.includes(v)) return
    setIpList((prev) => [...prev, v])
    setIpDraft('')
  }

  function salvar() {
    atualizarApp(app!.id, { name, description, useCase, webhookUrl, scopes, ipWhitelist: ipList })
  }

  function rolar() {
    if (!confirm('Rolar as credenciais vai invalidar o client_secret e signing_key atuais.')) return
    setReveal(rolarCredenciais(app!.id))
  }

  return (
    <PainelShell title="Detalhes do aplicativo">
      <div className="mx-auto max-w-6xl space-y-6">
        <Link to="/painel/api" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-white/50 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> API
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-3 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-semibold tracking-tight text-white">{app.name}</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                    app.active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.06] text-white/40'
                  }`}
                >
                  {app.active ? 'Ativo' : 'Inativo'}
                </span>
              </div>
              <code className="mt-1 block font-mono text-[12.5px] text-white/40">{app.clientId}</code>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => toggleActive(app.id)}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-[13px] font-medium text-white/75 transition-colors hover:border-white/25"
            >
              <Power className="h-3.5 w-3.5" /> {app.active ? 'Desativar' : 'Reativar'}
            </button>
            <button
              onClick={rolar}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-[13px] font-medium text-white/75 transition-colors hover:border-white/25"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Rolar credenciais
            </button>
          </div>
        </div>

        <div className="flex gap-1 rounded-xl border border-white/[0.08] bg-black/30 p-1">
          {(['overview', 'settings'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 rounded-lg py-2 text-[13.5px] font-medium transition-colors ${
                tab === t ? 'bg-white/[0.08] text-white' : 'text-white/45 hover:text-white/70'
              }`}
            >
              {t === 'overview' ? 'Visão geral' : 'Configurações'}
            </button>
          ))}
        </div>

        {tab === 'overview' ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { icon: Activity, label: 'Requisições hoje', value: totalToday },
                { icon: TrendingUp, label: 'Últimos 30 dias', value: total30.toLocaleString('pt-BR') },
                { icon: ShieldCheck, label: 'Taxa de sucesso', value: `${successPct}%`, sub: 'Status < 400' },
                { icon: Layers, label: 'Caso de uso', value: USE_CASE_LABELS[app.useCase] },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-3.5">
                  <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
                    <s.icon className="h-3 w-3" /> {s.label}
                  </p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-white">{s.value}</p>
                  {s.sub && <p className="text-[10.5px] text-white/30">{s.sub}</p>}
                </div>
              ))}
            </div>

            <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Requisições — últimos 30 dias</p>
              <div className="mt-5 flex h-32 items-end gap-1">
                {PER_DAY.map((v, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-t-sm bg-gradient-to-t from-[#ff6a00] to-[#ffb566]/70"
                    style={{ height: `${(v / maxDay) * 100}%` }}
                    title={`${v} requisições`}
                  />
                ))}
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Status das respostas</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {STATUS_BREAKDOWN.map((s) => (
                    <span
                      key={s.code}
                      className={`rounded-full px-2.5 py-1 font-mono text-[12px] font-semibold ${
                        s.ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
                      }`}
                    >
                      {s.code} · {s.total}x
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Detalhes</p>
                <dl className="mt-3 space-y-2.5 text-[13px]">
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/45">App ID</dt>
                    <dd className="truncate font-mono text-white/80">{app.clientId}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/45">Caso de uso</dt>
                    <dd className="text-white/80">{USE_CASE_LABELS[app.useCase]}</dd>
                  </div>
                  {app.description && (
                    <div className="flex justify-between gap-4">
                      <dt className="shrink-0 text-white/45">Descrição</dt>
                      <dd className="truncate text-right text-white/80">{app.description}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/45">Criado em</dt>
                    <dd className="text-white/80">{new Date(app.createdAt).toLocaleDateString('pt-BR')}</dd>
                  </div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {app.scopes.map((s) => (
                    <span key={s} className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10.5px] font-medium text-white/55">
                      {SCOPE_LABELS[s]}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none focus:border-[#ff6a00]/50"
                />
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Descrição</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none focus:border-[#ff6a00]/50"
                />
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Caso de uso</label>
                <select
                  value={useCase}
                  onChange={(e) => setUseCase(e.target.value as ApiUseCase)}
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none focus:border-[#ff6a00]/50"
                >
                  {Object.entries(USE_CASE_LABELS).map(([v, l]) => (
                    <option key={v} value={v} className="bg-[#0a0705]">
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">URL do sistema/webhook</label>
                <input
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://"
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 font-mono text-[13px] text-white outline-none focus:border-[#ff6a00]/50"
                />
              </div>
              <div>
                <p className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                  <span>Permissões</span>
                  <span className="text-white/30">
                    {scopes.length} de {Object.keys(SCOPE_LABELS).length} selecionadas
                  </span>
                </p>
                <div className="space-y-3">
                  {SCOPE_GROUPS.map((g) => (
                    <div key={g.heading}>
                      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-white/35">{g.heading}</p>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {g.scopes.map((s) => (
                          <label
                            key={s}
                            className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-[13px] text-white/70 transition-colors hover:border-white/[0.15]"
                          >
                            <input
                              type="checkbox"
                              checked={scopes.includes(s)}
                              onChange={() => toggleScope(s)}
                              className="h-3.5 w-3.5 accent-[#ff6a00]"
                            />
                            {SCOPE_LABELS[s]}
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                  IP Whitelist <span className="normal-case tracking-normal text-white/30">(cashout)</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ipList.map((ip) => (
                    <span
                      key={ip}
                      className="flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 font-mono text-[12px] text-white/70"
                    >
                      {ip}
                      <button onClick={() => setIpList((prev) => prev.filter((x) => x !== ip))} className="text-white/30 hover:text-white">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  <div className="flex items-center gap-1">
                    <input
                      value={ipDraft}
                      onChange={(e) => setIpDraft(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addIp())}
                      placeholder="0.0.0.0"
                      className="h-8 w-32 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 font-mono text-[12px] text-white outline-none focus:border-[#ff6a00]/50"
                    />
                    <button
                      onClick={addIp}
                      className="grid h-8 w-8 place-items-center rounded-full border border-white/[0.08] text-white/50 hover:border-white/25 hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-1.5 text-[11.5px] text-white/35">Vazio = qualquer IP permitido</p>
              </div>
            </div>

            <button onClick={salvar} className="btn-brand mt-6 h-11 rounded-xl px-6 text-sm font-semibold text-white">
              Salvar alterações
            </button>
          </div>
        )}
      </div>

      {reveal && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg rounded-3xl border border-white/[0.1] bg-[#0a0705] p-6 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]">
            <div className="flex items-start gap-3 rounded-2xl border border-[#ffb566]/25 bg-[#ffb566]/[0.06] p-3.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ffb566]" />
              <p className="text-[12.5px] leading-relaxed text-[#ffb566]/90">
                Credenciais roladas. O client_secret e signing_key anteriores foram invalidados.
              </p>
            </div>
            <div className="mt-5 space-y-3">
              <CopyField label="Client Secret" value={reveal.clientSecret} />
              <CopyField label="Signing Key (pra saques)" value={reveal.signingKey} />
            </div>
            <button onClick={() => setReveal(null)} className="btn-brand mt-6 h-11 w-full rounded-xl text-sm font-semibold text-white">
              Entendi, já salvei
            </button>
          </div>
        </div>
      )}
    </PainelShell>
  )
}

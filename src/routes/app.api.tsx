import { createFileRoute, Outlet, Link, useLocation, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import {
  KeyRound, Plus, X, Copy, Check, AlertTriangle, Terminal, ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { listAppsFn, createAppFn } from '@/lib/api/apps.functions';
import { Banner } from '@/components/ui-pro/glass';
import type { ApiApp } from '@/db/schema';

export const Route = createFileRoute('/app/api')({
  head: () => ({ meta: [{ title: 'API — LaranjaPay' }] }),
  loader: () => listAppsFn(),
  component: ApiAppsPage,
});

type ScopeId = 'pix.receive' | 'pix.send' | 'balance.read' | 'transactions.read' | 'profile.read';
type UseCaseId = 'checkout' | 'ecommerce' | 'fintech' | 'igaming' | 'infoproduto' | 'marketplace' | 'saas' | 'outro';

const SCOPE_LABELS: Record<ScopeId, string> = {
  'pix.receive': 'Receber',
  'pix.send': 'Enviar',
  'balance.read': 'Saldo',
  'transactions.read': 'Extrato',
  'profile.read': 'Perfil',
};

const USE_CASES: { value: UseCaseId; label: string }[] = [
  { value: 'checkout', label: 'Checkout' },
  { value: 'ecommerce', label: 'E-commerce' },
  { value: 'fintech', label: 'Fintech' },
  { value: 'igaming', label: 'iGaming' },
  { value: 'infoproduto', label: 'Infoproduto' },
  { value: 'marketplace', label: 'Marketplace' },
  { value: 'saas', label: 'SaaS' },
  { value: 'outro', label: 'Outro' },
];

const SCOPE_GROUPS: { heading: string; scopes: ScopeId[] }[] = [
  { heading: 'Recebimentos e pagamentos', scopes: ['pix.receive', 'pix.send'] },
  { heading: 'Consultas', scopes: ['balance.read', 'transactions.read', 'profile.read'] },
];

/** Credenciais reveladas UMA ÚNICA VEZ pós-criação; nunca re-exibidas depois. */
type Credentials = { clientId: string; clientSecret: string; signingKey: string };

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">{label}</p>
      <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2.5">
        <code className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-[#ffb566]">{value}</code>
        <button
          onClick={() => {
            navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}

function ApiAppsPage() {
  const { pathname } = useLocation();
  if (pathname !== '/app/api') return <Outlet />;

  const initialApps = Route.useLoaderData() as ApiApp[];
  const router = useRouter();
  const [apps, setApps] = useState(initialApps);
  const [createOpen, setCreateOpen] = useState(false);
  const [reveal, setReveal] = useState<Credentials | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [useCase, setUseCase] = useState<UseCaseId>('checkout');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [scopes, setScopes] = useState<ScopeId[]>(['pix.receive', 'balance.read']);

  function toggleScope(s: ScopeId) {
    setScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  function resetForm() {
    setName('');
    setDescription('');
    setWebhookUrl('');
    setUseCase('checkout');
    setScopes(['pix.receive', 'balance.read']);
  }

  async function criar() {
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      const result = await createAppFn({
        data: {
          name: name.trim(),
          description: description.trim() || undefined,
          useCase,
          scopes,
          webhookUrl: webhookUrl.trim() || undefined,
        },
      }) as { app: ApiApp; clientSecret: string; signingKey: string };
      setApps((prev) => [...prev, result.app]);
      setCreateOpen(false);
      resetForm();
      // reveal-once: exibe o segredo apenas neste dialog, logo após criar
      setReveal({ clientId: result.app.clientId, clientSecret: result.clientSecret, signingKey: result.signingKey });
      router.invalidate();
    } catch (err) {
      toast.error((err as { message?: string })?.message ?? 'Erro ao criar aplicativo.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Conta &gt; Desenvolvedores</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">API</h2>
          <p className="mt-1.5 max-w-lg text-sm text-white/55">
            Aplicativos com credenciais próprias pra integrar seu sistema à LaranjaPay via API.
          </p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="btn-brand flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Novo aplicativo
        </button>
      </div>

      <Banner
        src="/images/produtos-banner.png"
        alt="Pintura de um homem de expressão calculista, em tons de laranja"
      >
        <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">
          <Terminal className="h-3.5 w-3.5" /> Pra quem constrói
        </p>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Sua infraestrutura, nossa API</h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Receba, envie e consulte saldo direto do seu sistema — cada aplicativo com escopos e credenciais isoladas.
        </p>
      </Banner>

      {apps.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-16 text-center">
          <KeyRound className="mx-auto h-8 w-8 text-white/20" />
          <p className="mt-3 text-sm font-medium text-white/60">Nenhum aplicativo ainda.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {apps.map((app) => (
            <Link
              key={app.id}
              to="/app/api/$appId"
              params={{ appId: app.id }}
              className="group flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl transition-colors hover:border-white/[0.15]"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
                <KeyRound className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-[15px] font-semibold text-white">{app.name}</p>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                      app.active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.06] text-white/40'
                    }`}
                  >
                    {app.active ? 'Ativo' : 'Inativo'}
                  </span>
                </div>
                <code className="mt-1 block truncate font-mono text-[12px] text-white/40">{app.clientId}</code>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {app.scopes.map((s) => (
                    <span key={s} className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10.5px] font-medium text-white/55">
                      {SCOPE_LABELS[s as ScopeId] ?? s}
                    </span>
                  ))}
                </div>
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-white/25 transition-colors group-hover:text-white/60" />
            </Link>
          ))}
        </div>
      )}

      {/* Create dialog */}
      {createOpen && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setCreateOpen(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/[0.1] bg-[#0a0705] p-6 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]"
          >
            <button
              onClick={() => setCreateOpen(false)}
              className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="text-lg font-semibold text-white">Novo aplicativo</h3>
            <p className="mt-1 text-[13px] text-white/50">Gere credenciais isoladas pra uma integração específica.</p>

            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Checkout principal"
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none focus:border-[#ff6a00]/50"
                />
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                  Descrição <span className="normal-case tracking-normal text-white/30">(opcional)</span>
                </label>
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
                  onChange={(e) => setUseCase(e.target.value as UseCaseId)}
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none focus:border-[#ff6a00]/50"
                >
                  {USE_CASES.map((u) => (
                    <option key={u.value} value={u.value} className="bg-[#0a0705]">
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                  URL do sistema/webhook <span className="normal-case tracking-normal text-white/30">(opcional)</span>
                </label>
                <input
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://"
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 font-mono text-[13px] text-white outline-none focus:border-[#ff6a00]/50"
                />
              </div>
              <div>
                <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Permissões iniciais</p>
                <div className="space-y-3">
                  {SCOPE_GROUPS.map((g) => (
                    <div key={g.heading}>
                      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-white/35">{g.heading}</p>
                      <div className="grid grid-cols-2 gap-1.5">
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
            </div>

            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setCreateOpen(false)}
                className="h-11 flex-1 rounded-xl border border-white/[0.1] text-sm font-medium text-white/80 transition-colors hover:border-white/25 hover:text-white"
              >
                Cancelar
              </button>
              <button
                onClick={criar}
                disabled={!name.trim() || scopes.length === 0 || submitting}
                className="btn-brand h-11 flex-1 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
              >
                {submitting ? 'Criando...' : 'Criar aplicativo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Credentials reveal (one-time) — segredo mostrado UMA ÚNICA VEZ */}
      {reveal && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg rounded-3xl border border-white/[0.1] bg-[#0a0705] p-6 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]">
            <div className="flex items-start gap-3 rounded-2xl border border-[#ffb566]/25 bg-[#ffb566]/[0.06] p-3.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#ffb566]" />
              <p className="text-[12.5px] leading-relaxed text-[#ffb566]/90">
                Essas credenciais só aparecem agora. Guarde num lugar seguro — você não vai poder ver o secret de novo.
              </p>
            </div>
            <div className="mt-5 space-y-3">
              <CopyField label="App ID (Client ID)" value={reveal.clientId} />
              <CopyField label="Client Secret" value={reveal.clientSecret} />
              <CopyField label="Signing Key (pra saques)" value={reveal.signingKey} />
            </div>
            <button
              onClick={() => setReveal(null)}
              className="btn-brand mt-6 h-11 w-full rounded-xl text-sm font-semibold text-white"
            >
              Entendi, já salvei
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { RotateCcw, Power, Save, Plus, X, Check, Activity, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { updateAppFn, toggleAppFn, rollCredentialsFn } from '@/lib/api/apps.functions';
import { getAppStatsFn } from '@/lib/api/app-stats.functions';
import { CredentialsRevealDialog } from './CredentialsRevealDialog';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { ApiApp } from '@/db/schema';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

const USE_CASES = [
  { id: 'checkout', label: 'Checkout' },
  { id: 'ecommerce', label: 'E-commerce' },
  { id: 'fintech', label: 'Fintech' },
  { id: 'igaming', label: 'iGaming' },
  { id: 'infoproduto', label: 'Infoproduto' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'saas', label: 'SaaS' },
  { id: 'outro', label: 'Outro' },
] as const;

const SCOPE_CATEGORIES = [
  {
    label: 'RECEBIMENTOS E PAGAMENTOS',
    scopes: [
      { id: 'pix.receive' as const, label: 'Receber pagamentos (entradas)', description: 'Recebe entradas PIX na conta.', code: 'pix.receive' },
      { id: 'pix.send' as const, label: 'Enviar pagamentos (saídas)', description: 'Envia saídas PIX (cashout).', code: 'pix.send' },
    ],
  },
  {
    label: 'CONSULTAS',
    scopes: [
      { id: 'balance.read' as const, label: 'Consultar saldo', description: 'Lê saldo disponível da conta.', code: 'balance.read' },
      { id: 'transactions.read' as const, label: 'Listar transações', description: 'Lista histórico de transações.', code: 'transactions.read' },
      { id: 'profile.read' as const, label: 'Ver perfil', description: 'Acessa dados públicos do usuário.', code: 'profile.read' },
    ],
  },
] as const;

type ScopeId = 'pix.receive' | 'pix.send' | 'balance.read' | 'transactions.read' | 'profile.read';

interface Stats {
  today: number;
  last30Days: number;
  perDay: Array<{ day: string; total: number }>;
  statusBreakdown: Array<{ status_code: number; total: number }>;
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-sm text-foreground/50">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-foreground">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-foreground/40">{sub}</p>}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between py-3 border-b border-border last:border-0 gap-4">
      <span className="text-sm text-foreground/50 shrink-0">{label}</span>
      <span className="text-sm text-foreground text-right break-all">{value}</span>
    </div>
  );
}

export function AppDetailPage({ app: initialApp }: { app: ApiApp }) {
  const [app, setApp] = useState(initialApp);
  const [name, setName] = useState(app.name);
  const [description, setDescription] = useState(app.description ?? '');
  const [useCase, setUseCase] = useState(app.useCase ?? '');
  const [webhookUrl, setWebhookUrl] = useState(app.webhookUrl ?? '');
  const [scopes, setScopes] = useState<ScopeId[]>(app.scopes as ScopeId[]);
  const [ipInput, setIpInput] = useState('');
  const [ipWhitelist, setIpWhitelist] = useState(app.ipWhitelist);
  const [saving, setSaving] = useState(false);
  const [credentials, setCredentials] = useState<{ clientSecret: string; signingKey: string } | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  useEffect(() => {
    getAppStatsFn({ data: { appId: app.id } })
      .then(s => setStats(s as Stats))
      .catch(() => {})
      .finally(() => setStatsLoading(false));
  }, [app.id]);

  const toggleScope = (s: ScopeId) =>
    setScopes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const addIp = () => {
    const ip = ipInput.trim();
    if (ip && !ipWhitelist.includes(ip)) { setIpWhitelist(prev => [...prev, ip]); setIpInput(''); }
  };

  const save = async () => {
    setSaving(true);
    try {
      const updated = await updateAppFn({ data: { appId: app.id, name, description: description || null, useCase: (useCase as typeof USE_CASES[number]['id']) || null, webhookUrl: webhookUrl || null, scopes, ipWhitelist } });
      setApp(updated as ApiApp);
      toast.success('Alterações salvas.');
    } catch (err) {
      toast.error((err as { message?: string })?.message ?? 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = async () => {
    try {
      const updated = await toggleAppFn({ data: { appId: app.id } });
      setApp(updated as ApiApp);
      toast.success(app.active ? 'Aplicativo desativado.' : 'Aplicativo reativado.');
    } catch (err) {
      toast.error((err as { message?: string })?.message ?? 'Erro ao alternar status.');
    }
  };

  const roll = async () => {
    if (!confirm('Rolar as credenciais vai invalidar o client_secret e signing_key atuais. Continuar?')) return;
    try {
      const result = await rollCredentialsFn({ data: { appId: app.id } }) as { app: ApiApp; clientSecret: string; signingKey: string };
      setApp(result.app);
      setCredentials({ clientSecret: result.clientSecret, signingKey: result.signingKey });
      toast.success('Credenciais roladas com sucesso.');
    } catch (err) {
      toast.error((err as { message?: string })?.message ?? 'Erro ao rolar credenciais.');
    }
  };

  const useCaseLabel = USE_CASES.find(u => u.id === app.useCase)?.label ?? app.useCase ?? '—';
  const total = SCOPE_CATEGORIES.reduce((acc, c) => acc + c.scopes.length, 0);

  const successRate = stats && stats.last30Days > 0
    ? Math.round((stats.statusBreakdown.filter(s => s.status_code < 400).reduce((a, s) => a + s.total, 0) / stats.last30Days) * 100)
    : null;

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{app.name}</h1>
          <div className="mt-1 flex items-center gap-2">
            <span className={cn(
              'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
              app.active ? 'bg-green-500/10 text-green-600' : 'bg-muted text-foreground/50',
            )}>
              {app.active ? 'Ativo' : 'Inativo'}
            </span>
            <code className="font-mono text-xs text-foreground/40">{app.clientId}</code>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={toggle} className="gap-1.5">
            <Power className="h-3.5 w-3.5" />
            {app.active ? 'Desativar' : 'Reativar'}
          </Button>
          <Button variant="outline" size="sm" onClick={roll} className="gap-1.5">
            <RotateCcw className="h-3.5 w-3.5" /> Rolar credenciais
          </Button>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview" className="gap-1.5">
            <Activity className="h-4 w-4" /> Visão geral
          </TabsTrigger>
          <TabsTrigger value="settings" className="gap-1.5">
            <Settings className="h-4 w-4" /> Configurações
          </TabsTrigger>
        </TabsList>

        {/* TAB: Visão geral */}
        <TabsContent value="overview" className="mt-6 space-y-6">
          {/* Stat cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Requisições hoje"
              value={statsLoading ? '—' : (stats?.today ?? 0)}
            />
            <StatCard
              label="Últimos 30 dias"
              value={statsLoading ? '—' : (stats?.last30Days ?? 0)}
            />
            <StatCard
              label="Taxa de sucesso"
              value={statsLoading ? '—' : (successRate !== null ? `${successRate}%` : '—')}
              sub="Status < 400"
            />
            <StatCard
              label="Caso de uso"
              value={useCaseLabel}
            />
          </div>

          {/* Chart */}
          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold mb-4">Requisições — últimos 30 dias</h2>
            {statsLoading ? (
              <div className="h-48 flex items-center justify-center text-sm text-foreground/40">Carregando...</div>
            ) : !stats || stats.perDay.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-sm text-foreground/40">Sem dados ainda. Faça sua primeira requisição via API.</div>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={stats.perDay} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} tickFormatter={d => d.slice(5)} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid hsl(var(--border))' }}
                    labelFormatter={d => `Dia: ${d}`}
                    formatter={(v: number) => [v, 'Requisições']}
                  />
                  <Bar dataKey="total" fill="#f97316" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Status breakdown */}
          {stats && stats.statusBreakdown.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-5">
              <h2 className="text-sm font-semibold mb-3">Distribuição por status</h2>
              <div className="flex flex-wrap gap-3">
                {stats.statusBreakdown.map(s => (
                  <div key={s.status_code} className={cn(
                    'flex items-center gap-2 rounded-xl px-3 py-2 text-sm',
                    s.status_code < 400 ? 'bg-green-500/10 text-green-700 dark:text-green-400' : 'bg-red-500/10 text-red-700 dark:text-red-400',
                  )}>
                    <span className="font-mono font-bold">{s.status_code}</span>
                    <span>{s.total}x</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Detalhes somente leitura */}
          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold mb-1">Detalhes do aplicativo</h2>
            <DetailRow label="App ID (Client ID)" value={<code className="font-mono text-xs">{app.clientId}</code>} />
            <DetailRow label="Caso de uso" value={useCaseLabel} />
            {app.description && <DetailRow label="Descrição" value={app.description} />}
            <DetailRow label="Criado em" value={new Date(app.createdAt).toLocaleString('pt-BR')} />
            <DetailRow label="Permissões" value={
              <div className="flex flex-wrap gap-1 justify-end">
                {app.scopes.map(s => (
                  <span key={s} className="rounded-full bg-orange-500/10 px-2 py-0.5 text-xs font-medium text-orange-500">{s}</span>
                ))}
              </div>
            } />
          </div>
        </TabsContent>

        {/* TAB: Configurações */}
        <TabsContent value="settings" className="mt-6">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4 max-w-2xl">
            <h2 className="text-sm font-semibold">Configurações</h2>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Nome</label>
              <Input value={name} onChange={e => setName(e.target.value)} />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Descrição <span className="text-foreground/40 font-normal">(opcional)</span>
              </label>
              <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Descreva o uso deste app" />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Caso de uso</label>
              <select
                value={useCase}
                onChange={e => setUseCase(e.target.value)}
                className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
              >
                <option value="">Selecionar...</option>
                {USE_CASES.map(u => <option key={u.id} value={u.id}>{u.label}</option>)}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                URL do sistema <span className="text-foreground/40 font-normal">(opcional)</span>
              </label>
              <Input value={webhookUrl} onChange={e => setWebhookUrl(e.target.value)} placeholder="https://meusite.com/webhook" type="url" />
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-medium">Permissões</label>
                <span className="text-xs text-foreground/40">{scopes.length} de {total} selecionadas</span>
              </div>
              <div className="space-y-4">
                {SCOPE_CATEGORIES.map(cat => (
                  <div key={cat.label}>
                    <p className="mb-2 text-[10px] font-semibold tracking-widest text-foreground/40 uppercase">{cat.label}</p>
                    <div className="rounded-xl border border-border overflow-hidden divide-y divide-border">
                      {cat.scopes.map(scope => {
                        const checked = scopes.includes(scope.id);
                        return (
                          <label
                            key={scope.id}
                            className={cn('flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors', checked ? 'bg-lp-orange/5' : 'hover:bg-muted/40')}
                          >
                            <div className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors', checked ? 'border-lp-orange bg-lp-orange' : 'border-border bg-transparent')}>
                              {checked && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                            </div>
                            <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggleScope(scope.id)} />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-medium text-foreground">{scope.label}</span>
                                <code className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-mono text-foreground/60">{scope.code}</code>
                              </div>
                              <p className="mt-0.5 text-xs text-foreground/50">{scope.description}</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                IP Whitelist <span className="text-foreground/40 font-normal">(cashout)</span>
              </label>
              <div className="flex gap-2 mb-2">
                <Input value={ipInput} onChange={e => setIpInput(e.target.value)} placeholder="192.168.1.1" onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addIp())} />
                <Button type="button" variant="outline" size="sm" onClick={addIp}><Plus className="h-4 w-4" /></Button>
              </div>
              {ipWhitelist.length === 0 ? (
                <p className="text-xs text-foreground/40">Vazio = qualquer IP permitido</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {ipWhitelist.map(ip => (
                    <span key={ip} className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-mono">
                      {ip}
                      <button onClick={() => setIpWhitelist(prev => prev.filter(x => x !== ip))}><X className="h-3 w-3 text-foreground/40 hover:text-destructive" /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <Button onClick={save} disabled={saving} className="gap-1.5 w-full">
              <Save className="h-4 w-4" /> {saving ? 'Salvando...' : 'Salvar alterações'}
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {credentials && (
        <CredentialsRevealDialog
          open
          clientId={app.clientId}
          clientSecret={credentials.clientSecret}
          signingKey={credentials.signingKey}
          onClose={() => setCredentials(null)}
        />
      )}
    </div>
  );
}

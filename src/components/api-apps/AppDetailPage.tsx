import { useState } from 'react';
import { RotateCcw, Power, Save, Plus, X, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { updateAppFn, toggleAppFn, rollCredentialsFn } from '@/lib/api/apps.functions';
import { CredentialsRevealDialog } from './CredentialsRevealDialog';
import { cn } from '@/lib/utils';
import type { ApiApp } from '@/db/schema';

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

  const toggleScope = (s: ScopeId) =>
    setScopes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const addIp = () => {
    const ip = ipInput.trim();
    if (ip && !ipWhitelist.includes(ip)) {
      setIpWhitelist(prev => [...prev, ip]);
      setIpInput('');
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const updated = await updateAppFn({
        data: {
          appId: app.id,
          name,
          description: description || null,
          useCase: (useCase as typeof USE_CASES[number]['id']) || null,
          webhookUrl: webhookUrl || null,
          scopes,
          ipWhitelist,
        },
      });
      setApp(updated as ApiApp);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async () => {
    const updated = await toggleAppFn({ data: { appId: app.id } });
    setApp(updated as ApiApp);
  };

  const roll = async () => {
    if (!confirm('Rolar as credenciais vai invalidar o client_secret e signing_key atuais. Continuar?')) return;
    const result = await rollCredentialsFn({ data: { appId: app.id } }) as { app: ApiApp; clientSecret: string; signingKey: string };
    setApp(result.app);
    setCredentials({ clientSecret: result.clientSecret, signingKey: result.signingKey });
  };

  const useCaseLabel = USE_CASES.find(u => u.id === app.useCase)?.label ?? app.useCase ?? '—';
  const total = SCOPE_CATEGORIES.reduce((acc, c) => acc + c.scopes.length, 0);

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{app.name}</h1>
          <span className={cn(
            'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium mt-1',
            app.active ? 'bg-green-500/10 text-green-600' : 'bg-muted text-foreground/50',
          )}>
            {app.active ? 'Ativo' : 'Inativo'}
          </span>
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

      <div className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold mb-1">Detalhes</h2>
        <DetailRow label="App ID (Client ID)" value={<code className="font-mono text-xs">{app.clientId}</code>} />
        <DetailRow label="Caso de uso" value={useCaseLabel} />
        <DetailRow label="Criado em" value={new Date(app.createdAt).toLocaleString('pt-BR')} />
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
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
                        className={cn(
                          'flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors',
                          checked ? 'bg-lp-orange/5' : 'hover:bg-muted/40',
                        )}
                      >
                        <div className={cn(
                          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors',
                          checked ? 'border-lp-orange bg-lp-orange' : 'border-border bg-transparent',
                        )}>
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
            <Input
              value={ipInput}
              onChange={e => setIpInput(e.target.value)}
              placeholder="192.168.1.1"
              onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addIp())}
            />
            <Button type="button" variant="outline" size="sm" onClick={addIp}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          {ipWhitelist.length === 0 ? (
            <p className="text-xs text-foreground/40">Vazio = qualquer IP permitido</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {ipWhitelist.map(ip => (
                <span key={ip} className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-mono">
                  {ip}
                  <button onClick={() => setIpWhitelist(prev => prev.filter(x => x !== ip))}>
                    <X className="h-3 w-3 text-foreground/40 hover:text-destructive" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <Button onClick={save} disabled={saving} className="gap-1.5 w-full">
          <Save className="h-4 w-4" /> {saving ? 'Salvando...' : 'Salvar alterações'}
        </Button>
      </div>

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

import { useState } from 'react';
import { RotateCcw, Power, Save, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { updateAppFn, toggleAppFn, rollCredentialsFn } from '@/lib/api/apps.functions';
import { CredentialsRevealDialog } from './CredentialsRevealDialog';
import type { ApiApp } from '@/db/schema';

const SCOPES = [
  { id: 'pix.receive', label: 'Receber PIX' },
  { id: 'pix.send', label: 'Enviar PIX' },
  { id: 'balance.read', label: 'Consultar saldo' },
  { id: 'transactions.read', label: 'Listar transações' },
  { id: 'profile.read', label: 'Ver perfil' },
] as const;

export function AppDetailPage({ app: initialApp }: { app: ApiApp }) {
  const [app, setApp] = useState(initialApp);
  const [name, setName] = useState(app.name);
  const [webhookUrl, setWebhookUrl] = useState(app.webhookUrl ?? '');
  const [scopes, setScopes] = useState(app.scopes);
  const [ipInput, setIpInput] = useState('');
  const [ipWhitelist, setIpWhitelist] = useState(app.ipWhitelist);
  const [saving, setSaving] = useState(false);
  const [credentials, setCredentials] = useState<{ clientSecret: string; signingKey: string } | null>(null);

  const toggleScope = (s: string) =>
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
        data: { appId: app.id, name, webhookUrl: webhookUrl || null, scopes: scopes as ('pix.receive' | 'pix.send' | 'balance.read' | 'transactions.read' | 'profile.read')[], ipWhitelist },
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

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{app.name}</h1>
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

      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">App ID (Client ID)</label>
          <code className="block rounded-xl bg-muted/50 px-3 py-2 text-xs font-mono text-foreground/70 select-all">{app.clientId}</code>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Nome</label>
          <Input value={name} onChange={e => setName(e.target.value)} />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Webhook URL</label>
          <Input value={webhookUrl} onChange={e => setWebhookUrl(e.target.value)} placeholder="https://meusite.com/webhook" type="url" />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Permissões</label>
          <div className="space-y-2">
            {SCOPES.map(({ id, label }) => (
              <label key={id} className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input type="checkbox" checked={scopes.includes(id)} onChange={() => toggleScope(id)}
                  className="h-4 w-4 rounded border-border" />
                {label}
              </label>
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

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createAppFn } from '@/lib/api/apps.functions';

const SCOPES = [
  { id: 'pix.receive', label: 'Receber PIX' },
  { id: 'pix.send', label: 'Enviar PIX' },
  { id: 'balance.read', label: 'Consultar saldo' },
  { id: 'transactions.read', label: 'Listar transações' },
  { id: 'profile.read', label: 'Ver perfil' },
] as const;

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (result: { app: unknown; clientSecret: string; signingKey: string }) => void;
}

export function CreateAppDialog({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['pix.receive', 'balance.read']);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleScope = (s: string) =>
    setScopes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Nome é obrigatório.'); return; }
    setLoading(true);
    setError(null);
    try {
      const result = await createAppFn({ data: { name, scopes: scopes as ('pix.receive' | 'pix.send' | 'balance.read' | 'transactions.read' | 'profile.read')[], webhookUrl: webhookUrl || undefined } });
      onCreated(result as { app: unknown; clientSecret: string; signingKey: string });
      setName(''); setScopes(['cashin', 'balance']); setWebhookUrl('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar aplicativo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Novo aplicativo</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium">Nome do aplicativo</label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Minha Loja" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">Permissões</label>
            <div className="space-y-2">
              {SCOPES.map(({ id, label }) => (
                <label key={id} className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={scopes.includes(id)}
                    onChange={() => toggleScope(id)}
                    className="h-4 w-4 rounded border-border"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Webhook URL <span className="text-foreground/40 font-normal">(opcional)</span>
            </label>
            <Input
              value={webhookUrl}
              onChange={e => setWebhookUrl(e.target.value)}
              placeholder="https://meusite.com/webhook"
              type="url"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={loading}>{loading ? 'Criando...' : 'Criar'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { useState } from 'react';
import { Check } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createAppFn } from '@/lib/api/apps.functions';
import { cn } from '@/lib/utils';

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
      { id: 'boleto.manage' as const, label: 'Gerar e cancelar boletos', description: 'Cria e cancela boletos bancários (carteira Asaas).', code: 'boleto.manage' },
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

type ScopeId = 'pix.receive' | 'pix.send' | 'boleto.manage' | 'balance.read' | 'transactions.read' | 'profile.read';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (result: { app: unknown; clientSecret: string; signingKey: string }) => void;
}

export function CreateAppDialog({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [useCase, setUseCase] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [scopes, setScopes] = useState<ScopeId[]>(['pix.receive', 'balance.read']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = SCOPE_CATEGORIES.reduce((acc, c) => acc + c.scopes.length, 0);

  const toggleScope = (s: ScopeId) =>
    setScopes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const reset = () => {
    setName(''); setDescription(''); setUseCase(''); setWebhookUrl('');
    setScopes(['pix.receive', 'balance.read']); setError(null);
  };

  const handleClose = () => { reset(); onClose(); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Nome é obrigatório.'); return; }
    setLoading(true);
    setError(null);
    try {
      const result = await createAppFn({
        data: {
          name,
          description: description || undefined,
          useCase: (useCase as typeof USE_CASES[number]['id']) || undefined,
          scopes,
          webhookUrl: webhookUrl || undefined,
        },
      });
      onCreated(result as { app: unknown; clientSecret: string; signingKey: string });
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar aplicativo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Novo aplicativo</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">

          <div>
            <label className="mb-1.5 block text-sm font-medium">Nome do aplicativo</label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Minha Loja" />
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
              {USE_CASES.map(u => (
                <option key={u.id} value={u.id}>{u.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium">
              URL do sistema <span className="text-foreground/40 font-normal">(opcional)</span>
            </label>
            <Input
              value={webhookUrl}
              onChange={e => setWebhookUrl(e.target.value)}
              placeholder="https://meusite.com/webhook"
              type="url"
            />
            <p className="mt-1 text-xs text-foreground/40">Receba notificações de eventos via webhook.</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-sm font-medium">Permissões iniciais</label>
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

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex gap-2 justify-end pt-1">
            <Button type="button" variant="ghost" onClick={handleClose}>Cancelar</Button>
            <Button type="submit" disabled={loading || scopes.length === 0}>
              {loading ? 'Criando...' : 'Criar aplicativo'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

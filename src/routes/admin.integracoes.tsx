import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { KeyRound } from 'lucide-react';
import {
  getProviderCredentialsFn,
  setProviderCredentialFn,
  clearProviderCredentialFn,
} from '@/lib/api/provider-credentials.functions';

export const Route = createFileRoute('/admin/integracoes')({
  head: () => ({ meta: [{ title: 'Admin — Integrações' }] }),
  component: Integracoes,
});

const PROVIDER_LABELS = { asaas: 'Asaas', ggpix: 'GGPix', didit: 'Didit (KYC)' } as const;
type Provider = keyof typeof PROVIDER_LABELS;

const FIELD_LABELS: Record<string, string> = {
  API_KEY: 'API Key',
  WEBHOOK_TOKEN: 'Webhook Token',
  WEBHOOK_BEARER_TOKEN: 'Webhook Bearer Token',
  WEBHOOK_HMAC_SECRET: 'Webhook HMAC Secret',
  WEBHOOK_SECRET: 'Webhook Secret',
  BASE_URL: 'Base URL',
};

function SourceBadge({ source }: { source: 'db' | 'env' | 'none' }) {
  if (source === 'db') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-1 text-xs font-semibold text-success">
        configurado (banco)
      </span>
    );
  }
  if (source === 'env') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
        variável de ambiente
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/15 px-2.5 py-1 text-xs font-semibold text-warning">
      não configurado
    </span>
  );
}

function Integracoes() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-provider-credentials'],
    queryFn: () => getProviderCredentialsFn(),
  });
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: (input: { provider: Provider; keyName: string; value: string }) =>
      setProviderCredentialFn({ data: input }),
    onSuccess: (_r, input) => {
      qc.invalidateQueries({ queryKey: ['admin-provider-credentials'] });
      setDrafts((d) => ({ ...d, [`${input.provider}.${input.keyName}`]: '' }));
      toast.success('Credencial atualizada.');
    },
    onError: () => toast.error('Não foi possível salvar a credencial.'),
  });

  const clear = useMutation({
    mutationFn: (input: { provider: Provider; keyName: string }) =>
      clearProviderCredentialFn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-provider-credentials'] });
      toast.success('Override removido — voltando a usar variável de ambiente.');
    },
    onError: () => toast.error('Não foi possível remover o override.'),
  });

  if (isLoading || !data) return <p className="text-sm text-muted-foreground">Carregando...</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Integrações</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Credenciais dos provedores externos (Asaas, GGPix, Didit). Um valor salvo aqui tem
          prioridade sobre a variável de ambiente correspondente — a chave completa nunca é
          mostrada de volta, só uma versão mascarada.
        </p>
      </div>

      {(Object.keys(PROVIDER_LABELS) as Provider[]).map((provider) => (
        <div key={provider} className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-lp-orange">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-foreground">{PROVIDER_LABELS[provider]}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Deixe o campo em branco pra não alterar o valor atual.
              </p>
            </div>
          </div>

          <div className="divide-y divide-border rounded-xl border border-border">
            {Object.entries(data[provider]).map(([keyName, info]) => {
              const draftKey = `${provider}.${keyName}`;
              const draftValue = drafts[draftKey] ?? '';
              return (
                <div key={keyName} className="space-y-2 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">
                      {FIELD_LABELS[keyName] ?? keyName}
                    </p>
                    <SourceBadge source={info.source} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {info.masked ?? 'nenhum valor resolvido (nem banco, nem variável de ambiente)'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      placeholder="Novo valor..."
                      value={draftValue}
                      onChange={(e) => setDrafts((d) => ({ ...d, [draftKey]: e.target.value }))}
                      className="h-10 min-w-[220px] flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                    />
                    <button
                      type="button"
                      disabled={!draftValue || save.isPending}
                      onClick={() => save.mutate({ provider, keyName, value: draftValue })}
                      className="rounded-xl border border-border px-4 py-2 text-sm font-medium disabled:opacity-40"
                    >
                      Salvar
                    </button>
                    {info.source === 'db' && (
                      <button
                        type="button"
                        disabled={clear.isPending}
                        onClick={() => clear.mutate({ provider, keyName })}
                        className="rounded-xl border border-destructive px-4 py-2 text-sm text-destructive disabled:opacity-40"
                      >
                        Remover override
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { KeyRound, FlaskConical } from 'lucide-react';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { Switch } from '@/components/ui/switch';
import {
  getProviderCredentialsFn,
  setProviderCredentialFn,
  clearProviderCredentialFn,
} from '@/lib/api/provider-credentials.functions';
import { getPlatformSettingsFn, setAsaasSandboxEnabledFn, setEfiSandboxEnabledFn } from '@/lib/api/admin-platform.functions';

export const Route = createFileRoute('/admin/integracoes')({
  head: () => ({ meta: [{ title: 'Admin — Integrações' }] }),
  component: Integracoes,
});

const PROVIDER_LABELS = { asaas: 'Asaas', ggpix: 'GGPix', onlyup: 'OnlyUp (Pix — carteira padrão)', didit: 'Didit (KYC)', imgbb: 'ImgBB (upload de imagens)', efi: 'Efí (chave PIX temporária)' } as const;
type Provider = keyof typeof PROVIDER_LABELS;

const FIELD_LABELS: Record<string, string> = {
  API_KEY: 'API Key',
  WEBHOOK_TOKEN: 'Webhook Token',
  WEBHOOK_BEARER_TOKEN: 'Webhook Bearer Token',
  WEBHOOK_HMAC_SECRET: 'Webhook HMAC Secret',
  WEBHOOK_SECRET: 'Webhook Secret',
  BASE_URL: 'Base URL',
  API_KEY_SANDBOX: 'API Key (sandbox)',
  BASE_URL_SANDBOX: 'Base URL (sandbox)',
  WEBHOOK_TOKEN_SANDBOX: 'Webhook Token (sandbox)',
  WEBHOOK_TOKEN_CRITICAL: 'Webhook Token (autorização crítica)',
  WEBHOOK_TOKEN_CRITICAL_SANDBOX: 'Webhook Token (autorização crítica, sandbox)',
  CLIENT_ID: 'Client ID',
  CLIENT_SECRET: 'Client Secret',
  CERT_BASE64: 'Certificado .p12 (base64)',
  CLIENT_ID_SANDBOX: 'Client ID (sandbox)',
  CLIENT_SECRET_SANDBOX: 'Client Secret (sandbox)',
  CERT_BASE64_SANDBOX: 'Certificado .p12 (base64, sandbox)',
  PAYER_KEY: 'Chave Pix pagadora (EVP própria)',
  PAYER_KEY_SANDBOX: 'Chave Pix pagadora (EVP própria, sandbox)',
  CASHIN_PFX_B64: 'Certificado cash-in .pfx (base64)',
  CASHIN_PFX_PASS: 'Senha do certificado cash-in',
  CASHIN_PIX_KEY: 'Chave Pix recebedora (cash-in)',
  ACCOUNTS_CLIENT_ID: 'Client ID — API Contas (cash-out)',
  ACCOUNTS_CLIENT_SECRET: 'Client Secret — API Contas (cash-out)',
  CASHOUT_PFX_B64: 'Certificado cash-out .pfx (base64)',
  CASHOUT_PFX_PASS: 'Senha do certificado cash-out',
  WEBHOOK_HEADER_NAME: 'Webhook — nome do header',
  WEBHOOK_HEADER_VALUE: 'Webhook — valor do header',
};

/** Certificados mTLS em base64 têm milhares de caracteres — num <input> de uma linha é
 *  impossível conferir o que foi colado. Mesma razão do CERT_BASE64 da Efí. */
const MULTILINE_FIELDS = new Set(['CERT_BASE64', 'CERT_BASE64_SANDBOX', 'CASHIN_PFX_B64', 'CASHOUT_PFX_B64']);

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
  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ['admin-platform-settings'],
    queryFn: () => getPlatformSettingsFn(),
  });
  const sandboxToggle = useMutation({
    mutationFn: (enabled: boolean) => setAsaasSandboxEnabledFn({ data: { enabled } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-platform-settings'] });
      toast.success('Ambiente Asaas atualizado.');
    },
    onError: () => toast.error('Não foi possível trocar o ambiente Asaas.'),
  });
  const efiSandboxToggle = useMutation({
    mutationFn: (enabled: boolean) => setEfiSandboxEnabledFn({ data: { enabled } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-platform-settings'] });
      toast.success('Ambiente Efí atualizado.');
    },
    onError: () => toast.error('Não foi possível trocar o ambiente Efí.'),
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
      <PageHeader title="Integrações" subtitle="Credenciais e configuração dos provedores externos." />
      <p className="-mt-4 text-sm text-muted-foreground">
        Credenciais dos provedores externos (Asaas, GGPix, OnlyUp, Didit, ImgBB, Efí). Um
        valor salvo aqui tem prioridade sobre a variável de ambiente correspondente — a chave
        completa nunca é mostrada de volta, só uma versão mascarada.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
      {(Object.keys(PROVIDER_LABELS) as Provider[]).map((provider) => (
        <div key={provider} className="space-y-3 rounded-3xl border border-border bg-card p-5">
          <div className="flex items-start justify-between gap-3">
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
          </div>

          {provider === 'asaas' && (
            <div
              className={`flex items-start justify-between gap-3 rounded-xl border p-4 ${
                settings?.asaasSandboxEnabled
                  ? 'border-warning/40 bg-warning/10'
                  : 'border-border bg-background/40'
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent text-lp-orange">
                  <FlaskConical className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-foreground">Modo sandbox</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {settings?.asaasSandboxEnabled
                      ? 'Ligado — TODO uso da Asaas (chave temporária, boletos, cobranças, customers) está saindo pelas credenciais de sandbox abaixo, não pelas de produção.'
                      : 'Desligado — usando as credenciais de produção. Ligue enquanto a conta real ainda não foi aprovada pela Asaas.'}
                  </p>
                </div>
              </div>
              <Switch
                checked={!!settings?.asaasSandboxEnabled}
                disabled={settingsLoading || sandboxToggle.isPending}
                onCheckedChange={(v) => sandboxToggle.mutate(v)}
              />
            </div>
          )}

          {provider === 'onlyup' && (
            <div className="rounded-xl border border-border bg-background/40 p-4 text-sm text-muted-foreground">
              <p className="font-semibold text-foreground">Duas credenciais distintas</p>
              <p className="mt-1">
                <strong>Cash-in</strong> (API QRCodes) e <strong>cash-out</strong> (API Contas)
                têm client_id/secret e certificado mTLS próprios — o de cash-in não autentica
                na API de Contas. Sem Client ID, Client Secret e certificado de cash-in a
                OnlyUp cai em <strong>modo mock</strong>, sem erro visível.
              </p>
            </div>
          )}

          {provider === 'efi' && (
            <div
              className={`flex items-start justify-between gap-3 rounded-xl border p-4 ${
                settings?.efiSandboxEnabled
                  ? 'border-warning/40 bg-warning/10'
                  : 'border-border bg-background/40'
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent text-lp-orange">
                  <FlaskConical className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-foreground">Modo sandbox</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {settings?.efiSandboxEnabled
                      ? 'Ligado — TODO uso da Efí (chave PIX temporária) sai pelas credenciais de sandbox abaixo (https://pix-h.api.efipay.com.br), não pelas de produção.'
                      : 'Desligado — usando as credenciais de produção (https://pix.api.efipay.com.br). Só desligue com credenciais de produção confirmadas.'}
                  </p>
                </div>
              </div>
              <Switch
                checked={!!settings?.efiSandboxEnabled}
                disabled={settingsLoading || efiSandboxToggle.isPending}
                onCheckedChange={(v) => efiSandboxToggle.mutate(v)}
              />
            </div>
          )}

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
                    {MULTILINE_FIELDS.has(keyName) ? (
                      <textarea
                        rows={4}
                        placeholder="Cole o certificado em base64..."
                        value={draftValue}
                        onChange={(e) => setDrafts((d) => ({ ...d, [draftKey]: e.target.value }))}
                        className="min-w-[220px] flex-1 resize-y break-all rounded-xl border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                      />
                    ) : (
                      <input
                        type="password"
                        placeholder="Novo valor..."
                        value={draftValue}
                        onChange={(e) => setDrafts((d) => ({ ...d, [draftKey]: e.target.value }))}
                        className="h-10 min-w-[220px] flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                      />
                    )}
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
    </div>
  );
}

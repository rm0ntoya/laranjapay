import { useMemo, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ShieldCheck, Mail, Wallet, KeyRound, Trash2, Wrench, Sparkles } from 'lucide-react';
import { getPlatformSettingsFn, setKycEnabledFn, setWalletSettingsFn, setTempPixKeyEnabledFn, setEfiPixKeyEnabledFn, setMaintenanceModeFn, sendKycFeeAnnouncementFn, setLovableSettingsFn } from '@/lib/api/admin-platform.functions';
import { getTempPixKeyPoolStatusFn, listTempPixKeysFn, deleteTempPixKeysFn, deleteAllTempPixKeysFn } from '@/lib/api/admin-temp-pix-key.functions';
import { getEfiPixKeyPoolStatusFn } from '@/lib/api/admin-efi-pix-key.functions';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/ui-pro/DataTable';
import type { WalletSettings } from '@/services/platform-settings';

const TEMP_PIX_KEY_STATUS_LABEL: Record<string, string> = {
  CREATING: 'Criando',
  ACTIVATING: 'Ativando',
  AVAILABLE: 'Disponíveis',
  ASSIGNED: 'Em uso',
  EXPIRING: 'Expirando',
  DELETION_REQUESTED: 'Excluindo',
  DELETED: 'Excluídas',
  RETIRED: 'Aposentadas',
  ERROR: 'Erro',
};

const TEMP_PIX_KEY_BADGE_VARIANT: Record<string, 'success' | 'warning' | 'destructive' | 'neutral' | 'outline' | 'secondary'> = {
  AVAILABLE: 'success',
  ASSIGNED: 'secondary',
  EXPIRING: 'warning',
  DELETION_REQUESTED: 'warning',
  ERROR: 'destructive',
  CREATING: 'neutral',
  ACTIVATING: 'neutral',
  DELETED: 'outline',
  RETIRED: 'outline',
};

export const Route = createFileRoute('/admin/configuracoes')({
  head: () => ({ meta: [{ title: 'Admin — Configurações' }] }),
  component: Configuracoes,
});

/** Card de configuração do Lovable Créditos Infinitos: taxa da plataforma (%) sobre cada
 *  venda de acesso por link, e a URL de download da extensão usada no painel/e-mail de entrega. */
function LovableConfigCard({
  settings,
  onSaved,
}: {
  settings: { feeBps: number; extensionUrl: string };
  onSaved: (patch: { feeBps: number; extensionUrl: string }) => void;
}) {
  const [feePercent, setFeePercent] = useState(String(settings.feeBps / 100));
  const [url, setUrl] = useState(settings.extensionUrl);

  const salvar = useMutation({
    mutationFn: () => {
      const feeBps = Math.round(Number(feePercent.replace(',', '.')) * 100);
      return setLovableSettingsFn({ data: { feeBps, extensionUrl: url } }).then((r) => ({ ...r, feeBps, extensionUrl: url }));
    },
    onSuccess: (r) => {
      onSaved({ feeBps: r.feeBps, extensionUrl: r.extensionUrl });
      toast.success('Configurações do Lovable salvas.');
    },
    onError: (e: Error) => toast.error(e.message || 'Não foi possível salvar as configurações.'),
  });

  return (
    <div className="space-y-3 rounded-3xl border border-border bg-card p-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-lp-orange">
          <Sparkles className="h-5 w-5" />
        </span>
        <div>
          <p className="font-semibold text-foreground">Créditos Infinitos Lovable</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Percentual retido pela plataforma em cada venda de acesso por link, e o link de
            download da extensão usado no painel e no e-mail de entrega.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm text-muted-foreground">
          Taxa da plataforma (%)
          <input
            value={feePercent}
            onChange={(e) => setFeePercent(e.target.value)}
            inputMode="decimal"
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
        <label className="text-sm text-muted-foreground sm:col-span-2">
          URL de download da extensão (https://)
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
      </div>

      <button
        onClick={() => salvar.mutate()}
        disabled={salvar.isPending}
        className="rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {salvar.isPending ? 'Salvando…' : 'Salvar'}
      </button>
    </div>
  );
}

function Configuracoes() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-platform-settings'], queryFn: () => getPlatformSettingsFn() });
  const { data: pool, isLoading: poolLoading } = useQuery({
    queryKey: ['admin-temp-pix-key-pool'],
    queryFn: () => getTempPixKeyPoolStatusFn(),
    refetchInterval: 30_000,
  });
  const { data: efiPool, isLoading: efiPoolLoading } = useQuery({
    queryKey: ['admin-efi-pix-key-pool'],
    queryFn: () => getEfiPixKeyPoolStatusFn(),
    refetchInterval: 30_000,
  });

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => setKycEnabledFn({ data: { enabled } }),
    onSuccess: (_r, enabled) => {
      qc.setQueryData(['admin-platform-settings'], (old: typeof data) => ({ ...old, kycEnabled: enabled }));
      toast.success(enabled ? 'Verificação de KYC ativada.' : 'Verificação de KYC desativada — novas contas são aprovadas automaticamente.');
    },
    onError: () => toast.error('Não foi possível atualizar a configuração.'),
  });

  const walletToggle = useMutation({
    mutationFn: (patch: Partial<WalletSettings>) => setWalletSettingsFn({ data: patch }),
    onSuccess: (_r, patch) => {
      qc.setQueryData(['admin-platform-settings'], (old: typeof data) =>
        old ? { ...old, wallets: { ...old.wallets, ...patch } } : old,
      );
      toast.success('Configuração de carteiras atualizada.');
    },
    onError: () => toast.error('Não foi possível atualizar a configuração.'),
  });

  const tempPixKeyToggle = useMutation({
    mutationFn: (enabled: boolean) => setTempPixKeyEnabledFn({ data: { enabled } }),
    onSuccess: (_r, enabled) => {
      qc.setQueryData(['admin-platform-settings'], (old: typeof data) => (old ? { ...old, tempPixKeyEnabled: enabled } : old));
      toast.success(enabled ? 'Chave Pix temporária ativada no banco.' : 'Chave Pix temporária desativada.');
    },
    onError: () => toast.error('Não foi possível atualizar a configuração.'),
  });

  const efiPixKeyToggle = useMutation({
    mutationFn: (enabled: boolean) => setEfiPixKeyEnabledFn({ data: { enabled } }),
    onSuccess: (_r, enabled) => {
      qc.setQueryData(['admin-platform-settings'], (old: typeof data) => (old ? { ...old, efiPixKeyEnabled: enabled } : old));
      toast.success(enabled ? 'Chave Pix temporária (Efí) ativada no banco.' : 'Chave Pix temporária (Efí) desativada.');
    },
    onError: () => toast.error('Não foi possível atualizar a configuração.'),
  });

  const maintenanceToggle = useMutation({
    mutationFn: (enabled: boolean) => setMaintenanceModeFn({ data: { enabled } }),
    onSuccess: (_r, enabled) => {
      qc.setQueryData(['admin-platform-settings'], (old: typeof data) => (old ? { ...old, maintenanceMode: enabled } : old));
      toast.success(enabled
        ? 'Modo manutenção ATIVADO — o site inteiro está fora do ar para os usuários.'
        : 'Modo manutenção desativado — o site voltou ao normal.');
    },
    onError: () => toast.error('Não foi possível atualizar o modo manutenção.'),
  });

  const announcement = useMutation({
    mutationFn: () => sendKycFeeAnnouncementFn(),
    onSuccess: (r) => toast.success(`Enviado para ${r.sent} de ${r.total} usuários${r.failed ? ` (${r.failed} falharam)` : ''}.`),
    onError: () => toast.error('Não foi possível enviar o comunicado.'),
  });

  const { data: tempPixKeys, isLoading: keysLoading } = useQuery({
    queryKey: ['admin-temp-pix-keys-list'],
    queryFn: () => listTempPixKeysFn(),
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const deletableKeys = (tempPixKeys ?? []).filter((k) => k.status !== 'DELETED' && k.status !== 'RETIRED');
  const allSelected = deletableKeys.length > 0 && selectedIds.length === deletableKeys.length;

  const tempPixKeyColumns: DataTableColumn<(typeof deletableKeys)[number]>[] = useMemo(() => [
    {
      id: 'select',
      header: (
        <input
          type="checkbox"
          checked={allSelected}
          onChange={(e) => setSelectedIds(e.target.checked ? deletableKeys.map((k) => k.id) : [])}
        />
      ),
      cell: (k) => (
        <input
          type="checkbox"
          checked={selectedIds.includes(k.id)}
          onChange={(e) =>
            setSelectedIds((prev) => (e.target.checked ? [...prev, k.id] : prev.filter((id) => id !== k.id)))
          }
        />
      ),
    },
    {
      id: 'chave',
      header: 'Chave',
      cell: (k) => (
        <span className="max-w-[220px] truncate font-mono text-xs text-foreground" title={k.pixKey ?? ''}>
          {k.pixKey ?? '—'}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (k) => (
        <Badge variant={TEMP_PIX_KEY_BADGE_VARIANT[k.status] ?? 'neutral'}>
          {TEMP_PIX_KEY_STATUS_LABEL[k.status] ?? k.status}
        </Badge>
      ),
    },
    {
      id: 'criada',
      header: 'Criada em',
      cell: (k) => new Date(k.createdAt).toLocaleString('pt-BR'),
      sortValue: (k) => new Date(k.createdAt),
      hideOnMobile: true,
    },
  ], [allSelected, deletableKeys, selectedIds]);

  const invalidateKeysViews = () => {
    qc.invalidateQueries({ queryKey: ['admin-temp-pix-keys-list'] });
    qc.invalidateQueries({ queryKey: ['admin-temp-pix-key-pool'] });
  };

  const deleteSelected = useMutation({
    mutationFn: () => deleteTempPixKeysFn({ data: { ids: selectedIds } }),
    onSuccess: (r) => {
      toast.success(`Exclusão solicitada: ${r.requested} chave(s)${r.failed ? `, ${r.failed} falharam` : ''}${r.skipped ? `, ${r.skipped} já excluídas` : ''}.`);
      setSelectedIds([]);
      invalidateKeysViews();
    },
    onError: () => toast.error('Não foi possível solicitar a exclusão das chaves selecionadas.'),
  });

  const deleteAll = useMutation({
    mutationFn: () => deleteAllTempPixKeysFn(),
    onSuccess: (r) => {
      toast.success(`Exclusão solicitada: ${r.requested} chave(s)${r.failed ? `, ${r.failed} falharam` : ''}.`);
      setSelectedIds([]);
      invalidateKeysViews();
    },
    onError: () => toast.error('Não foi possível solicitar a exclusão de todas as chaves.'),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Configurações" subtitle="Parâmetros globais da plataforma." />

      <div className={`flex items-start justify-between gap-4 rounded-3xl border p-5 transition-colors ${data?.maintenanceMode ? 'border-red-500/50 bg-red-500/5' : 'border-border bg-card'}`}>
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl ${data?.maintenanceMode ? 'bg-red-500/15 text-red-500' : 'bg-accent text-lp-orange'}`}>
            <Wrench className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold text-foreground">Modo manutenção (global)</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Ativado: <strong>qualquer pessoa</strong> que acessar o site vê uma tela de
              manutenção. Você (admin) continua com acesso normal a <code>/admin</code> e ao
              login para poder desligar. Use apenas durante manutenções reais.
            </p>
          </div>
        </div>
        <Switch
          checked={!!data?.maintenanceMode}
          disabled={isLoading || maintenanceToggle.isPending}
          onCheckedChange={(v) => maintenanceToggle.mutate(v)}
        />
      </div>

      <div className="flex items-start justify-between gap-4 rounded-3xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-lp-orange">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold text-foreground">Verificação de KYC (documentos)</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Desativada: contas novas são aprovadas automaticamente, sem exigir documento e selfie.
              Ativada: contas que ainda não completaram a verificação real voltam a ser bloqueadas
              para enviar/cobrar PIX até verificar.
            </p>
          </div>
        </div>
        <Switch
          checked={!!data?.kycEnabled}
          disabled={isLoading || toggle.isPending}
          onCheckedChange={(v) => toggle.mutate(v)}
        />
      </div>

      <div className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-lp-orange">
            <Wallet className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold text-foreground">Carteiras</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Ativa/desativa as carteiras de recebimento e envio disponíveis para os usuários.
            </p>
          </div>
        </div>

        <div className="divide-y divide-border rounded-xl border border-border">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <p className="text-sm font-medium text-foreground">Asaas (Principal)</p>
            <Switch
              checked={!!data?.wallets?.asaasEnabled}
              disabled={isLoading || walletToggle.isPending}
              onCheckedChange={(v) => walletToggle.mutate({ asaasEnabled: v })}
            />
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <p className="text-sm font-medium text-foreground">OnlyUp (Secundária)</p>
            <Switch
              checked={!!data?.wallets?.onlyupEnabled}
              disabled={isLoading || walletToggle.isPending}
              onCheckedChange={(v) => walletToggle.mutate({ onlyupEnabled: v })}
            />
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <p className="text-sm font-medium text-foreground">GGPix (Terciária)</p>
            <Switch
              checked={!!data?.wallets?.ggpixEnabled}
              disabled={isLoading || walletToggle.isPending}
              onCheckedChange={(v) => walletToggle.mutate({ ggpixEnabled: v })}
            />
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">Cliente Fixo (Asaas)</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Sem dados do pagador, a cobrança Asaas usa o próprio usuário como cliente.
                Desligado, os dados do pagador passam a ser obrigatórios.
              </p>
            </div>
            <Switch
              checked={!!data?.wallets?.asaasClienteFixoEnabled}
              disabled={isLoading || walletToggle.isPending}
              onCheckedChange={(v) => walletToggle.mutate({ asaasClienteFixoEnabled: v })}
            />
          </div>
        </div>
      </div>

      {data?.lovable && (
        <LovableConfigCard
          settings={data.lovable}
          onSaved={(patch) =>
            qc.setQueryData(['admin-platform-settings'], (old: typeof data) => (old ? { ...old, lovable: { ...old.lovable, ...patch } } : old))
          }
        />
      )}

      <div className="space-y-4 rounded-3xl border border-border bg-card p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-lp-orange">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-foreground">Chave Pix Temporária</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Libera o pool de chaves EVP temporárias da Asaas para recebimento sem verificação.
                Este toggle só tem efeito com a variável de ambiente <code className="rounded bg-muted px-1 py-0.5 text-xs">TEMP_PIX_KEY_ENABLED=true</code> também
                configurada no deploy (kill switch) — ligar aqui sem a env var não libera a feature para os usuários.
              </p>
            </div>
          </div>
          <Switch
            checked={!!data?.tempPixKeyEnabled}
            disabled={isLoading || tempPixKeyToggle.isPending}
            onCheckedChange={(v) => tempPixKeyToggle.mutate(v)}
          />
        </div>

        <div className="rounded-xl border border-border bg-background/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Visão do pool</p>
          {poolLoading ? (
            <p className="mt-2 text-sm text-muted-foreground">Carregando…</p>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-card px-3 py-2">
                  <p className="text-xs text-muted-foreground">Disponíveis agora</p>
                  <p className="text-xl font-bold text-foreground">{pool?.available ?? 0}</p>
                </div>
                <div className="rounded-lg border border-border bg-card px-3 py-2">
                  <p className="text-xs text-muted-foreground">Ocupadas (ciclo de vida ativo)</p>
                  <p className="text-xl font-bold text-foreground">{pool?.occupied ?? 0}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {Object.entries(pool?.byStatus ?? {})
                  .filter(([, n]) => n > 0)
                  .map(([status, n]) => (
                    <Badge key={status} variant={TEMP_PIX_KEY_BADGE_VARIANT[status] ?? 'neutral'}>
                      {(TEMP_PIX_KEY_STATUS_LABEL[status] ?? status)}: {n}
                    </Badge>
                  ))}
                {pool && Object.values(pool.byStatus).every((n) => n === 0) && (
                  <p className="text-sm text-muted-foreground">Nenhuma chave no pool ainda.</p>
                )}
              </div>

              <p className="mt-3 text-xs text-muted-foreground">
                Última tentativa de criação:{' '}
                {pool?.lastCreateAttemptAt
                  ? new Date(pool.lastCreateAttemptAt).toLocaleString('pt-BR')
                  : 'nunca'}
              </p>
            </>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-3xl border border-border bg-card p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-lp-orange">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-foreground">Chave Pix Temporária (Efí)</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Libera o pool de chaves EVP temporárias da Efí — sistema PARALELO ao pool
                Asaas acima, tabelas e ciclo de vida próprios. Este toggle só tem efeito com
                a variável de ambiente <code className="rounded bg-muted px-1 py-0.5 text-xs">EFI_PIX_KEY_ENABLED=true</code> também
                configurada no deploy (kill switch) — ligar aqui sem a env var não libera a feature para os usuários.
              </p>
            </div>
          </div>
          <Switch
            checked={!!data?.efiPixKeyEnabled}
            disabled={isLoading || efiPixKeyToggle.isPending}
            onCheckedChange={(v) => efiPixKeyToggle.mutate(v)}
          />
        </div>

        <div className="rounded-xl border border-border bg-background/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Visão do pool</p>
          {efiPoolLoading ? (
            <p className="mt-2 text-sm text-muted-foreground">Carregando…</p>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-card px-3 py-2">
                  <p className="text-xs text-muted-foreground">Disponíveis agora</p>
                  <p className="text-xl font-bold text-foreground">{efiPool?.available ?? 0}</p>
                </div>
                <div className="rounded-lg border border-border bg-card px-3 py-2">
                  <p className="text-xs text-muted-foreground">Ocupadas (ciclo de vida ativo)</p>
                  <p className="text-xl font-bold text-foreground">{efiPool?.occupied ?? 0}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {Object.entries(efiPool?.byStatus ?? {})
                  .filter(([, n]) => n > 0)
                  .map(([status, n]) => (
                    <Badge key={status} variant={TEMP_PIX_KEY_BADGE_VARIANT[status] ?? 'neutral'}>
                      {(TEMP_PIX_KEY_STATUS_LABEL[status] ?? status)}: {n}
                    </Badge>
                  ))}
                {efiPool && Object.values(efiPool.byStatus).every((n) => n === 0) && (
                  <p className="text-sm text-muted-foreground">Nenhuma chave no pool ainda.</p>
                )}
              </div>

              <p className="mt-3 text-xs text-muted-foreground">
                Última tentativa de criação:{' '}
                {efiPool?.lastCreateAttemptAt
                  ? new Date(efiPool.lastCreateAttemptAt).toLocaleString('pt-BR')
                  : 'nunca'}
              </p>
            </>
          )}
        </div>
      </div>

      <div className="space-y-3 rounded-3xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-lp-orange">
              <Trash2 className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-foreground">Deletar Chaves Pix Cadastradas</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Solicita exclusão na Asaas — mesmo processo do ciclo automático. Chaves já excluídas
                (Excluídas/Aposentadas) ficam de fora, mesmo que marcadas. Chave "Em uso" pode ser
                excluída aqui mesmo assim; é uma ação manual do admin, não o ciclo natural.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              onClick={() => selectedIds.length > 0 && deleteSelected.mutate()}
              disabled={selectedIds.length === 0 || deleteSelected.isPending || deleteAll.isPending}
              className="rounded-xl border border-border px-3.5 py-2 text-sm font-semibold text-foreground disabled:opacity-40"
            >
              {deleteSelected.isPending ? 'Excluindo…' : `Deletar selecionadas (${selectedIds.length})`}
            </button>
            <button
              onClick={() => {
                if (deletableKeys.length === 0) return;
                if (window.confirm(`Solicitar exclusão de TODAS as ${deletableKeys.length} chave(s) cadastradas? Não dá pra desfazer.`)) {
                  deleteAll.mutate();
                }
              }}
              disabled={deletableKeys.length === 0 || deleteSelected.isPending || deleteAll.isPending}
              className="rounded-xl bg-destructive px-3.5 py-2 text-sm font-semibold text-destructive-foreground disabled:opacity-40"
            >
              {deleteAll.isPending ? 'Excluindo…' : 'Deletar todas'}
            </button>
          </div>
        </div>

        {keysLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : (
          <DataTable
            data={deletableKeys}
            columns={tempPixKeyColumns}
            keyExtractor={(k) => k.id}
            isLoading={keysLoading}
            pageSize={10}
            emptyState={
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma chave pra excluir no momento.</p>
            }
          />
        )}
      </div>

      <div className="flex items-start justify-between gap-4 rounded-3xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-lp-orange">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold text-foreground">Comunicado: fim do KYC + taxa de R$ 0,50</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Envia email (identidade LaranjaPay) + notificação in-app para todos os usuários
              avisando que a verificação de documentos não é mais exigida, a taxa por transação
              agora é fixa em R$ 0,50 e que os 5 primeiros a movimentar R$ 1.000 ganham uma
              pulseira + garrafa exclusivas. Ação única — não é possível desfazer o envio.
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            if (window.confirm('Enviar este comunicado para TODOS os usuários agora? Não dá pra desfazer.')) {
              announcement.mutate();
            }
          }}
          disabled={announcement.isPending}
          className="shrink-0 rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {announcement.isPending ? 'Enviando…' : 'Enviar comunicado'}
        </button>
      </div>
    </div>
  );
}

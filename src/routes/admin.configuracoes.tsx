import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';
import { getPlatformSettingsFn, setKycEnabledFn } from '@/lib/api/admin-platform.functions';
import { Switch } from '@/components/ui/switch';

export const Route = createFileRoute('/admin/configuracoes')({
  head: () => ({ meta: [{ title: 'Admin — Configurações' }] }),
  component: Configuracoes,
});

function Configuracoes() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-platform-settings'], queryFn: () => getPlatformSettingsFn() });

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => setKycEnabledFn({ data: { enabled } }),
    onSuccess: (_r, enabled) => {
      qc.setQueryData(['admin-platform-settings'], { kycEnabled: enabled });
      toast.success(enabled ? 'Verificação de KYC ativada.' : 'Verificação de KYC desativada — novas contas são aprovadas automaticamente.');
    },
    onError: () => toast.error('Não foi possível atualizar a configuração.'),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Configurações da plataforma</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ajustes globais que afetam todos os usuários.</p>
      </div>

      <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-card p-5">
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
    </div>
  );
}

import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ShieldCheck, Mail } from 'lucide-react';
import { getPlatformSettingsFn, setKycEnabledFn, sendKycFeeAnnouncementFn } from '@/lib/api/admin-platform.functions';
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

  const announcement = useMutation({
    mutationFn: () => sendKycFeeAnnouncementFn(),
    onSuccess: (r) => toast.success(`Enviado para ${r.sent} de ${r.total} usuários${r.failed ? ` (${r.failed} falharam)` : ''}.`),
    onError: () => toast.error('Não foi possível enviar o comunicado.'),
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

      <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-card p-5">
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

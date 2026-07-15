import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { ShieldCheck, Smartphone, RefreshCcw } from "lucide-react";
import { getDashboardFn } from "@/lib/api/dashboard.functions";
import { listarVendedoresDestaquePublicoFn } from "@/lib/api/vendedores-destaque-public.functions";
import { listarLinksFn } from "@/lib/api/payment-link.functions";
import { statusSegurancaFn } from "@/lib/api/seguranca.functions";
import { PainelDataProvider, mapDashboardToPainelData } from "@/painel/painel-data";
import SaldoCard from "@/painel/components/SaldoCard";
import AcoesRapidas from "@/painel/components/AcoesRapidas";
import BannerAlerta from "@/painel/components/BannerAlerta";
import PrimeirosPassos from "@/painel/components/PrimeirosPassos";
import StatCards from "@/painel/components/StatCards";
import SaqueAutomatico from "@/painel/components/SaqueAutomatico";
import GraficoRecebimentos from "@/painel/components/GraficoRecebimentos";
import AtividadeRecente from "@/painel/components/AtividadeRecente";
import TopVendedores from "@/painel/components/TopVendedores";
import EliteBanner from "@/painel/components/EliteBanner";
import { SacarAgoraModal } from "@/components/app/TransferModals";
import { WebPushOptIn } from "@/components/app/WebPushOptIn";
import { SkeletonBlock, SkeletonCard, SkeletonText } from "@/components/ui-pro/SkeletonBlock";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: "Início — LaranjaPay" }] }),
  loader: async () => {
    const [dashboard, vendedores, links, seguranca] = await Promise.all([
      getDashboardFn(),
      listarVendedoresDestaquePublicoFn().catch(() => []),
      listarLinksFn().catch(() => []),
      statusSegurancaFn().catch(() => null),
    ]);
    return { dashboard, vendedores, links, seguranca };
  },
  component: Dashboard,
  pendingComponent: DashboardSkeleton,
  errorComponent: DashboardError,
});

function Dashboard() {
  const { dashboard, vendedores, links, seguranca } = Route.useLoaderData();
  const data = mapDashboardToPainelData(dashboard, vendedores, links, seguranca);
  const [sacarOpen, setSacarOpen] = useState(false);

  return (
    <PainelDataProvider value={data}>
      <div className="space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Painel</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Olá, {data.user.primeiroNome} 👋</h2>
        </div>

        {!data.contaVerificada && (
          <BannerAlerta
            icon={ShieldCheck}
            titulo="Verifique sua conta"
            texto="Confirme seus dados pra liberar saques sem limite."
            cta="Verificar"
          />
        )}

        <PrimeirosPassos />
        <SaldoCard />
        <AcoesRapidas
          onSacar={() => data.autoWithdrawRaw && setSacarOpen(true)}
          sacarDisabled={!data.autoWithdrawRaw}
        />
        <StatCards />
        <SaqueAutomatico />
        <GraficoRecebimentos />

        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <AtividadeRecente />
          <TopVendedores />
        </div>

        <EliteBanner />

        {!data.whatsappCadastrado && (
          <BannerAlerta
            icon={Smartphone}
            titulo="Conecte seu WhatsApp"
            texto="Cobre clientes e receba confirmações direto no WhatsApp."
            cta="Conectar"
          />
        )}
      </div>

      {data.autoWithdrawRaw && (
        <SacarAgoraModal open={sacarOpen} onClose={() => setSacarOpen(false)} autoWithdraw={data.autoWithdrawRaw} />
      )}
      <WebPushOptIn />
    </PainelDataProvider>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <SkeletonBlock variant="line" width={220} height="1.75rem" />
        <SkeletonBlock variant="line" width={160} height="0.875rem" />
      </div>

      <SkeletonBlock variant="rect" height={200} className="rounded-3xl" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkeletonBlock key={i} height={104} className="rounded-2xl" />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>

      <SkeletonBlock variant="rect" height={280} className="rounded-3xl" />

      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5">
        <SkeletonBlock variant="line" width="30%" height="1.25rem" className="mb-4" />
        <SkeletonText lines={5} />
      </div>
    </div>
  );
}

function DashboardError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-white/55">Não foi possível carregar o painel.</p>
      <button
        onClick={() => {
          router.invalidate();
          reset();
        }}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96]"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}

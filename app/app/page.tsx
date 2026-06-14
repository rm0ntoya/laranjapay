import StatsRow from '@/components/dashboard/stats-row';
import FluxoCard from '@/components/dashboard/fluxo-card';
import UltimasTransacoes from '@/components/dashboard/ultimas-transacoes';
import AcoesRapidas from '@/components/dashboard/acoes-rapidas';
import ContatosRecentes from '@/components/dashboard/contatos-recentes';
import AlertasWidget from '@/components/dashboard/alertas-widget';

export default function AppHome() {
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4 p-4 lg:space-y-6 lg:p-8">
      <StatsRow />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr] lg:gap-6">
        <div className="space-y-4 lg:space-y-6">
          <FluxoCard />
          <UltimasTransacoes />
        </div>
        <div className="space-y-4 lg:space-y-6">
          <AcoesRapidas />
          <ContatosRecentes />
          <AlertasWidget />
        </div>
      </div>
    </div>
  );
}

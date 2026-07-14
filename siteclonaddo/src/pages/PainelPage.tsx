import { ShieldCheck, Smartphone } from 'lucide-react'
import PainelShell from '../components/painel/PainelShell'
import SaldoCard from '../components/painel/SaldoCard'
import AcoesRapidas from '../components/painel/AcoesRapidas'
import BannerAlerta from '../components/painel/BannerAlerta'
import PrimeirosPassos from '../components/painel/PrimeirosPassos'
import StatCards from '../components/painel/StatCards'
import SaqueAutomatico from '../components/painel/SaqueAutomatico'
import GraficoRecebimentos from '../components/painel/GraficoRecebimentos'
import AtividadeRecente from '../components/painel/AtividadeRecente'
import TopVendedores from '../components/painel/TopVendedores'
import EliteBanner from '../components/painel/EliteBanner'
import { painelMock } from '../lib/painel-mock'

export default function PainelPage() {
  return (
    <PainelShell title="Início">
      <div className="space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Painel</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Olá, {painelMock.user.primeiroNome} 👋</h2>
        </div>

        <BannerAlerta
          icon={ShieldCheck}
          titulo="Verifique sua conta"
          texto="Confirme seus dados pra liberar saques sem limite."
          cta="Verificar"
        />

        <PrimeirosPassos />
        <SaldoCard />
        <AcoesRapidas />
        <StatCards />
        <SaqueAutomatico />
        <GraficoRecebimentos />

        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <AtividadeRecente />
          <TopVendedores />
        </div>

        <EliteBanner />

        <BannerAlerta
          icon={Smartphone}
          titulo="Conecte seu WhatsApp"
          texto="Cobre clientes e receba confirmações direto no WhatsApp."
          cta="Conectar"
        />
      </div>
    </PainelShell>
  )
}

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
import BorderGlow from '../components/reactbits/BorderGlow/BorderGlow'
import { painelMock } from '../lib/painel-mock'

// TESTE: glow de borda nos cards do painel — remover envolvendo de volta em <> </> se não ficar bom.
const glow = {
  glowColor: '24 100 55',
  backgroundColor: 'transparent',
  colors: ['#ff6a00', '#ff8a3d', '#ffb566'],
  glowRadius: 10,
  glowIntensity: 0.9,
  coneSpread: 12,
  edgeSensitivity: 70,
  fillOpacity: 0,
}

export default function PainelPage() {
  return (
    <PainelShell title="Início">
      <div className="space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Painel</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance">Olá, {painelMock.user.primeiroNome} 👋</h2>
        </div>

        <BorderGlow {...glow} borderRadius={20}>
          <BannerAlerta
            icon={ShieldCheck}
            titulo="Verifique sua conta"
            texto="Confirme seus dados pra liberar saques sem limite."
            cta="Verificar"
          />
        </BorderGlow>

        <BorderGlow {...glow} borderRadius={20}>
          <PrimeirosPassos />
        </BorderGlow>

        <BorderGlow {...glow} borderRadius={24}>
          <SaldoCard />
        </BorderGlow>

        <BorderGlow {...glow} borderRadius={20}>
          <AcoesRapidas />
        </BorderGlow>

        <BorderGlow {...glow} borderRadius={20}>
          <StatCards />
        </BorderGlow>

        <BorderGlow {...glow} borderRadius={20}>
          <SaqueAutomatico />
        </BorderGlow>

        <BorderGlow {...glow} borderRadius={20}>
          <GraficoRecebimentos />
        </BorderGlow>

        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <BorderGlow {...glow} borderRadius={20}>
            <AtividadeRecente />
          </BorderGlow>
          <BorderGlow {...glow} borderRadius={20}>
            <TopVendedores />
          </BorderGlow>
        </div>

        <BorderGlow {...glow} borderRadius={20}>
          <BannerAlerta
            icon={Smartphone}
            titulo="Conecte seu WhatsApp"
            texto="Cobre clientes e receba confirmações direto no WhatsApp."
            cta="Conectar"
          />
        </BorderGlow>
      </div>
    </PainelShell>
  )
}

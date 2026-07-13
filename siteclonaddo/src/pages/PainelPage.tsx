import PainelShell from '../components/painel/PainelShell'
import SaldoCard from '../components/painel/SaldoCard'

export default function PainelPage() {
  return (
    <PainelShell title="Início">
      <div className="space-y-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Painel</p>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight">Olá, {'Ruan'} 👋</h2>
        </div>
        <SaldoCard />
      </div>
    </PainelShell>
  )
}

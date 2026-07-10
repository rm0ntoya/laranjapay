/**
 * Stub temporário — substituído pela Task 11 (formulário completo de geração
 * de boleto). Mantém apenas a assinatura de props que a rota `/app/boletos`
 * (Task 10) e a Task 11 esperam.
 */
export function GerarBoleto({ onCreated }: { onCreated: () => void }) {
  void onCreated;
  return (
    <div className="rounded-3xl border border-border bg-card p-6 text-sm text-muted-foreground">
      Formulário de geração de boleto em breve (Task 11).
    </div>
  );
}

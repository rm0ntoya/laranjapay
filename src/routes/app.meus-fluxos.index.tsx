import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui/page-header";

export const Route = createFileRoute("/app/meus-fluxos/")({
  head: () => ({ meta: [{ title: "Meus Fluxos — LaranjaPay" }] }),
  component: () => (
    <div className="space-y-6">
      <PageHeader title="Meus Fluxos" subtitle="Crie funis de venda no Telegram." />
      <p className="text-sm text-muted-foreground">Em construção.</p>
    </div>
  ),
});

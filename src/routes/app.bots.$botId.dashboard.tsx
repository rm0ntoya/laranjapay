import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Users, Workflow, ShoppingBag, DollarSign } from "lucide-react";
import { dashboardBotFn } from "@/lib/api/flow.functions";
import { PageHeader } from "@/components/ui/page-header";

export const Route = createFileRoute("/app/bots/$botId/dashboard")({
  component: DashboardPage,
});

function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function DashboardPage() {
  const { botId } = Route.useParams();
  const { data, isLoading } = useQuery({
    queryKey: ["bot-dashboard", botId],
    queryFn: () => dashboardBotFn({ data: { botId } }),
  });
  if (isLoading || !data)
    return (
      <div className="flex justify-center p-10">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );

  const cards = [
    { label: "Leads", value: String(data.leads), icon: Users },
    { label: "Execuções", value: String(data.execucoes), icon: Workflow },
    { label: "Vendas pagas", value: String(data.vendas), icon: ShoppingBag },
    { label: "Receita", value: formatBRL(data.receitaCents), icon: DollarSign },
  ];
  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard do bot" subtitle="Visão geral de leads, execuções e vendas." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-white/[0.08] bg-black/40 p-5">
            <c.icon className="size-5 text-primary mb-2" />
            <p className="text-2xl font-semibold">{c.value}</p>
            <p className="text-sm text-white/50">{c.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

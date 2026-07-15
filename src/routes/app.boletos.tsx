import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { SegmentedControl } from "@/components/ui-pro/SegmentedControl";
import { listBoletosFn } from "@/lib/api/boleto.functions";
import { GerarBoleto } from "@/components/app/boletos/GerarBoleto";
import { ListaBoletos } from "@/components/app/boletos/ListaBoletos";

export const Route = createFileRoute("/app/boletos")({
  head: () => ({ meta: [{ title: "Boletos — LaranjaPay" }] }),
  component: Boletos,
});

function Boletos() {
  const { data, isLoading } = useQuery({
    queryKey: ["boletos", "todos"],
    queryFn: () => listBoletosFn({ data: { filtro: "todos" } }),
  });
  const [tab, setTab] = useState<"gerar" | "lista">("lista");

  // Primeira vez (nenhum boleto ainda): abre direto na aba de geração.
  useEffect(() => {
    if (!isLoading && data && data.items.length === 0) setTab("gerar");
  }, [isLoading, data]);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Boletos" subtitle="Gere e acompanhe suas cobranças por boleto." />

      <div className="mt-6">
        <SegmentedControl
          aria-label="Sub-aba de boletos"
          value={tab}
          onChange={setTab}
          options={[
            { value: "gerar", label: "Gerar" },
            { value: "lista", label: "Boletos" },
          ]}
        />
      </div>

      <div className="mt-6">
        {tab === "gerar" ? (
          <GerarBoleto onCreated={() => setTab("lista")} />
        ) : (
          <ListaBoletos onGerar={() => setTab("gerar")} />
        )}
      </div>
    </div>
  );
}

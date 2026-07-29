import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { DataTable, type DataTableColumn } from "@/components/ui-pro/DataTable";
import { EmptyState } from "@/components/ui-pro/EmptyState";
import { listarSaquesAdminFn, aprovarSaqueAdminFn, pagarSaqueAdminFn, recusarSaqueAdminFn } from "@/lib/api/admin-affiliates.functions";

export const Route = createFileRoute("/admin/afiliados/")({
  head: () => ({ meta: [{ title: "Admin — Afiliados" }] }),
  component: AdminAfiliados,
});

const brl = (c: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(c / 100);

const STATUS_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "solicitado", label: "Solicitado" },
  { value: "aprovado", label: "Aprovado" },
  { value: "pago", label: "Pago" },
  { value: "recusado", label: "Recusado" },
] as const;

const STATUS_COLOR: Record<string, string> = {
  solicitado: "text-warning",
  aprovado: "text-blue-600 dark:text-blue-400",
  pago: "text-success",
  recusado: "text-destructive",
};

type Saque = Awaited<ReturnType<typeof listarSaquesAdminFn>>[number];

function AdminAfiliados() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>("solicitado");
  const [recusandoId, setRecusandoId] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const { data: saques = [], isLoading } = useQuery({
    queryKey: ["admin-saques-afiliado", status],
    queryFn: () => listarSaquesAdminFn({ data: { status: (status || undefined) as "solicitado" | "aprovado" | "pago" | "recusado" | undefined } }),
  });

  const inval = () => qc.invalidateQueries({ queryKey: ["admin-saques-afiliado"] });

  const aprovar = useMutation({
    mutationFn: (withdrawalId: string) => aprovarSaqueAdminFn({ data: { withdrawalId } }),
    onSuccess: () => { toast.success("Saque aprovado"); inval(); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao aprovar"),
  });
  const pagar = useMutation({
    mutationFn: (withdrawalId: string) => pagarSaqueAdminFn({ data: { withdrawalId } }),
    onSuccess: () => { toast.success("Saque marcado como pago"); inval(); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao marcar pago"),
  });
  const recusar = useMutation({
    mutationFn: ({ withdrawalId, reason }: { withdrawalId: string; reason: string }) => recusarSaqueAdminFn({ data: { withdrawalId, reason } }),
    onSuccess: () => { toast.success("Saque recusado"); setRecusandoId(null); setReason(""); inval(); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao recusar"),
  });

  const columns: DataTableColumn<Saque>[] = useMemo(() => [
    {
      id: "afiliado",
      header: "Afiliado",
      cell: (s) => (
        <div>
          <p className="font-medium text-foreground">{s.affiliateCode}</p>
          <p className="text-xs text-muted-foreground">{s.userEmail}</p>
        </div>
      ),
    },
    { id: "valor", header: "Valor", cell: (s) => brl(s.amountCents), monetary: true, sortValue: (s) => s.amountCents },
    { id: "chave", header: "Chave PIX", cell: (s) => <span className="font-mono text-xs">{s.pixKey}</span> },
    {
      id: "status",
      header: "Status",
      cell: (s) => <span className={STATUS_COLOR[s.status] ?? ""}>{s.status}</span>,
    },
    {
      id: "data",
      header: "Solicitado em",
      cell: (s) => new Date(s.requestedAt).toLocaleString("pt-BR"),
      sortValue: (s) => new Date(s.requestedAt),
    },
    {
      id: "acoes",
      header: "",
      align: "right",
      hideOnMobile: false,
      cell: (s) =>
        recusandoId === s.id ? (
          <div className="flex items-center justify-end gap-2">
            <input
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Motivo da recusa"
              className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
            />
            <button
              disabled={!reason.trim() || recusar.isPending}
              onClick={() => recusar.mutate({ withdrawalId: s.id, reason: reason.trim() })}
              className="rounded-lg border border-destructive px-2 py-1 text-xs text-destructive"
            >
              Confirmar
            </button>
            <button onClick={() => { setRecusandoId(null); setReason(""); }} className="rounded-lg border border-border px-2 py-1 text-xs">
              Cancelar
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-2">
            {s.status === "solicitado" && (
              <>
                <button onClick={() => aprovar.mutate(s.id)} disabled={aprovar.isPending} className="rounded-lg border border-success px-2 py-1 text-xs text-success">Aprovar</button>
                <button onClick={() => setRecusandoId(s.id)} className="rounded-lg border border-destructive px-2 py-1 text-xs text-destructive">Recusar</button>
              </>
            )}
            {s.status === "aprovado" && (
              <button onClick={() => pagar.mutate(s.id)} disabled={pagar.isPending} className="rounded-lg border border-lp-orange px-2 py-1 text-xs text-lp-orange">Marcar pago</button>
            )}
          </div>
        ),
    },
  ], [recusandoId, reason, aprovar, pagar, recusar]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Afiliados"
        subtitle="Solicitações de saque de comissão."
        actions={<Link to="/admin/afiliados/contas" className="text-sm font-medium text-lp-orange hover:underline">Contas demo →</Link>}
      >
        <div className="flex gap-2">
          {STATUS_OPTIONS.map((o) => (
            <button
              key={o.value}
              onClick={() => setStatus(o.value)}
              className={`rounded-xl border px-3 py-1.5 text-sm ${status === o.value ? "border-lp-orange bg-lp-orange/10 text-lp-orange" : "border-border text-muted-foreground"}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </PageHeader>

      <DataTable
        data={saques}
        columns={columns}
        keyExtractor={(s) => s.id}
        isLoading={isLoading}
        pageSize={0}
        emptyState={<EmptyState variant="inbox" title="Nenhuma solicitação" description="Não há saques de afiliados pendentes neste filtro." />}
      />
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
  solicitado: "text-amber-600",
  aprovado: "text-blue-600",
  pago: "text-emerald-600",
  recusado: "text-destructive",
};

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

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-foreground">Saques de afiliados</h1>
        <Link to="/admin/afiliados/contas" className="text-sm font-medium text-lp-orange hover:underline">Contas demo →</Link>
      </div>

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

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-muted-foreground">
            <tr>
              <th className="p-3">Afiliado</th>
              <th className="p-3 text-right">Valor</th>
              <th className="p-3">Chave PIX</th>
              <th className="p-3">Status</th>
              <th className="p-3">Solicitado em</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {saques.map((s) => (
              <tr key={s.id} className="border-b border-border/50">
                <td className="p-3">
                  <p className="font-medium text-foreground">{s.affiliateCode}</p>
                  <p className="text-xs text-muted-foreground">{s.userEmail}</p>
                </td>
                <td className="p-3 text-right font-medium">{brl(s.amountCents)}</td>
                <td className="p-3 font-mono text-xs">{s.pixKey}</td>
                <td className="p-3"><span className={STATUS_COLOR[s.status] ?? ""}>{s.status}</span></td>
                <td className="p-3 text-muted-foreground">{new Date(s.requestedAt).toLocaleString("pt-BR")}</td>
                <td className="p-3 text-right">
                  {recusandoId === s.id ? (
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
                          <button onClick={() => aprovar.mutate(s.id)} disabled={aprovar.isPending} className="rounded-lg border border-emerald-600 px-2 py-1 text-xs text-emerald-600">Aprovar</button>
                          <button onClick={() => setRecusandoId(s.id)} className="rounded-lg border border-destructive px-2 py-1 text-xs text-destructive">Recusar</button>
                        </>
                      )}
                      {s.status === "aprovado" && (
                        <button onClick={() => pagar.mutate(s.id)} disabled={pagar.isPending} className="rounded-lg border border-lp-orange px-2 py-1 text-xs text-lp-orange">Marcar pago</button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isLoading && saques.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Nenhum saque encontrado.</p>}
      </div>
    </div>
  );
}

import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, Minus, Copy, Share2, Headset } from "lucide-react";
import { formatBRL, formatDate, formatTime } from "@/lib/mock-data";
import { StatusBadge } from "@/components/app/TransactionRow";
import { obterTransacaoFn } from "@/lib/api/extrato.functions";

export const Route = createFileRoute("/app/extrato/$id")({
  head: () => ({ meta: [{ title: "Detalhe da transação — LaranjaPay" }] }),
  loader: async ({ params }) => {
    const tx = await obterTransacaoFn({ data: { id: params.id } });
    if (!tx) throw notFound();
    return { tx };
  },
  component: ExtratoDetail,
  notFoundComponent: () => (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-muted-foreground">Transação não encontrada.</p>
      <Link to="/app/extrato" className="mt-3 inline-block text-sm font-medium text-ultra-blue hover:underline">
        Voltar ao extrato
      </Link>
    </div>
  ),
  errorComponent: () => (
    <div className="mx-auto max-w-md py-16 text-center text-sm text-muted-foreground">
      Não foi possível carregar a transação.
    </div>
  ),
});

function ExtratoDetail() {
  const { tx } = Route.useLoaderData();
  const tipoLabel = tx.tipo === "recebido" ? "Recebido" : tx.tipo === "enviado" ? "Enviado" : "Taxa";
  const sign = tx.tipo === "recebido" ? "+" : "−";
  const Icon = tx.tipo === "recebido" ? ArrowDownLeft : tx.tipo === "enviado" ? ArrowUpRight : Minus;
  const tint = tx.tipo === "recebido" ? "bg-success/15 text-success" : tx.tipo === "enviado" ? "bg-ultra-blue/15 text-ultra-blue-deep" : "bg-muted text-muted-foreground";

  const rows: [string, string | undefined][] = [
    ["Data e hora", `${formatDate(tx.data)} às ${formatTime(tx.data)}`],
    ["Tipo", tx.tipo === "taxa" ? "Taxa" : `PIX ${tipoLabel.toLowerCase()}`],
    ["Contraparte", tx.banco ? `${tx.contraparte} · ${tx.banco}` : tx.contraparte],
    ["Documento", tx.documento],
    ["ID da transação", tx.id],
    ["Descrição", tx.descricao],
  ];

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Link to="/app/extrato" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Link>

      <div className="rounded-3xl border border-border bg-card p-6">
        <div className="flex flex-col items-center gap-2 pb-5 text-center">
          <span className={`grid h-14 w-14 place-items-center rounded-full ${tint}`}>
            <Icon className="h-6 w-6" />
          </span>
          <p className="text-sm font-medium text-muted-foreground">{tipoLabel}</p>
          <p className="text-3xl font-bold tabular-nums text-foreground">{sign} {formatBRL(tx.valor)}</p>
          <StatusBadge status={tx.status} />
        </div>

        <div className="divide-y divide-border/70 border-t border-border">
          {rows.filter(([, v]) => v).map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 py-3">
              <span className="text-sm text-muted-foreground">{label}</span>
              <span className="flex items-center gap-1.5 text-right text-sm font-medium text-foreground">
                {value}
                {label === "ID da transação" && (
                  <button
                    onClick={() => { navigator.clipboard?.writeText(tx.id); toast.success("ID copiado!"); }}
                    aria-label="Copiar ID"
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>

        {tx.status === "falhou" && (
          <div className="mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            Motivo: saldo insuficiente no momento da transferência.
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2">
          <button
            onClick={() => toast.success("Comprovante gerado!")}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
          >
            <Share2 className="h-4 w-4" /> Compartilhar comprovante
          </button>
          {tx.status === "falhou" && (
            <Link to="/app/ajuda" className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">
              <Headset className="h-4 w-4" /> Falar com o suporte
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

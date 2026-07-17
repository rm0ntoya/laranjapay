import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, Minus, Copy, Check, Share2, Headset, RefreshCcw, TriangleAlert, Webhook } from "lucide-react";
import { formatBRL, formatDate, formatTime } from "@/lib/mock-data";
import { StatusBadge } from "@/components/app/TransactionRow";
import { obterTransacaoFn, reenviarWebhookFn } from "@/lib/api/extrato.functions";
import { cn } from "@/lib/utils";
import { SkeletonBlock, SkeletonText } from "@/components/ui-pro/SkeletonBlock";

export const Route = createFileRoute("/app/extrato/$id")({
  head: () => ({ meta: [{ title: "Detalhe da transação — LaranjaPay" }] }),
  loader: async ({ params }) => {
    const tx = await obterTransacaoFn({ data: { id: params.id } });
    if (!tx) throw notFound();
    return { tx };
  },
  component: ExtratoDetail,
  pendingComponent: ExtratoDetailSkeleton,
  notFoundComponent: () => (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-muted-foreground">Transação não encontrada.</p>
      <Link to="/app/extrato" className="mt-3 inline-block text-sm font-medium text-lp-orange hover:underline">
        Voltar ao extrato
      </Link>
    </div>
  ),
  errorComponent: ExtratoDetailError,
});

function ReenviarWebhookDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const reenviar = useMutation({
    mutationFn: () => reenviarWebhookFn({ data: { id } }),
    onSuccess: () => { toast.success("Webhook reenviado!"); onClose(); },
    onError: (err) => toast.error((err as { message?: string })?.message ?? "Não foi possível reenviar o webhook."),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-soft"
      >
        <div className="mb-3 flex items-center gap-2 text-destructive">
          <TriangleAlert className="h-5 w-5 shrink-0" />
          <p className="text-sm font-semibold">Cuidado ao reenviar</p>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          Isso reenvia a notificação dessa cobrança pro seu sistema. Se o seu integrador não checa
          duplicidade pelo <span className="font-medium text-foreground">ID da transação</span>, reenviar
          pode fazer ele creditar o valor de novo, gerando saldo duplicado do seu lado. Só use se tiver
          certeza de que o seu sistema trata isso corretamente.
        </p>
        <div className="flex gap-2">
          <button
            disabled={reenviar.isPending}
            onClick={() => reenviar.mutate()}
            className="flex-1 rounded-xl bg-destructive px-4 py-2.5 text-sm font-semibold text-destructive-foreground disabled:opacity-60"
          >
            {reenviar.isPending ? "Reenviando…" : "Reenviar mesmo assim"}
          </button>
          <button onClick={onClose} className="flex-1 rounded-xl border border-border px-4 py-2.5 text-sm font-medium">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}

function ExtratoDetail() {
  const { tx } = Route.useLoaderData();
  const [copied, setCopied] = useState(false);
  const [webhookDialogOpen, setWebhookDialogOpen] = useState(false);
  const tipoLabel = tx.tipo === "recebido" ? "Recebido" : tx.tipo === "enviado" ? "Enviado" : "Taxa";
  const sign = tx.tipo === "recebido" ? "+" : "−";
  const Icon = tx.tipo === "recebido" ? ArrowDownLeft : tx.tipo === "enviado" ? ArrowUpRight : Minus;
  const tint =
    tx.tipo === "recebido"
      ? "bg-success/15 text-success"
      : tx.tipo === "enviado"
        ? "bg-lp-orange/15 text-lp-orange-deep"
        : "bg-muted text-muted-foreground";
  const amountClass = tx.tipo === "recebido" ? "text-success" : "text-foreground";

  const temTaxa = tx.taxa != null && tx.taxa > 0;

  const rows: [string, string | undefined][] = [
    ["Data e hora", `${formatDate(tx.data)} às ${formatTime(tx.data)}`],
    ["Tipo", tx.tipo === "taxa" ? "Taxa" : `PIX ${tipoLabel.toLowerCase()}`],
    ["Contraparte", tx.banco ? `${tx.contraparte} · ${tx.banco}` : tx.contraparte],
    ["Documento", tx.documento],
    ["Descrição", tx.descricao],
    ...(temTaxa
      ? ([
          ["Valor bruto", formatBRL(tx.valorBruto ?? tx.valor)],
          ["Taxa", `− ${formatBRL(tx.taxa!)}`],
          ["Valor líquido", formatBRL(tx.valorLiquido ?? tx.valor)],
        ] as [string, string | undefined][])
      : []),
  ];

  const handleCopyId = () => {
    navigator.clipboard?.writeText(tx.id);
    setCopied(true);
    toast.success("ID copiado!");
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Link
        to="/app/extrato"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar ao extrato
      </Link>

      <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-soft">
        {/* Cabeçalho: valor e status em destaque */}
        <div className="flex flex-col items-center gap-2 px-6 pb-6 pt-7 text-center">
          <span className={cn("grid h-14 w-14 place-items-center rounded-full", tint)}>
            <Icon className="h-6 w-6" />
          </span>
          <p className="text-sm font-medium text-muted-foreground">{tipoLabel}</p>
          <p className={cn("text-3xl font-bold tabular-nums", amountClass)}>
            {sign} {formatBRL(tx.valor)}
          </p>
          <StatusBadge status={tx.status} />
        </div>

        {/* Recorte estilo "comprovante" separando o valor dos detalhes */}
        <div className="relative border-t border-dashed border-border">
          <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-background" aria-hidden="true" />
          <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-background" aria-hidden="true" />
        </div>

        {/* Detalhes da transação */}
        <div className="px-6 py-2">
          <p className="pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Detalhes da transação
          </p>
          <div className="divide-y divide-border/70">
            {rows
              .filter(([, v]) => v)
              .map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 py-3">
                  <span className="text-sm text-muted-foreground">{label}</span>
                  <span className="max-w-[65%] text-right text-sm font-medium text-foreground">{value}</span>
                </div>
              ))}
            <div className="flex items-center justify-between gap-4 py-3">
              <span className="text-sm text-muted-foreground">ID da transação</span>
              <button
                type="button"
                onClick={handleCopyId}
                className="flex min-w-0 items-center gap-1.5 rounded-md text-right text-sm font-medium text-foreground transition-colors hover:text-lp-orange"
                aria-label="Copiar ID da transação"
              >
                <span className="truncate font-mono text-xs sm:text-sm">{tx.id}</span>
                {copied ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-success" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                )}
              </button>
            </div>
          </div>
        </div>

        {tx.status === "falhou" && (
          <div className="mx-6 mb-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            Motivo: saldo insuficiente no momento da transferência.
          </div>
        )}

        {/* Ações */}
        <div className="flex flex-col gap-2 px-6 pb-6 pt-4">
          <button
            onClick={() => toast.success("Comprovante gerado!")}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.98]"
          >
            <Share2 className="h-4 w-4" /> Compartilhar comprovante
          </button>
          {tx.status === "falhou" && (
            <Link
              to="/app/ajuda"
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              <Headset className="h-4 w-4" /> Falar com o suporte
            </Link>
          )}
          {tx.geradaPorApi && tx.status === "concluido" && (
            <button
              onClick={() => setWebhookDialogOpen(true)}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              <Webhook className="h-4 w-4" /> Reenviar webhook
            </button>
          )}
        </div>
      </div>

      {webhookDialogOpen && <ReenviarWebhookDialog id={tx.id} onClose={() => setWebhookDialogOpen(false)} />}
    </div>
  );
}

function ExtratoDetailSkeleton() {
  return (
    <div className="mx-auto max-w-md space-y-4">
      <SkeletonBlock variant="line" width={140} height="0.875rem" />
      <div className="rounded-3xl border border-border bg-card p-6">
        <div className="flex flex-col items-center gap-3 pb-6">
          <SkeletonBlock variant="circle" width={56} height={56} />
          <SkeletonBlock variant="line" width={90} height="0.875rem" />
          <SkeletonBlock variant="line" width={160} height="2.25rem" />
          <SkeletonBlock variant="line" width={80} height="1.25rem" className="rounded-full" />
        </div>
        <div className="border-t border-border pt-4">
          <SkeletonText lines={5} />
        </div>
        <SkeletonBlock height={44} className="mt-6 rounded-xl" />
      </div>
    </div>
  );
}

function ExtratoDetailError() {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-muted-foreground">Não foi possível carregar a transação.</p>
      <button
        onClick={() => router.invalidate()}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-lp-orange-deep"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}

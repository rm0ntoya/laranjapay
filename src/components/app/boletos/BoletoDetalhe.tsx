import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import {
  Download,
  Copy,
  Mail,
  XCircle,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { formatBRL, formatDate, formatTime } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { getBoletoFn, cancelarBoletoFn, reenviarBoletoEmailFn } from "@/lib/api/boleto.functions";

type BoletoStatusDerivado = "a_vencer" | "vencendo" | "vencido" | "pago" | "cancelado";

const BADGE: Record<BoletoStatusDerivado, { label: string; cls: string }> = {
  a_vencer: { label: "Pendente", cls: "bg-muted text-muted-foreground" },
  vencendo: { label: "Vencendo", cls: "bg-amber-500/15 text-amber-600" },
  vencido: { label: "Vencido", cls: "bg-destructive/15 text-destructive" },
  pago: { label: "Pago", cls: "bg-success/15 text-success" },
  cancelado: { label: "Cancelado", cls: "bg-muted text-muted-foreground line-through" },
};

// Cancelamento só é permitido enquanto a cobrança ainda pode ser paga.
const CANCELABLE_STATUSES = new Set<BoletoStatusDerivado>(["a_vencer", "vencendo", "vencido"]);

/** Formata uma data-only ISO (YYYY-MM-DD) direto pelas partes da string — evita o
 *  bug clássico de `new Date('YYYY-MM-DD')` virar o dia anterior em fusos negativos. */
function formatDateBR(iso: string) {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

/** Máscara de CPF/CNPJ só pra exibição — mantém apenas os 2 últimos dígitos visíveis. */
function maskCpfCnpj(digits: string) {
  const d = digits.replace(/\D/g, "");
  const last2 = d.slice(-2);
  return d.length > 11 ? `**.***.***/****-${last2}` : `***.***.***-${last2}`;
}

export function BoletoDetalhe({ id, onClose }: { id: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data: boleto, isLoading } = useQuery({
    queryKey: ["boleto", id],
    queryFn: () => getBoletoFn({ data: { id: id! } }),
    enabled: !!id,
  });

  const reenviar = useMutation({
    mutationFn: () => reenviarBoletoEmailFn({ data: { id: id! } }),
    onSuccess: () => toast.success("Boleto reenviado por email"),
    onError: (err: unknown) =>
      toast.error((err as { message?: string })?.message ?? "Não foi possível reenviar o email."),
  });

  const cancelar = useMutation({
    mutationFn: () => cancelarBoletoFn({ data: { id: id! } }),
    onSuccess: () => {
      toast.success("Cobrança cancelada");
      qc.invalidateQueries({ queryKey: ["boletos"] });
      qc.invalidateQueries({ queryKey: ["boleto", id] });
      setConfirmingCancel(false);
    },
    onError: (err: unknown) => {
      toast.error(
        (err as { message?: string })?.message ?? "Não foi possível cancelar a cobrança.",
      );
      setConfirmingCancel(false);
    },
  });

  const handleCopyLinha = () => {
    if (!boleto?.identificationField) return;
    navigator.clipboard.writeText(boleto.identificationField);
    setCopied(true);
    toast.success("Linha digitável copiada");
    setTimeout(() => setCopied(false), 1800);
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setConfirmingCancel(false);
      onClose();
    }
  };

  const canCancel = !!boleto && CANCELABLE_STATUSES.has(boleto.status);

  return (
    <Sheet open={!!id} onOpenChange={handleOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Detalhe do boleto</SheetTitle>
          <SheetDescription className="sr-only">
            Dados da cobrança, ações e histórico de lembretes enviados ao pagador.
          </SheetDescription>
        </SheetHeader>

        {isLoading || !boleto ? (
          <div className="grid place-items-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="mt-4 space-y-6">
            {/* Cabeçalho */}
            <div className="rounded-2xl border border-border bg-muted/20 p-5 text-center">
              <p className="text-3xl font-bold tabular-nums text-foreground">
                {formatBRL(boleto.valorReais)}
              </p>
              <div className="mt-2 flex items-center justify-center gap-2">
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    BADGE[boleto.status].cls,
                  )}
                >
                  {BADGE[boleto.status].label}
                </span>
                <span className="text-xs text-muted-foreground">
                  vence {formatDateBR(boleto.dueDate)}
                </span>
              </div>
              {boleto.descricao && (
                <p className="mt-2 text-xs text-muted-foreground">{boleto.descricao}</p>
              )}
            </div>

            {/* Pagador */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Pagador
              </p>
              <div className="divide-y divide-border/70 rounded-2xl border border-border">
                <DetailRow label="Nome" value={boleto.payerName} />
                <DetailRow label="Documento" value={maskCpfCnpj(boleto.payerCpfCnpj)} />
                {boleto.payerEmail && <DetailRow label="Email" value={boleto.payerEmail} />}
              </div>
            </div>

            {/* Pago */}
            {boleto.status === "pago" && boleto.paidAt && (
              <div className="rounded-2xl border border-success/30 bg-success/5 p-4 text-sm">
                <p className="font-medium text-foreground">
                  Pago em {formatDate(boleto.paidAt)} às {formatTime(boleto.paidAt)}
                </p>
                <Link
                  to="/app/extrato"
                  className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-lp-orange hover:underline"
                >
                  Ver no extrato <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}

            {/* Ações */}
            <div className="space-y-2">
              {boleto.bankSlipUrl ? (
                <a
                  href={boleto.bankSlipUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
                >
                  <Download className="h-4 w-4" /> Baixar PDF
                </a>
              ) : (
                <span className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground opacity-60">
                  <Loader2 className="h-4 w-4 animate-spin" /> Gerando PDF…
                </span>
              )}

              <button
                type="button"
                onClick={handleCopyLinha}
                disabled={!boleto.identificationField}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50"
              >
                <Copy className="h-4 w-4" />
                {boleto.identificationField
                  ? copied
                    ? "Copiado!"
                    : "Copiar linha digitável"
                  : "Gerando linha digitável…"}
              </button>

              {boleto.payerEmail && (
                <button
                  type="button"
                  onClick={() => reenviar.mutate()}
                  disabled={reenviar.isPending}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-60"
                >
                  {reenviar.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  Reenviar por email
                </button>
              )}

              {canCancel &&
                (confirmingCancel ? (
                  <div className="space-y-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                      <p className="text-xs text-destructive">
                        Cancelar essa cobrança <strong>não pode ser desfeito</strong>. O boleto
                        deixa de ser válido para pagamento.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => cancelar.mutate()}
                        disabled={cancelar.isPending}
                        className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-destructive text-sm font-semibold text-destructive-foreground disabled:opacity-60"
                      >
                        {cancelar.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          "Confirmar cancelamento"
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingCancel(false)}
                        disabled={cancelar.isPending}
                        className="h-10 flex-1 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-muted"
                      >
                        Voltar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingCancel(true)}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-destructive/30 text-sm font-semibold text-destructive hover:bg-destructive/5"
                  >
                    <XCircle className="h-4 w-4" /> Cancelar cobrança
                  </button>
                ))}
            </div>

            {/* Timeline de lembretes */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Lembretes enviados
              </p>
              <div className="space-y-3 rounded-2xl border border-border p-4">
                <ReminderRow label="Antes do vencimento" at={boleto.reminders.before} />
                <ReminderRow label="No vencimento" at={boleto.reminders.due} />
                <ReminderRow label="Após o vencimento" at={boleto.reminders.overdue} />
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="max-w-[65%] truncate text-right font-medium text-foreground">{value}</span>
    </div>
  );
}

function ReminderRow({ label, at }: { label: string; at: string | null }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {at ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-success">
          <CheckCircle2 className="h-3.5 w-3.5" /> {formatDate(at)} {formatTime(at)}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </div>
  );
}

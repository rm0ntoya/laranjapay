import { ArrowDownLeft, ArrowUpRight, Minus } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { formatBRL, formatTime, type Transacao } from "@/lib/mock-data";

const statusLabel: Record<Transacao["status"], string> = {
  concluido: "Concluído",
  pendente: "Pendente",
  falhou: "Falhou",
};

const statusClass: Record<Transacao["status"], string> = {
  concluido: "bg-success/15 text-success",
  pendente: "bg-warning/20 text-warning-foreground",
  falhou: "bg-destructive/15 text-destructive",
};

export function TxIcon({ tipo }: { tipo: Transacao["tipo"] }) {
  if (tipo === "recebido")
    return (
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success/15 text-success">
        <ArrowDownLeft className="h-5 w-5" />
      </span>
    );
  if (tipo === "enviado")
    return (
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ultra-blue/15 text-ultra-blue-deep">
        <ArrowUpRight className="h-5 w-5" />
      </span>
    );
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
      <Minus className="h-5 w-5" />
    </span>
  );
}

export function StatusBadge({ status }: { status: Transacao["status"] }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", statusClass[status])}>
      {statusLabel[status]}
    </span>
  );
}

export function TransactionRow({ tx, showTime = true }: { tx: Transacao; showTime?: boolean }) {
  const sign = tx.tipo === "recebido" ? "+" : "−";
  const amountClass = tx.tipo === "recebido" ? "text-success" : "text-foreground";
  const tipoLabel = tx.tipo === "recebido" ? "Recebido" : tx.tipo === "enviado" ? "Enviado" : "Taxa";
  return (
    <Link
      to="/app/extrato/$id"
      params={{ id: tx.id }}
      className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-muted/60"
    >
      <TxIcon tipo={tx.tipo} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{tx.contraparte}</p>
        <p className="truncate text-xs text-muted-foreground">
          {tipoLabel}
          {tx.descricao ? ` · ${tx.descricao}` : ""}
          {showTime ? ` · ${formatTime(tx.data)}` : ""}
        </p>
      </div>
      <div className="text-right">
        <p className={cn("text-sm font-bold tabular-nums", amountClass)}>
          {sign} {formatBRL(tx.valor)}
        </p>
        {tx.status !== "concluido" && <StatusBadge status={tx.status} />}
      </div>
    </Link>
  );
}

import { j as jsxRuntimeExports } from "../_libs/react.mjs";
import { L as Link } from "../_libs/tanstack__react-router.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { b as formatTime, f as formatBRL } from "./mock-data-uL5CR85j.mjs";
import { h as ArrowDownLeft, i as ArrowUpRight, a5 as Minus } from "../_libs/lucide-react.mjs";
const statusLabel = {
  concluido: "Concluído",
  pendente: "Pendente",
  falhou: "Falhou"
};
const statusClass = {
  concluido: "bg-success/15 text-success",
  pendente: "bg-warning/20 text-warning-foreground",
  falhou: "bg-destructive/15 text-destructive"
};
function TxIcon({ tipo }) {
  if (tipo === "recebido")
    return /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success/15 text-success", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowDownLeft, { className: "h-5 w-5" }) });
  if (tipo === "enviado")
    return /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lp-orange/15 text-lp-orange-deep", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowUpRight, { className: "h-5 w-5" }) });
  return /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Minus, { className: "h-5 w-5" }) });
}
function StatusBadge({ status }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", statusClass[status]), children: statusLabel[status] });
}
function TransactionRow({ tx, showTime = true }) {
  const sign = tx.tipo === "recebido" ? "+" : "−";
  const amountClass = tx.tipo === "recebido" ? "text-success" : "text-foreground";
  const tipoLabel = tx.tipo === "recebido" ? "Recebido" : tx.tipo === "enviado" ? "Enviado" : "Taxa";
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(
    Link,
    {
      to: "/app/extrato/$id",
      params: { id: tx.id },
      className: "flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-muted/60",
      children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(TxIcon, { tipo: tx.tipo }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "truncate text-sm font-semibold text-foreground", children: tx.contraparte }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "truncate text-xs text-muted-foreground", children: [
            tipoLabel,
            tx.descricao ? ` · ${tx.descricao}` : "",
            showTime ? ` · ${formatTime(tx.data)}` : ""
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-right", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: cn("text-sm font-bold tabular-nums", amountClass), children: [
            sign,
            " ",
            formatBRL(tx.valor)
          ] }),
          tx.status !== "concluido" && /* @__PURE__ */ jsxRuntimeExports.jsx(StatusBadge, { status: tx.status })
        ] })
      ]
    }
  );
}
export {
  StatusBadge as S,
  TransactionRow as T
};

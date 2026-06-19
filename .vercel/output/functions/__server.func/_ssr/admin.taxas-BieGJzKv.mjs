import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { a as useQuery, b as useMutation } from "../_libs/tanstack__react-query.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import { g as getTaxasFn, s as setTaxaGlobalFn } from "./admin-taxas.functions-DrVl_GvN.mjs";
import "../_libs/seroval.mjs";
import "../_libs/tanstack__query-core.mjs";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "./admin.functions-lx9n4r-1.mjs";
import "./server-BxFQHpYz.mjs";
import "node:async_hooks";
import "../_libs/h3-v2.mjs";
import "../_libs/rou3.mjs";
import "../_libs/srvx.mjs";
import "node:stream";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "../_libs/tanstack__react-router.mjs";
import "../_libs/isbot.mjs";
import "../_libs/zod.mjs";
function Campo({
  label,
  value,
  onChange
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "block text-sm", children: [
    label,
    /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value, onChange: (e) => onChange(e.target.value), inputMode: "decimal", className: "mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" })
  ] });
}
function Taxas() {
  const {
    data
  } = useQuery({
    queryKey: ["admin-taxas"],
    queryFn: () => getTaxasFn()
  });
  const [ciP, setCiP] = reactExports.useState("");
  const [ciF, setCiF] = reactExports.useState("");
  const [coP, setCoP] = reactExports.useState("");
  const [coF, setCoF] = reactExports.useState("");
  reactExports.useEffect(() => {
    if (!data) return;
    setCiP(String(data.global.cashIn.percentBps / 100));
    setCiF(String(data.global.cashIn.fixedCents / 100));
    setCoP(String(data.global.cashOut.percentBps / 100));
    setCoF(String(data.global.cashOut.fixedCents / 100));
  }, [data]);
  const salvar = useMutation({
    mutationFn: () => setTaxaGlobalFn({
      data: {
        cashIn: {
          percentBps: Math.round(parseFloat(ciP.replace(",", ".")) * 100),
          fixedCents: Math.round(parseFloat(ciF.replace(",", ".")) * 100)
        },
        cashOut: {
          percentBps: Math.round(parseFloat(coP.replace(",", ".")) * 100),
          fixedCents: Math.round(parseFloat(coF.replace(",", ".")) * 100)
        }
      }
    }),
    onSuccess: () => toast.success("Taxas atualizadas"),
    onError: (e) => toast.error(e?.message ?? "Falha")
  });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "max-w-lg space-y-5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-xl font-bold text-foreground", children: "Taxas globais" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4 rounded-2xl border border-border bg-card p-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-semibold text-foreground", children: "Recebimento (cash-in)" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-2 gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Campo, { label: "Percentual (%)", value: ciP, onChange: setCiP }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Campo, { label: "Fixo (R$)", value: ciF, onChange: setCiF })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-semibold text-foreground", children: "Envio (cash-out)" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-2 gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Campo, { label: "Percentual (%)", value: coP, onChange: setCoP }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Campo, { label: "Fixo (R$)", value: coF, onChange: setCoF })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => salvar.mutate(), disabled: salvar.isPending, className: "rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60", children: salvar.isPending ? "Salvando..." : "Salvar taxas" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-muted-foreground", children: "Override por usuário fica na tela de cada usuário." })
  ] });
}
export {
  Taxas as component
};

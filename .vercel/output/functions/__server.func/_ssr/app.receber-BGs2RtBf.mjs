import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { L as Link } from "../_libs/tanstack__react-router.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import { Q as QRCode } from "../_libs/qrcode.mjs";
import { f as formatBRL } from "./mock-data-uL5CR85j.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { c as criarCobrancaFn } from "./cobranca.functions-BhXbMB_Z.mjs";
import "../_libs/seroval.mjs";
import { w as CircleCheck, x as Copy, v as LoaderCircle, Q as QrCode } from "../_libs/lucide-react.mjs";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "node:stream";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "../_libs/isbot.mjs";
import "../_libs/dijkstrajs.mjs";
import "fs";
import "../_libs/pngjs.mjs";
import "zlib";
import "buffer";
import "assert";
import "../_libs/clsx.mjs";
import "../_libs/tailwind-merge.mjs";
import "./admin.functions-lx9n4r-1.mjs";
import "./server-BxFQHpYz.mjs";
import "node:async_hooks";
import "../_libs/h3-v2.mjs";
import "../_libs/rou3.mjs";
import "../_libs/srvx.mjs";
import "../_libs/zod.mjs";
import "./auth-middleware-U326-Phe.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
function PseudoQR({
  seed
}) {
  const size = 21;
  const cells = [];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = h * 31 + seed.charCodeAt(i) >>> 0;
  for (let i = 0; i < size * size; i++) {
    h = h * 1103515245 + 12345 & 2147483647;
    cells.push((h >> 8) % 2 === 0);
  }
  const isFinder = (r, c) => r < 7 && c < 7 || r < 7 && c >= size - 7 || r >= size - 7 && c < 7;
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-2xl border border-border bg-white p-4", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid gap-px", style: {
    gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
    width: 220,
    height: 220
  }, children: cells.map((on, i) => {
    const r = Math.floor(i / size);
    const c = i % size;
    const finder = isFinder(r, c);
    return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn("h-full w-full", finder ? "bg-[#0f2a23]" : on ? "bg-[#0f3b30]" : "bg-transparent") }, i);
  }) }) });
}
function Receber() {
  const [step, setStep] = reactExports.useState("form");
  const [valor, setValor] = reactExports.useState("");
  const [descricao, setDescricao] = reactExports.useState("");
  const [loading, setLoading] = reactExports.useState(false);
  const [error, setError] = reactExports.useState("");
  const [paid, setPaid] = reactExports.useState(false);
  const [qrCode, setQrCode] = reactExports.useState("");
  const [qrImage, setQrImage] = reactExports.useState("");
  const numericValor = Number(valor.replace(/\D/g, "")) / 100;
  const handleValorChange = (raw) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "");
  };
  const gerar = async () => {
    if (numericValor < 0.01) {
      setError("Informe um valor válido.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const cobranca = await criarCobrancaFn({
        data: {
          valorReais: numericValor,
          descricao: descricao || void 0
        }
      });
      setQrCode(cobranca.qrCode ?? "");
      setStep("charge");
    } catch {
      setError("Não foi possível gerar a cobrança. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };
  reactExports.useEffect(() => {
    if (!qrCode) {
      setQrImage("");
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(qrCode, {
      margin: 1,
      width: 220
    }).then((url) => {
      if (!cancelled) setQrImage(url);
    }).catch(() => {
      if (!cancelled) setQrImage("");
    });
    return () => {
      cancelled = true;
    };
  }, [qrCode]);
  if (step === "charge") {
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-md space-y-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-3xl border border-border bg-card p-6 text-center", children: paid ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3 py-6", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "mx-auto h-14 w-14 text-success" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-xl font-bold text-foreground", children: "Pagamento recebido!" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-sm text-muted-foreground", children: [
          "Você recebeu ",
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold text-foreground", children: formatBRL(numericValor) }),
          "."
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { to: "/app", className: "mt-2 inline-flex h-11 items-center justify-center rounded-xl bg-gradient-brand px-6 text-sm font-semibold text-primary-foreground", children: "Voltar ao início" })
      ] }) : /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Valor a receber" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-3xl font-bold tabular-nums text-foreground", children: formatBRL(numericValor) }),
        descricao && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-sm text-muted-foreground", children: descricao }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-5 flex justify-center", children: qrImage ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-2xl border border-border bg-white p-4", children: /* @__PURE__ */ jsxRuntimeExports.jsx("img", { src: qrImage, alt: "QR Code PIX", width: 220, height: 220 }) }) : /* @__PURE__ */ jsxRuntimeExports.jsx(PseudoQR, { seed: qrCode || "laranajapay" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-5 text-left", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-1.5 text-sm font-medium text-foreground", children: "Código copia e cola" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-stretch gap-2", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "min-w-0 flex-1 truncate rounded-xl border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground", children: qrCode }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => {
              navigator.clipboard?.writeText(qrCode);
              toast.success("Código copiado!");
            }, className: "inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(Copy, { className: "h-4 w-4" }),
              " Copiar"
            ] })
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-5 flex items-center justify-center gap-2 rounded-xl bg-warning/15 py-2.5 text-sm font-medium text-warning-foreground", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin motion-reduce:animate-none" }),
          " Aguardando pagamento"
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setPaid(true), className: "mt-3 text-xs font-medium text-lp-orange hover:underline", children: "(Simular pagamento recebido)" })
      ] }) }),
      !paid && /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => setStep("form"), className: "mx-auto block text-sm font-medium text-muted-foreground hover:text-foreground", children: "Cancelar cobrança" })
    ] });
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mx-auto max-w-md", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-3xl border border-border bg-card p-6", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-5 flex items-center gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-11 w-11 place-items-center rounded-xl bg-success/15 text-success", children: /* @__PURE__ */ jsxRuntimeExports.jsx(QrCode, { className: "h-5 w-5" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-lg font-semibold text-foreground", children: "Receber via PIX" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Valor" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground", children: "R$" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("input", { inputMode: "numeric", value: valor, onChange: (e) => handleValorChange(e.target.value), placeholder: "0,00", className: "h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" })
    ] }),
    error && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { role: "alert", className: "mt-1.5 text-sm text-destructive", children: error }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 mt-4 block text-sm font-medium text-foreground", children: "Descrição" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: descricao, onChange: (e) => setDescricao(e.target.value), placeholder: "Ex.: Pedido #123", className: "h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs text-muted-foreground", children: "Opcional — ajuda você a identificar esse recebimento depois." }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: gerar, disabled: loading, className: "mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:opacity-70", children: loading ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : "Gerar cobrança" })
  ] }) });
}
export {
  Receber as component
};

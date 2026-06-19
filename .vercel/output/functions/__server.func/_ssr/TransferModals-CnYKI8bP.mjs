import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { r as reactDomExports } from "../_libs/react-dom.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import { Q as QRCode } from "../_libs/qrcode.mjs";
import { f as formatBRL } from "./mock-data-uL5CR85j.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { g as getCobrancaStatusFn, c as criarCobrancaFn } from "./cobranca.functions-BhXbMB_Z.mjs";
import { c as criarEnvioFn } from "./envio.functions-D_wH4tDm.mjs";
import { j as jspdf_node_minExports } from "../_libs/jspdf.mjs";
import { l as laranjaPayLogo } from "./laranajapay-logo-DLGNw_6s.mjs";
import { i as ArrowUpRight, S as ShieldCheck, v as LoaderCircle, w as CircleCheck, D as Download, h as ArrowDownLeft, x as Copy, y as ChevronLeft, X } from "../_libs/lucide-react.mjs";
function detectPixKeyType(raw) {
  const key = raw.trim();
  if (key.includes("@")) return "email";
  const digits = key.replace(/\D/g, "");
  if (/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(key)) return "random";
  if (key.startsWith("+") || /^55\d{10,11}$/.test(digits)) return "phone";
  if (digits.length === 11 && (key.startsWith("(") || /^\d{2}9/.test(digits))) return "phone";
  if (digits.length === 14) return "cnpj";
  if (digits.length === 11) return "cpf";
  if (digits.length === 10) return "phone";
  return "random";
}
function pixKeyTypeLabel(t) {
  return { cpf: "CPF", cnpj: "CNPJ", email: "E-mail", phone: "Telefone", random: "Chave aleatória" }[t];
}
const brl = (v) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const dataHora = (d) => new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit"
}).format(d);
async function carregarLogo() {
  const res = await fetch(laranjaPayLogo);
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}
async function gerarComprovantePdf(d) {
  const doc = new jspdf_node_minExports.jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const green = [15, 59, 48];
  const muted = [110, 120, 118];
  let y = 22;
  try {
    const logo = await carregarLogo();
    const img = new Image();
    img.src = logo;
    await new Promise((r) => img.onload = r);
    const lw = 34;
    const lh = img.height / img.width * lw;
    doc.addImage(logo, "PNG", (W - lw) / 2, y, lw, lh);
    y += lh + 8;
  } catch {
    doc.setFontSize(22).setTextColor(...green).setFont("helvetica", "bold");
    doc.text("LaranjaPay", W / 2, y, { align: "center" });
    y += 10;
  }
  doc.setFont("helvetica", "bold").setFontSize(15).setTextColor(...green);
  doc.text("Comprovante de transferência PIX", W / 2, y, { align: "center" });
  y += 7;
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...muted);
  doc.text(dataHora(d.data), W / 2, y, { align: "center" });
  y += 10;
  doc.setDrawColor(225, 230, 228).line(20, y, W - 20, y);
  y += 12;
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...muted);
  doc.text("Valor enviado", W / 2, y, { align: "center" });
  y += 8;
  doc.setFont("helvetica", "bold").setFontSize(22).setTextColor(20, 20, 20);
  doc.text(brl(d.valor), W / 2, y, { align: "center" });
  y += 12;
  doc.setDrawColor(225, 230, 228).line(20, y, W - 20, y);
  y += 14;
  const linha = (rotulo, valor) => {
    doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...muted);
    doc.text(rotulo, 22, y);
    doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(30, 30, 30);
    doc.text(valor, W - 22, y, { align: "right" });
    y += 9;
  };
  linha("Destinatário", d.destinatario);
  linha("Chave PIX", d.chave);
  linha("Tipo de chave", d.tipoChave);
  linha("Taxa", brl(d.taxa));
  linha("Total debitado", brl(d.valor + d.taxa));
  linha("Status", d.status);
  linha("ID da transação", d.transacaoId);
  y += 6;
  doc.setDrawColor(225, 230, 228).line(20, y, W - 20, y);
  y += 8;
  doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...muted);
  doc.text(
    "Comprovante gerado por LaranjaPay. Guarde para sua segurança.",
    W / 2,
    y,
    { align: "center" }
  );
  doc.save(`comprovante-ultrapay-${d.transacaoId.slice(0, 8)}.pdf`);
}
const TransferContext = reactExports.createContext(null);
function useTransfer() {
  const ctx = reactExports.useContext(TransferContext);
  if (!ctx) throw new Error("useTransfer must be used within TransferProvider");
  return ctx;
}
const FEE = 1.99;
const PRESETS = [20, 50, 100, 200, 500];
function Modal({
  open,
  onClose,
  children
}) {
  const [mounted, setMounted] = reactExports.useState(false);
  reactExports.useEffect(() => setMounted(true), []);
  reactExports.useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!mounted || !open) return null;
  return reactDomExports.createPortal(
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        "div",
        {
          className: "absolute inset-0 bg-foreground/50 backdrop-blur-sm animate-in fade-in",
          onClick: onClose
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "relative w-full max-w-md animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "max-h-[90dvh] overflow-y-auto rounded-t-3xl border border-border bg-card p-6 shadow-elevated sm:rounded-3xl", children }) })
    ] }),
    document.body
  );
}
function ModalHeader({
  icon,
  title,
  subtitle,
  onBack,
  onClose,
  tint
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-5 flex items-center gap-3", children: [
    onBack ? /* @__PURE__ */ jsxRuntimeExports.jsx(
      "button",
      {
        onClick: onBack,
        "aria-label": "Voltar",
        className: "grid h-9 w-9 place-items-center rounded-lg text-foreground hover:bg-muted",
        children: /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronLeft, { className: "h-5 w-5" })
      }
    ) : /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("grid h-11 w-11 place-items-center rounded-xl", tint), children: icon }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex-1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-lg font-semibold text-foreground", children: title }),
      subtitle && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-muted-foreground", children: subtitle })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      "button",
      {
        onClick: onClose,
        "aria-label": "Fechar",
        className: "grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground",
        children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { className: "h-5 w-5" })
      }
    )
  ] });
}
function SuccessAnim({
  title,
  description,
  onClose
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "py-4 text-center", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative mx-auto grid h-24 w-24 place-items-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "absolute inset-0 rounded-full bg-success/20 animate-ping-slow" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "absolute inset-2 rounded-full bg-success/15" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "relative h-16 w-16 text-success animate-pop" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mt-4 text-xl font-bold text-foreground", children: title }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-sm text-muted-foreground", children: description }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      "button",
      {
        onClick: onClose,
        className: "mt-6 h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground",
        children: "Concluir"
      }
    )
  ] });
}
function inputCls() {
  return "h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40";
}
const STATUS_ENVIO = {
  completed: "Concluído",
  processing: "Em processamento",
  pending: "Pendente"
};
function SendModal({ open, onClose }) {
  const [step, setStep] = reactExports.useState("form");
  const [valor, setValor] = reactExports.useState(100);
  const [custom, setCustom] = reactExports.useState("");
  const [nome, setNome] = reactExports.useState("");
  const [chave, setChave] = reactExports.useState("");
  const [pin, setPin] = reactExports.useState("");
  const [error, setError] = reactExports.useState("");
  const [resultado, setResultado] = reactExports.useState(null);
  const [baixando, setBaixando] = reactExports.useState(false);
  const idempRef = reactExports.useRef(null);
  const tipoChave = chave.trim() ? detectPixKeyType(chave) : "random";
  const reset = reactExports.useCallback(() => {
    setStep("form");
    setValor(100);
    setCustom("");
    setNome("");
    setChave("");
    setPin("");
    setError("");
    setResultado(null);
    setBaixando(false);
    idempRef.current = null;
  }, []);
  const close = reactExports.useCallback(() => {
    onClose();
    setTimeout(reset, 200);
  }, [onClose, reset]);
  const total = valor + FEE;
  const handleCustom = (raw) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setCustom(digits);
    if (digits) setValor(Number(digits) / 100);
  };
  const confirmar = async () => {
    if (pin.length !== 6) {
      setError("Informe a chave de segurança de 6 dígitos.");
      return;
    }
    if (!idempRef.current) idempRef.current = crypto.randomUUID();
    setError("");
    setStep("loading");
    try {
      const r = await criarEnvioFn({
        data: {
          valorReais: valor,
          pixKey: chave.trim(),
          pixKeyType: tipoChave,
          recipientName: nome.trim(),
          securityKey: pin,
          idempotencyKey: idempRef.current
        }
      });
      setResultado({
        transacaoId: r.transacaoId,
        valor: r.valor,
        taxa: r.taxa,
        status: STATUS_ENVIO[r.status] ?? r.status
      });
      setStep("success");
    } catch (err) {
      const code = err?.code;
      const msg = code === "SECURITY_KEY_INVALID" ? "Chave de segurança incorreta." : code === "SECURITY_KEY_LOCKED" ? "Chave bloqueada por tentativas. Tente novamente mais tarde." : code === "NOT_VERIFIED" ? "Verificação de identidade pendente. Conclua o onboarding." : code === "INSUFFICIENT_FUNDS" ? "Saldo insuficiente para esta transferência." : err?.message ?? "Não foi possível concluir o envio.";
      setError(msg);
      setPin("");
      setStep("key");
      if (code !== "SECURITY_KEY_INVALID" && code !== "SECURITY_KEY_LOCKED") idempRef.current = null;
    }
  };
  const baixarPdf = async () => {
    if (!resultado) return;
    setBaixando(true);
    try {
      await gerarComprovantePdf({
        transacaoId: resultado.transacaoId,
        valor: resultado.valor,
        taxa: resultado.taxa,
        destinatario: nome.trim(),
        chave: chave.trim(),
        tipoChave: pixKeyTypeLabel(tipoChave),
        data: /* @__PURE__ */ new Date(),
        status: resultado.status
      });
    } catch {
      toast.error("Não foi possível gerar o PDF.");
    } finally {
      setBaixando(false);
    }
  };
  const podeContinuar = nome.trim().length >= 3 && valor > 0 && chave.trim().length >= 3;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(Modal, { open, onClose: close, children: [
    step === "form" && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        ModalHeader,
        {
          icon: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowUpRight, { className: "h-5 w-5 text-primary-foreground" }),
          title: "Enviar dinheiro",
          subtitle: "Transferência instantânea",
          onClose: close,
          tint: "bg-gradient-brand"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-2 block text-sm font-medium text-foreground", children: "Valor" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-3 gap-2", children: [
            PRESETS.map((v) => /* @__PURE__ */ jsxRuntimeExports.jsx(
              "button",
              {
                onClick: () => {
                  setValor(v);
                  setCustom("");
                },
                className: cn(
                  "h-11 rounded-xl border text-sm font-semibold tabular-nums transition-colors",
                  valor === v && !custom ? "border-transparent bg-gradient-brand text-primary-foreground" : "border-border bg-background text-foreground hover:bg-muted"
                ),
                children: formatBRL(v)
              },
              v
            )),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative col-span-3", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground", children: "R$" }),
              /* @__PURE__ */ jsxRuntimeExports.jsx(
                "input",
                {
                  inputMode: "numeric",
                  value: custom ? formatBRL(Number(custom) / 100).replace("R$", "").trim() : "",
                  onChange: (e) => handleCustom(e.target.value),
                  placeholder: "Outro valor",
                  className: "h-11 w-full rounded-xl border border-border bg-background pl-11 pr-4 text-sm font-semibold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                }
              )
            ] })
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Chave PIX do destinatário" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "input",
            {
              value: chave,
              onChange: (e) => setChave(e.target.value),
              placeholder: "CPF, e-mail, telefone ou chave aleatória",
              className: inputCls()
            }
          ),
          chave.trim() && /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mt-1 text-xs text-muted-foreground", children: [
            "Tipo detectado: ",
            pixKeyTypeLabel(tipoChave)
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Nome completo do destinatário" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "input",
            {
              value: nome,
              onChange: (e) => setNome(e.target.value),
              placeholder: "Ex.: Carlos Mendes Silva",
              className: inputCls()
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1.5 rounded-xl bg-muted/50 p-3 text-sm", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex justify-between text-muted-foreground", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Valor" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "tabular-nums text-foreground", children: formatBRL(valor) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex justify-between text-muted-foreground", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Taxa" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "tabular-nums text-foreground", children: formatBRL(FEE) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex justify-between border-t border-border pt-1.5 font-semibold text-foreground", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: "Total" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "tabular-nums", children: formatBRL(total) })
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          "button",
          {
            onClick: () => podeContinuar && setStep("confirm"),
            disabled: !podeContinuar,
            className: "h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50",
            children: "Continuar"
          }
        )
      ] })
    ] }),
    step === "confirm" && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        ModalHeader,
        {
          icon: null,
          title: "Confirmar transferência",
          subtitle: "Revise os dados",
          onBack: () => setStep("form"),
          onClose: close,
          tint: "bg-gradient-brand"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-muted/40 p-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between text-sm", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Destinatário" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold text-foreground", children: nome })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-2.5 flex items-center justify-between gap-3 text-sm", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Chave PIX" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "truncate font-medium text-foreground", children: chave })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-2.5 flex items-center justify-between text-sm", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Valor" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "tabular-nums text-foreground", children: formatBRL(valor) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-2 flex items-center justify-between text-sm", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-muted-foreground", children: "Taxa" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "tabular-nums text-foreground", children: formatBRL(FEE) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-2.5 flex items-center justify-between border-t border-border pt-2.5", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm text-muted-foreground", children: "Total debitado" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xl font-bold tabular-nums text-foreground", children: formatBRL(total) })
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          "button",
          {
            onClick: () => setStep("key"),
            className: "h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground",
            children: "Confirmar"
          }
        )
      ] })
    ] }),
    step === "key" && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        ModalHeader,
        {
          icon: /* @__PURE__ */ jsxRuntimeExports.jsx(ShieldCheck, { className: "h-5 w-5 text-primary-foreground" }),
          title: "Chave de segurança",
          subtitle: "Digite sua chave de 6 dígitos",
          onBack: () => setStep("confirm"),
          onClose: close,
          tint: "bg-gradient-brand"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          "input",
          {
            autoFocus: true,
            inputMode: "numeric",
            type: "password",
            value: pin,
            maxLength: 6,
            onChange: (e) => {
              setPin(e.target.value.replace(/\D/g, ""));
              setError("");
            },
            placeholder: "••••••",
            className: "h-14 w-full rounded-xl border border-border bg-background text-center text-2xl tracking-[0.6em] text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
          }
        ),
        error && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { role: "alert", className: "text-sm text-destructive", children: error }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-xs text-muted-foreground", children: [
          "Enviando ",
          formatBRL(total),
          " para ",
          nome,
          "."
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          "button",
          {
            onClick: confirmar,
            className: "h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground",
            children: "Confirmar transferência"
          }
        )
      ] })
    ] }),
    step === "loading" && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid place-items-center gap-4 py-12 text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-12 w-12 animate-spin text-lp-orange-light" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-medium text-foreground", children: "Processando transferência…" })
    ] }),
    step === "success" && resultado && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-center gap-2 border-b border-border px-6 pb-5 pt-6 text-center", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("img", { src: laranjaPayLogo, alt: "LaranjaPay", className: "h-7 w-auto" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-1 grid h-12 w-12 place-items-center rounded-full bg-success/15", children: /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "h-7 w-7 text-success" }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-base font-bold text-foreground", children: "Comprovante de transferência PIX" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-3xl font-bold tabular-nums text-foreground", children: formatBRL(resultado.valor) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-muted-foreground", children: new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(/* @__PURE__ */ new Date()) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("dl", { className: "space-y-2.5 px-6 py-5 text-sm", children: [
          ["Destinatário", nome.trim()],
          ["Chave PIX", chave.trim()],
          ["Tipo de chave", pixKeyTypeLabel(tipoChave)],
          ["Taxa", formatBRL(resultado.taxa)],
          ["Total debitado", formatBRL(resultado.valor + resultado.taxa)],
          ["Status", resultado.status],
          ["ID da transação", resultado.transacaoId]
        ].map(([k, v]) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between gap-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("dt", { className: "text-muted-foreground", children: k }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("dd", { className: "max-w-[60%] break-all text-right font-medium text-foreground", children: v })
        ] }, k)) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-4 flex gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs(
          "button",
          {
            onClick: baixarPdf,
            disabled: baixando,
            className: "flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-background text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-60",
            children: [
              baixando ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Download, { className: "h-4 w-4" }),
              "Exportar PDF"
            ]
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          "button",
          {
            onClick: close,
            className: "h-12 flex-1 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground",
            children: "Concluir"
          }
        )
      ] })
    ] })
  ] });
}
function PseudoQR({ seed }) {
  const size = 21;
  const cells = [];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = h * 31 + seed.charCodeAt(i) >>> 0;
  for (let i = 0; i < size * size; i++) {
    h = h * 1103515245 + 12345 & 2147483647;
    cells.push((h >> 8) % 2 === 0);
  }
  const isFinder = (r, c) => r < 7 && c < 7 || r < 7 && c >= size - 7 || r >= size - 7 && c < 7;
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-2xl border border-border bg-white p-4", children: /* @__PURE__ */ jsxRuntimeExports.jsx(
    "div",
    {
      className: "grid gap-px",
      style: { gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, width: 200, height: 200 },
      children: cells.map((on, i) => {
        const r = Math.floor(i / size);
        const c = i % size;
        const finder = isFinder(r, c);
        return /* @__PURE__ */ jsxRuntimeExports.jsx(
          "div",
          {
            className: cn("h-full w-full", finder ? "bg-[#0f2a23]" : on ? "bg-[#0f3b30]" : "bg-transparent")
          },
          i
        );
      })
    }
  ) });
}
function ReceiveModal({ open, onClose }) {
  const [step, setStep] = reactExports.useState("form");
  const [valor, setValor] = reactExports.useState("");
  const [descricao, setDescricao] = reactExports.useState("");
  const [error, setError] = reactExports.useState("");
  const [loading, setLoading] = reactExports.useState(false);
  const [cobrancaId, setCobrancaId] = reactExports.useState("");
  const [qrCode, setQrCode] = reactExports.useState("");
  const [qrImage, setQrImage] = reactExports.useState("");
  const [simulando, setSimulando] = reactExports.useState(false);
  const poll = reactExports.useRef(null);
  const numericValor = Number(valor.replace(/\D/g, "")) / 100;
  const stopPoll = reactExports.useCallback(() => {
    if (poll.current) {
      clearInterval(poll.current);
      poll.current = null;
    }
  }, []);
  const reset = reactExports.useCallback(() => {
    setStep("form");
    setValor("");
    setDescricao("");
    setError("");
    setCobrancaId("");
    setQrCode("");
    setQrImage("");
    setSimulando(false);
  }, []);
  const close = reactExports.useCallback(() => {
    stopPoll();
    onClose();
    setTimeout(reset, 200);
  }, [onClose, reset, stopPoll]);
  reactExports.useEffect(() => {
    if (!qrCode) {
      setQrImage("");
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(qrCode, { margin: 1, width: 200 }).then((url) => !cancelled && setQrImage(url)).catch(() => !cancelled && setQrImage(""));
    return () => {
      cancelled = true;
    };
  }, [qrCode]);
  reactExports.useEffect(() => {
    if (step !== "charge" || !cobrancaId) return;
    stopPoll();
    poll.current = setInterval(async () => {
      try {
        const { status } = await getCobrancaStatusFn({ data: { id: cobrancaId } });
        if (status === "paid") {
          stopPoll();
          setStep("success");
        }
      } catch {
      }
    }, 3e3);
    return stopPoll;
  }, [step, cobrancaId, stopPoll]);
  reactExports.useEffect(() => stopPoll, [stopPoll]);
  const handleValor = (raw) => {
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
        data: { valorReais: numericValor, descricao: descricao || void 0 }
      });
      setCobrancaId(cobranca.id);
      setQrCode(cobranca.qrCode ?? "");
      setStep("charge");
    } catch {
      setError("Não foi possível gerar a cobrança. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(Modal, { open, onClose: close, children: [
    step === "form" && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        ModalHeader,
        {
          icon: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowDownLeft, { className: "h-5 w-5 text-success" }),
          title: "Receber dinheiro",
          subtitle: "Gere uma cobrança PIX",
          onClose: close,
          tint: "bg-success/15"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Valor" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground", children: "R$" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              "input",
              {
                autoFocus: true,
                inputMode: "numeric",
                value: valor,
                onChange: (e) => handleValor(e.target.value),
                placeholder: "0,00",
                className: "h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
              }
            )
          ] }),
          error && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { role: "alert", className: "mt-1.5 text-sm text-destructive", children: error })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("label", { className: "mb-1.5 block text-sm font-medium text-foreground", children: "Descrição" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "input",
            {
              value: descricao,
              onChange: (e) => setDescricao(e.target.value),
              placeholder: "Opcional — ex.: Pedido #123",
              className: inputCls()
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(
          "button",
          {
            onClick: gerar,
            disabled: loading,
            className: "flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-70",
            children: loading ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : "Gerar pagamento"
          }
        )
      ] })
    ] }),
    step === "charge" && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(
        ModalHeader,
        {
          icon: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowDownLeft, { className: "h-5 w-5 text-success" }),
          title: "Aguardando pagamento",
          subtitle: formatBRL(numericValor),
          onClose: close,
          tint: "bg-success/15"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-center", children: [
        descricao && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-3 text-sm text-muted-foreground", children: descricao }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex justify-center", children: qrImage ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-2xl border border-border bg-white p-4", children: /* @__PURE__ */ jsxRuntimeExports.jsx("img", { src: qrImage, alt: "QR Code PIX", width: 200, height: 200 }) }) : /* @__PURE__ */ jsxRuntimeExports.jsx(PseudoQR, { seed: qrCode || "laranajapay" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-4 text-left", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-1.5 text-sm font-medium text-foreground", children: "Código copia e cola" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-stretch gap-2", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "min-w-0 flex-1 truncate rounded-xl border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground", children: qrCode }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs(
              "button",
              {
                onClick: () => {
                  navigator.clipboard?.writeText(qrCode);
                  toast.success("Código copiado!");
                },
                className: "inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground",
                children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx(Copy, { className: "h-4 w-4" }),
                  " Copiar"
                ]
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-5 flex items-center justify-center gap-2 rounded-xl bg-warning/15 py-3 text-sm font-medium text-warning-foreground", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin motion-reduce:animate-none" }),
          " Aguardando pagamento…"
        ] }),
        false
      ] })
    ] }),
    step === "success" && /* @__PURE__ */ jsxRuntimeExports.jsx(
      SuccessAnim,
      {
        title: "Pagamento recebido!",
        description: /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          "Você recebeu",
          " ",
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-semibold text-foreground", children: formatBRL(numericValor) })
        ] }),
        onClose: close
      }
    )
  ] });
}
function TransferProvider({ children }) {
  const [sendOpen, setSendOpen] = reactExports.useState(false);
  const [receiveOpen, setReceiveOpen] = reactExports.useState(false);
  const openSend = reactExports.useCallback(() => setSendOpen(true), []);
  const openReceive = reactExports.useCallback(() => setReceiveOpen(true), []);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(TransferContext.Provider, { value: { openSend, openReceive }, children: [
    children,
    /* @__PURE__ */ jsxRuntimeExports.jsx(SendModal, { open: sendOpen, onClose: () => setSendOpen(false) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(ReceiveModal, { open: receiveOpen, onClose: () => setReceiveOpen(false) })
  ] });
}
export {
  TransferProvider as T,
  useTransfer as u
};

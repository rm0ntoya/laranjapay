import { j as jsxRuntimeExports } from "../_libs/react.mjs";
import { u as useQueryClient, a as useQuery, b as useMutation } from "../_libs/tanstack__react-query.mjs";
import { t as toast } from "../_libs/sonner.mjs";
import { s as suspenderUsuarioFn, r as reativarUsuarioFn, a as revisarKycFn, b as ajustarLimiteFn, m as montarDossieFn, d as detalheUsuarioFn } from "./admin-usuarios.functions-CPVy1vKp.mjs";
import { a as setUserFeesFn, c as clearUserFeesFn, b as getUserFeesFn } from "./admin-taxas.functions-DrVl_GvN.mjs";
import { j as jspdf_node_minExports } from "../_libs/jspdf.mjs";
import { j as Route$5 } from "./router-Ca8NXZq8.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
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
import "path";
import "../_libs/fflate.mjs";
import "../_libs/fast-png.mjs";
import "../_libs/iobuffer.mjs";
import "../_libs/pako.mjs";
import "fs";
import "../_libs/html2canvas.mjs";
import "../_libs/dompurify.mjs";
import "../_libs/canvg.mjs";
import "../_libs/core-js.mjs";
import "../_libs/babel__runtime.mjs";
import "../_libs/raf.mjs";
import "../_libs/performance-now.mjs";
import "../_libs/rgbcolor.mjs";
import "../_libs/svg-pathdata.mjs";
import "../_libs/stackblur-canvas.mjs";
import "./auth-middleware-U326-Phe.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
import "./client-C0GS3r44.mjs";
import "./index-B56J1pmb.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/drizzle-orm.mjs";
import "os";
import "net";
import "tls";
import "perf_hooks";
import "./contas-DDIxwOxx.mjs";
import "./transacoes-4n2rYAxz.mjs";
import "./security-_znQzrXR.mjs";
import "./kyc-B4OyuALy.mjs";
import "./payment-links-DNqLy5sm.mjs";
import "./products-Cicf4h9Z.mjs";
import "./link-assets-DPpS-pFc.mjs";
import "./contatos-BEzs5q0h.mjs";
import "./tickets-BI66Bh2a.mjs";
import "./notificacoes-DcfE2_HS.mjs";
import "./login-events-n3_FXNMM.mjs";
import "./fees-Di-fo66A.mjs";
import "./webhook-deliveries-Cjgdvpl4.mjs";
import "./client-Be6LcfOk.mjs";
import "./kyc-CxI3RJVe.mjs";
import "./errors-DCp6SoFk.mjs";
import "./notificacoes-B47GDz5h.mjs";
import "./sign-2SvllH9P.mjs";
import "./cobranca-ZkmU1nbz.mjs";
import "./fee-engine-nDIOvC5J.mjs";
import "./ledger-CIKOnz2e.mjs";
import "./api-signature-CCRLFUaO.mjs";
const brl$1 = (cents) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
const dt = (d) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(d));
function dossiePdf(dossie) {
  const doc = new jspdf_node_minExports.jsPDF();
  let y = 16;
  const line = (txt, size = 10, bold = false) => {
    doc.setFontSize(size);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.text(txt, 14, y);
    y += size * 0.6;
    if (y > 280) {
      doc.addPage();
      y = 16;
    }
  };
  const c = dossie.cadastro;
  line("Dossiê do Usuário — LaranjaPay", 16, true);
  y += 2;
  line(`Gerado em ${dt(dossie.geradoEm)}`, 9);
  y += 2;
  line("Cadastro", 12, true);
  line(`Nome: ${c.fullName ?? "—"}  |  Usuário: ${c.username ?? "—"}`);
  line(`Email: ${c.email}  |  CPF: ${c.cpf}`);
  line(`Status: ${c.status}  |  KYC: ${c.kycStatus}`);
  line(`Saldo: ${brl$1(c.saldoDisponivelCents)}  |  A liberar: ${brl$1(c.saldoALiberarCents)}  |  Limite diário: ${brl$1(c.dailyLimitCents)}`);
  y += 2;
  line("Dispositivos", 12, true);
  if (dossie.dispositivos.length === 0) line("—");
  dossie.dispositivos.forEach((d) => line(`${d.userAgent} — ${d.acessos} acesso(s), últ. ${dt(d.ultimoAcesso)} — IPs: ${d.ips.join(", ")}`, 9));
  y += 2;
  line("Logins recentes", 12, true);
  dossie.logins.slice(0, 30).forEach((l) => line(`${dt(l.createdAt)} — ${l.success ? "OK" : "FALHA"} — ${l.ip ?? "—"}`, 9));
  y += 2;
  line("Transações", 12, true);
  dossie.transacoes.slice(0, 50).forEach((t) => line(`${dt(t.createdAt)} — ${t.direcao === "cash_in" ? "Entrada" : "Saída"} — ${brl$1(t.valorBaseCents)} — ${t.estado}${t.contraparte ? ` — ${t.contraparte}` : ""}`, 9));
  doc.save(`dossie-${c.username ?? c.id}.pdf`);
}
const brl = (c) => new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
}).format(c / 100);
function DetalheUsuario() {
  const {
    userId
  } = Route$5.useParams();
  const qc = useQueryClient();
  const {
    data: u
  } = useQuery({
    queryKey: ["admin-usuario", userId],
    queryFn: () => detalheUsuarioFn({
      data: {
        userId
      }
    })
  });
  const inval = () => qc.invalidateQueries({
    queryKey: ["admin-usuario", userId]
  });
  const suspender = useMutation({
    mutationFn: () => suspenderUsuarioFn({
      data: {
        userId
      }
    }),
    onSuccess: () => {
      toast.success("Suspenso");
      inval();
    }
  });
  const reativar = useMutation({
    mutationFn: () => reativarUsuarioFn({
      data: {
        userId
      }
    }),
    onSuccess: () => {
      toast.success("Reativado");
      inval();
    }
  });
  const aprovarKyc = useMutation({
    mutationFn: () => revisarKycFn({
      data: {
        userId,
        decisao: "approved"
      }
    }),
    onSuccess: () => {
      toast.success("KYC aprovado");
      inval();
    }
  });
  const rejeitarKyc = useMutation({
    mutationFn: () => revisarKycFn({
      data: {
        userId,
        decisao: "rejected"
      }
    }),
    onSuccess: () => {
      toast.success("KYC rejeitado");
      inval();
    }
  });
  const limite = useMutation({
    mutationFn: (cents) => ajustarLimiteFn({
      data: {
        userId,
        cents
      }
    }),
    onSuccess: () => {
      toast.success("Limite atualizado");
      inval();
    }
  });
  const {
    data: uf
  } = useQuery({
    queryKey: ["admin-userfees", userId],
    queryFn: () => getUserFeesFn({
      data: {
        userId
      }
    })
  });
  const salvarFee = useMutation({
    mutationFn: (p) => setUserFeesFn({
      data: {
        userId,
        ...p
      }
    }),
    onSuccess: () => {
      toast.success("Taxa do usuário atualizada");
      qc.invalidateQueries({
        queryKey: ["admin-userfees", userId]
      });
    }
  });
  const limparFee = useMutation({
    mutationFn: () => clearUserFeesFn({
      data: {
        userId
      }
    }),
    onSuccess: () => {
      toast.success("Override removido");
      qc.invalidateQueries({
        queryKey: ["admin-userfees", userId]
      });
    }
  });
  const exportarJson = async () => {
    const d = await montarDossieFn({
      data: {
        userId
      }
    });
    const blob = new Blob([JSON.stringify(d, null, 2)], {
      type: "application/json"
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `dossie-${userId}.json`;
    a.click();
  };
  const exportarPdf = async () => {
    const d = await montarDossieFn({
      data: {
        userId
      }
    });
    if (d) dossiePdf(d);
  };
  if (!u) return /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Carregando..." });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-xl font-bold text-foreground", children: u.fullName ?? u.username ?? u.email }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-sm text-muted-foreground", children: [
        u.email,
        " · CPF ",
        u.cpf
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid gap-3 sm:grid-cols-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-muted-foreground", children: "Saldo" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-lg font-bold", children: brl(u.saldoDisponivelCents) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-muted-foreground", children: "Status" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-lg font-bold", children: u.status })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-muted-foreground", children: "KYC" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-lg font-bold", children: u.kycStatus })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap gap-2", children: [
      u.status === "active" ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => suspender.mutate(), className: "rounded-xl border border-destructive px-4 py-2 text-sm font-medium text-destructive", children: "Suspender" }) : /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => reativar.mutate(), className: "rounded-xl border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-600", children: "Reativar" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => aprovarKyc.mutate(), className: "rounded-xl border border-border px-4 py-2 text-sm", children: "Aprovar KYC" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => rejeitarKyc.mutate(), className: "rounded-xl border border-border px-4 py-2 text-sm", children: "Rejeitar KYC" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => {
        const v = prompt("Novo limite diário (R$):", String(u.dailyLimitCents / 100));
        if (v) limite.mutate(Math.round(parseFloat(v.replace(",", ".")) * 100));
      }, className: "rounded-xl border border-border px-4 py-2 text-sm", children: [
        "Ajustar limite (",
        brl(u.dailyLimitCents),
        ")"
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap gap-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: exportarPdf, className: "rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground", children: "Exportar dossiê (PDF)" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: exportarJson, className: "rounded-xl border border-border px-4 py-2 text-sm font-medium", children: "Exportar dossiê (JSON)" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-2 text-sm font-semibold text-foreground", children: "Taxa especial (override)" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mb-3 text-xs text-muted-foreground", children: uf ? "Override ativo (campos nulos herdam a global)." : "Sem override — usa a taxa global." }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => {
          const v = prompt("Cash-out % (vazio = herdar):", "");
          const f = prompt("Cash-out fixo R$ (vazio = herdar):", "");
          salvarFee.mutate({
            cashOutPercentBps: v ? Math.round(parseFloat(v.replace(",", ".")) * 100) : null,
            cashOutFixedCents: f ? Math.round(parseFloat(f.replace(",", ".")) * 100) : null
          });
        }, className: "rounded-xl border border-border px-4 py-2 text-sm", children: "Definir cash-out" }),
        uf && /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => limparFee.mutate(), className: "rounded-xl border border-destructive px-4 py-2 text-sm text-destructive", children: "Remover override" })
      ] })
    ] })
  ] });
}
export {
  DetalheUsuario as component
};

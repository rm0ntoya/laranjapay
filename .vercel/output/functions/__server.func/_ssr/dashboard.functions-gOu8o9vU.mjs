import { c as createServerRpc } from "./createServerRpc-x2cDMjf1.mjs";
import { c as createServerFn } from "./server-BxFQHpYz.mjs";
import { a as authMiddleware } from "./auth-middleware-U326-Phe.mjs";
import "../_libs/seroval.mjs";
import "../_libs/react.mjs";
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
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "../_libs/isbot.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
const DIAS_RELATORIO = 7;
const DIA_MS = 24 * 60 * 60 * 1e3;
const getDashboardFn_createServerFn_handler = createServerRpc({
  id: "7a35744a0c6bd041c4f8a2c7034d933d6bfc7e2e6098220165bad7de064d592a",
  name: "getDashboardFn",
  filename: "src/lib/api/dashboard.functions.ts"
}, (opts) => getDashboardFn.__executeServer(opts));
const getDashboardFn = createServerFn({
  method: "GET"
}).middleware([authMiddleware]).handler(getDashboardFn_createServerFn_handler, async ({
  context
}) => {
  const {
    getDb
  } = await import("./db.server-LYcOhU3D.mjs");
  const {
    obterResumoDashboard
  } = await import("./dashboard-B40jheKH.mjs");
  const {
    listarTransacoes
  } = await import("./extrato-D841gzg6.mjs");
  const {
    centsToReais
  } = await import("./money-BjVQQeBy.mjs");
  const {
    toTxView
  } = await import("./transacao-DRqxYX-S.mjs");
  const {
    eq
  } = await import("../_libs/drizzle-orm.mjs").then(function(n) {
    return n.B;
  });
  const {
    users,
    securityKeys
  } = await import("./index-B56J1pmb.mjs").then((n) => n.s);
  const db = getDb();
  const userId = context.userId;
  const resumo = await obterResumoDashboard(db, userId);
  const [u] = await db.select({
    fullName: users.fullName,
    username: users.username,
    email: users.email,
    kycStatus: users.kycStatus
  }).from(users).where(eq(users.id, userId));
  const [pin] = await db.select({
    userId: securityKeys.userId
  }).from(securityKeys).where(eq(securityKeys.userId, userId));
  const hasPin = !!pin;
  const nome = u?.fullName ?? (u?.username ? capitalize(u.username) : void 0) ?? (u?.email ? capitalize(u.email.split("@")[0]) : "Usuário");
  const primeiroNome = nome.split(" ")[0];
  const hoje = /* @__PURE__ */ new Date();
  const inicioPeriodo = new Date(hoje.getTime() - (DIAS_RELATORIO - 1) * DIA_MS);
  const deStr = inicioPeriodo.toISOString().slice(0, 10);
  const ateStr = hoje.toISOString().slice(0, 10);
  const periodoRes = await listarTransacoes(db, userId, {
    estado: "completed",
    de: deStr,
    ate: ateStr,
    limit: 100
  });
  const porDia = /* @__PURE__ */ new Map();
  const reportData = [];
  for (let i = 0; i < DIAS_RELATORIO; i++) {
    const d = new Date(inicioPeriodo.getTime() + i * DIA_MS);
    const chave = formatDiaMes(d);
    porDia.set(chave, {
      entradas: 0,
      saidas: 0
    });
    reportData.push({
      dia: chave,
      entradas: 0,
      saidas: 0
    });
  }
  for (const tx of periodoRes.items) {
    const chave = formatDiaMes(tx.createdAt);
    const acc = porDia.get(chave);
    if (!acc) continue;
    if (tx.direcao === "cash_in") {
      acc.entradas += centsToReais(tx.valorBaseCents);
    } else {
      acc.saidas += centsToReais(tx.valorBaseCents + tx.taxaCents);
    }
  }
  for (const d of reportData) {
    const acc = porDia.get(d.dia);
    d.entradas = round2(acc.entradas);
    d.saidas = round2(acc.saidas);
  }
  const saldoAtual = centsToReais(resumo.saldoDisponivelCents);
  const saldoData = [];
  {
    let acumulado = saldoAtual;
    const saldosReversos = [];
    for (let i = reportData.length - 1; i >= 0; i--) {
      saldosReversos.push(round2(acumulado));
      acumulado -= reportData[i].entradas - reportData[i].saidas;
    }
    saldosReversos.reverse();
    for (let i = 0; i < reportData.length; i++) {
      saldoData.push({
        dia: reportData[i].dia,
        saldo: saldosReversos[i]
      });
    }
  }
  const totalEntradas = round2(reportData.reduce((acc, d) => acc + d.entradas, 0));
  const totalTransacoes = periodoRes.items.length;
  const ticketMedio = totalTransacoes > 0 ? round2(periodoRes.items.reduce((acc, t) => acc + centsToReais(t.valorBaseCents), 0) / totalTransacoes) : 0;
  const mediaDiaria = round2(totalEntradas / DIAS_RELATORIO);
  const dashboardStats = [{
    label: "Saldo a receber",
    valor: formatBRL(centsToReais(resumo.saldoALiberarCents)),
    sub: "Valores pendentes de liberação",
    icon: "receivable"
  }, {
    label: "Ticket médio",
    valor: formatBRL(ticketMedio),
    sub: "Valor médio por transação",
    icon: "ticket"
  }, {
    label: "Média diária",
    valor: formatBRL(mediaDiaria),
    sub: "Média diária de entradas",
    icon: "daily"
  }, {
    label: "Qtd. de transações",
    valor: String(totalTransacoes),
    sub: "Total no período",
    icon: "count"
  }];
  const recentesRes = await listarTransacoes(db, userId, {
    limit: 5
  });
  const transacoesView = recentesRes.items.map(toTxView);
  return {
    user: {
      nome,
      primeiroNome,
      saldo: saldoAtual,
      entradasMes: totalEntradas,
      saidasMes: round2(reportData.reduce((acc, d) => acc + d.saidas, 0)),
      kycStatus: u?.kycStatus ?? "pending",
      hasPin
    },
    dashboardStats,
    reportData,
    saldoData,
    transacoes: transacoesView
  };
});
function capitalize(s) {
  return s.split(/[._-]/).filter(Boolean).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
}
function formatDiaMes(d) {
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}
function round2(n) {
  return Math.round(n * 100) / 100;
}
function formatBRL(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(value);
}
export {
  getDashboardFn_createServerFn_handler
};

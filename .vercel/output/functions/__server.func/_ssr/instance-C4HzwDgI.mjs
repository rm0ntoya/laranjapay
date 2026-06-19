import dns from "node:dns";
import { request } from "node:https";
import { H as HttpsProxyAgent } from "../_libs/https-proxy-agent.mjs";
import { n as newNonce, s as signCashoutRequest } from "./sign-2SvllH9P.mjs";
import "net";
import "tls";
import "assert";
import "../_libs/debug.mjs";
import "../_libs/react.mjs";
import "../_libs/ms.mjs";
import "tty";
import "util";
import "../_libs/supports-color.mjs";
import "os";
import "../_libs/has-flag.mjs";
import "../_libs/agent-base.mjs";
import "http";
import "https";
import "url";
import "../_libs/proxy-agent-negotiate.mjs";
import "crypto";
function createMockBspay(opts = {}) {
  let seq = 0;
  return {
    async createQrCode(input) {
      seq += 1;
      return { bspayRef: `mock-qr-${seq}`, qrCode: `QR(${input.amountCents})`, copyPaste: `000201...${input.externalId}` };
    },
    async makePayment(input) {
      seq += 1;
      const status = opts.rejectPayment ? "rejected" : opts.pendingPayment ? "pending" : "accepted";
      return { bspayRef: `mock-pay-${seq}`, status };
    },
    async getBalance() {
      return { availableCents: 1e6, blockedCents: 0, pendingCents: 0, totalCents: 1e6 };
    }
  };
}
function makeProxyPost(proxyUrl) {
  const agent = proxyUrl ? new HttpsProxyAgent(proxyUrl) : void 0;
  return (url, init) => new Promise((resolve, reject) => {
    const u = new URL(url);
    const body = init.body ?? "";
    const req = request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: init.method ?? "POST",
        headers: { ...init.headers ?? {}, "content-length": Buffer.byteLength(body).toString() },
        agent
      },
      (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (c) => {
          data += c;
        });
        res.on("end", () => {
          const status = res.statusCode ?? 0;
          resolve({
            status,
            ok: status >= 200 && status < 300,
            text: async () => data,
            json: async () => JSON.parse(data)
          });
        });
      }
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}
const TOKEN_REFRESH_MARGIN_MS = 3e4;
function toAmount(amountCents) {
  return Math.round(amountCents) / 100;
}
function createRealBspay(cfg) {
  const proxyPost = makeProxyPost(cfg.proxyUrl);
  const doFetch = cfg.fetchImpl ? (url, init) => cfg.fetchImpl(url, init) : (url, init) => proxyPost(String(url), {
    method: init?.method ?? "POST",
    headers: init?.headers ?? {},
    body: init?.body
  });
  let tokenCache = null;
  async function getToken() {
    if (tokenCache && Date.now() < tokenCache.expiresAtMs - TOKEN_REFRESH_MARGIN_MS) {
      return tokenCache.accessToken;
    }
    const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
    const res = await doFetch(`${cfg.baseUrl}/oauth/token`, {
      method: "POST",
      headers: { Authorization: `Basic ${basic}`, "content-type": "application/json" },
      body: JSON.stringify({ grant_type: "client_credentials" })
    });
    if (!res.ok) throw new Error(`bspay: falha ao obter token de acesso (${res.status})`);
    const body = await res.json();
    if (!body.access_token) throw new Error("bspay: resposta de oauth/token sem access_token");
    tokenCache = { accessToken: body.access_token, expiresAtMs: Date.now() + (body.expires_in ?? 0) * 1e3 };
    return tokenCache.accessToken;
  }
  async function authedFetch(path, body, extraHeaders) {
    const token = await getToken();
    const res = await doFetch(`${cfg.baseUrl}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json", ...extraHeaders },
      body: JSON.stringify(body)
    });
    const json = await res.json();
    return { status: res.status, json };
  }
  return {
    async createQrCode(input) {
      const { status, json } = await authedFetch("/transactions/cashin", {
        amount: toAmount(input.amountCents),
        currency: "BRL",
        external_id: input.externalId,
        payer: { name: input.payer.name, document: input.payer.document },
        postback_url: cfg.postbackUrl
      });
      if (status < 200 || status >= 300) throw new Error(`bspay: requisição para /transactions/cashin falhou (${status})`);
      const data = json.data ?? json;
      const bspayRef = String(data.transaction_id ?? "");
      const paymentInfo = data.payment_info ?? {};
      const qr = paymentInfo.qrcode;
      if (!bspayRef || typeof qr !== "string" || qr.length === 0) {
        throw new Error("bspay: resposta de createQrCode sem campo de QR code reconhecido");
      }
      return { bspayRef, qrCode: qr, copyPaste: qr };
    },
    async makePayment(input) {
      const token = await getToken();
      const rawBody = JSON.stringify({
        external_id: input.externalId,
        amount: toAmount(input.amountCents),
        currency: "BRL",
        key: input.creditParty.pixKey,
        key_type: input.creditParty.pixKeyType,
        name: input.creditParty.name
      });
      const headers = {
        Authorization: `Bearer ${token}`,
        "content-type": "application/json"
      };
      if (cfg.cashoutSigningKey) {
        const timestamp = Math.floor(Date.now() / 1e3);
        const nonce = newNonce();
        headers["X-Signature"] = signCashoutRequest(timestamp, nonce, rawBody, cfg.cashoutSigningKey);
        headers["X-Timestamp"] = String(timestamp);
        headers["X-Nonce"] = nonce;
      }
      const res = await doFetch(`${cfg.baseUrl}/transactions/cashout`, {
        method: "POST",
        headers,
        body: rawBody
      });
      const respText = await res.text();
      if (res.status !== 200 && res.status !== 202) {
        console.error("[bspay-cashout] falha", {
          status: res.status,
          signed: !!cfg.cashoutSigningKey,
          body: respText.slice(0, 600)
        });
        throw new Error(`bspay: requisição para /transactions/cashout falhou (${res.status}): ${respText.slice(0, 300)}`);
      }
      const json = respText ? JSON.parse(respText) : {};
      const data = json.data ?? json;
      const bspayRef = String(data.transaction_id ?? "");
      const statusRaw = String(data.status ?? "");
      const status = statusRaw === "pending" ? "pending" : statusRaw === "paid" || statusRaw === "confirmed" || statusRaw === "completed" ? "accepted" : "rejected";
      return { bspayRef, status };
    },
    async getBalance() {
      const token = await getToken();
      const res = await doFetch(`${cfg.baseUrl}/account/balance`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" }
      });
      const text = await res.text();
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`bspay: /account/balance falhou (${res.status}): ${text.slice(0, 200)}`);
      }
      const json = text ? JSON.parse(text) : {};
      const data = json.data ?? json;
      const brl = (data.balances ?? []).find((b) => String(b.currency) === "BRL") ?? {};
      const toCents = (v) => Math.round(Number(v ?? 0) * 100);
      return {
        availableCents: toCents(brl.available),
        blockedCents: toCents(brl.blocked),
        pendingCents: toCents(brl.pending),
        totalCents: toCents(brl.total)
      };
    }
  };
}
dns.setDefaultResultOrder("ipv4first");
const hasRealCreds = !!(process.env.BSPAY_CLIENT_ID && process.env.BSPAY_CLIENT_SECRET);
const bspay = hasRealCreds ? createRealBspay({
  baseUrl: process.env.BSPAY_BASE_URL ?? "https://api.bspay.co/v2",
  clientId: process.env.BSPAY_CLIENT_ID,
  clientSecret: process.env.BSPAY_CLIENT_SECRET,
  postbackUrl: process.env.BSPAY_WEBHOOK_TOKEN ? `${process.env.APP_URL}/api/webhook/bspay/${process.env.BSPAY_WEBHOOK_TOKEN}` : `${process.env.APP_URL}/api/webhook/bspay`,
  cashoutSigningKey: process.env.BSPAY_CASHOUT_SIGNING_KEY,
  // BSPay tem whitelist de IP; o egress do serverless é dinâmico. Roteamos as
  // chamadas pela Fixie (proxy de IP estático cadastrado no Dashboard da BSPay).
  proxyUrl: process.env.FIXIE_URL
}) : createMockBspay();
export {
  bspay
};

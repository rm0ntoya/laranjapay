import { request as httpsRequest } from 'node:https';
import { HttpsProxyAgent } from 'https-proxy-agent';
import type {
  BalanceResult, CashInInput, CashInResult, CashOutInput, CashOutResult,
  DecodeResult, PixProvider, ProviderTx, TxStatus,
} from '../types';
import type { OnlyUpAuth } from './auth';

export interface RealOnlyUpConfig {
  pixBaseUrl: string;
  accountsBaseUrl: string;
  pixKey: string;
  auth: OnlyUpAuth;
  pfxB64?: string;
  pfxPass?: string;
  fetchImpl?: typeof fetch;
  /** Autenticação e certificado dedicados pra API de accounts (cash-out) — OnlyUp exige mTLS separado do de cash-in. */
  accountsAuth: OnlyUpAuth;
  accountsPfxB64?: string;
  accountsPfxPass?: string;
  accountsFetchImpl?: typeof fetch;
  /**
   * accounts.onlyup.com.br e secureapi.onlyup-prod.onz.software resolvem pro mesmo servidor
   * (mesmo IP), mas só secureapi é confiável no handshake mTLS com o certificado de cash-out —
   * as rotas documentadas, porém, só respondem com o header Host de accounts.onlyup.com.br.
   * accountsBaseUrl deve apontar pro host secureapi; este campo força o Host header correto.
   */
  accountsHostHeaderOverride?: string;
  /**
   * API de accounts tem whitelist de IP (5 IPs fixos cadastrados no painel da OnlyUp) — a
   * origem serverless da Vercel muda de IP a cada invocação, então cash-out real só funciona
   * saindo por um proxy de IP fixo (mesmo usado pelo GGPix). Confirmado em produção: sem isso,
   * toda chamada cai em 401 "IP not authorized".
   */
  accountsProxyUrl?: string;
}

function makeFetch(pfxB64?: string, pfxPass?: string, hostHeaderOverride?: string, proxyUrl?: string): typeof fetch {
  const pfxBuf = pfxB64 ? Buffer.from(pfxB64, 'base64') : undefined;
  // O cert do CLIENTE (pfx/passphrase) vai nas opções da REQUEST (usado pro handshake TLS
  // com o destino final, através do túnel) — NUNCA no construtor do agent, que só serve pra
  // autenticar a conexão até o proxy em si. Passar pfx no agent silenciosamente não faz nada
  // pro destino final, e foi exatamente o bug que causou "certificate required" em produção.
  const agent = proxyUrl ? new HttpsProxyAgent(proxyUrl) : undefined;
  return (url: RequestInfo | URL, init?: RequestInit) =>
    new Promise((resolve, reject) => {
      const body = (init?.body as string) ?? '';
      const u = new URL(String(url));
      const headers: Record<string, string> = {
        ...(init?.headers as Record<string, string> ?? {}),
        ...(hostHeaderOverride ? { host: hostHeaderOverride } : {}),
      };
      if (body) headers['content-length'] = Buffer.byteLength(body).toString();
      const req = httpsRequest(
        {
          hostname: u.hostname,
          port: u.port || 443,
          path: u.pathname + u.search,
          method: init?.method ?? 'GET',
          headers,
          ...(agent ? { agent } : {}),
          ...(pfxBuf ? { pfx: pfxBuf, passphrase: pfxPass } : {}),
          rejectUnauthorized: false,
        },
        (res) => {
          let data = '';
          res.setEncoding('utf8');
          res.on('data', (c) => { data += c; });
          res.on('end', () => {
            const status = res.statusCode ?? 0;
            resolve({
              ok: status >= 200 && status < 300,
              status,
              text: async () => data,
              json: async () => JSON.parse(data),
            } as Response);
          });
        },
      );
      req.on('error', reject);
      if (body) req.write(body);
      req.end();
    });
}

function mapStatus(raw: unknown): TxStatus {
  switch (String(raw).toUpperCase()) {
    case 'CONCLUIDA': return 'paid';
    case 'REMOVIDA_PELO_USUARIO_RECEBEDOR':
    case 'REMOVIDA_PELO_PSP': return 'canceled';
    case 'FALHA':
    case 'DEVOLVIDA': return 'failed';
    default: return 'pending';
  }
}

/** Converte centavos inteiros → string decimal BRL (padrão PIX BACEN). */
function centsToDecimal(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Converte string decimal BRL → centavos inteiros. */
function decimalToCents(value: unknown): number {
  const n = Number(String(value ?? '0').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function createRealOnlyUp(cfg: RealOnlyUpConfig): PixProvider {
  const doFetch = cfg.fetchImpl ?? makeFetch(cfg.pfxB64, cfg.pfxPass);
  const accountsDoFetch = cfg.accountsFetchImpl ?? makeFetch(cfg.accountsPfxB64, cfg.accountsPfxPass, cfg.accountsHostHeaderOverride, cfg.accountsProxyUrl);

  async function authHeaders(): Promise<Record<string, string>> {
    const token = await cfg.auth.getToken();
    return { 'authorization': `Bearer ${token}`, 'content-type': 'application/json' };
  }

  async function accountsAuthHeaders(): Promise<Record<string, string>> {
    const token = await cfg.accountsAuth.getToken();
    return { 'authorization': `Bearer ${token}`, 'content-type': 'application/json' };
  }

  async function pixGet(path: string): Promise<Record<string, unknown>> {
    const res = await doFetch(`${cfg.pixBaseUrl}${path}`, {
      method: 'GET',
      headers: await authHeaders(),
    } as RequestInit);
    const text = await res.text();
    if (!res.ok) throw new Error(`onlyup: GET ${path} falhou (${res.status}): ${text.slice(0, 300)}`);
    return JSON.parse(text) as Record<string, unknown>;
  }

  async function pixPost(path: string, body: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
    const res = await doFetch(`${cfg.pixBaseUrl}${path}`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { json = {}; }
    return { status: res.status, json };
  }

  async function accountsPost(path: string, body: unknown, extraHeaders: Record<string, string> = {}): Promise<{ status: number; json: Record<string, unknown> }> {
    const res = await accountsDoFetch(`${cfg.accountsBaseUrl}${path}`, {
      method: 'POST',
      headers: { ...(await accountsAuthHeaders()), ...extraHeaders },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { json = {}; }
    return { status: res.status, json };
  }

  async function accountsGet(path: string): Promise<Record<string, unknown>> {
    const res = await accountsDoFetch(`${cfg.accountsBaseUrl}${path}`, {
      method: 'GET',
      headers: await accountsAuthHeaders(),
    } as RequestInit);
    const text = await res.text();
    if (!res.ok) throw new Error(`onlyup: GET ${path} falhou (${res.status}): ${text.slice(0, 300)}`);
    return JSON.parse(text) as Record<string, unknown>;
  }

  return {
    providerName: 'onlyup',
    async cashIn(input: CashInInput): Promise<CashInResult> {
      const devedor: Record<string, string> = { nome: input.payer.name };
      const doc = input.payer.document.replace(/\D/g, '');
      if (doc.length === 11) devedor.cpf = doc;
      else if (doc.length === 14) devedor.cnpj = doc;

      const { status, json } = await pixPost('/cob', {
        chave: cfg.pixKey,
        calendario: { expiracao: 3600 },
        devedor,
        valor: { original: centsToDecimal(input.amountCents) },
        infoAdicionais: [{ nome: 'ref', valor: input.externalId }],
      });

      if (status < 200 || status >= 300) {
        throw new Error(`onlyup: cashIn falhou (${status}): ${JSON.stringify(json).slice(0, 300)}`);
      }

      const txid = String(json.txid ?? '');
      // OnlyUp usa "pixCopiaECola" (padrão BACEN); fallback para variações
      const copyPaste = String(json.pixCopiaECola ?? json.pixCopyPaste ?? json.brCode ?? '');

      if (!txid || !copyPaste) {
        throw new Error(`onlyup: cashIn resposta sem txid ou pixCopiaECola: ${JSON.stringify(json).slice(0, 300)}`);
      }

      return { providerRef: `in:${txid}`, copyPaste, gatewayFeeCents: null };
    },

    async cashOut(input: CashOutInput): Promise<CashOutResult> {
      if (!input.recipientDocument?.trim()) {
        throw new Error('onlyup: creditorDocument é obrigatório pra transferência por chave PIX');
      }
      const { status, json } = await accountsPost(
        '/pix/payments/dict',
        {
          pixKey: input.pixKey,
          creditorDocument: input.recipientDocument.replace(/\D/g, ''),
          payment: { amount: centsToDecimal(input.amountCents), currency: 'BRL' },
          ...(input.description ? { description: input.description } : {}),
          priority: 'HIGH',
        },
        { 'x-idempotency-key': input.externalId },
      );

      if (status === 409) {
        // idempotência: já existe com essa chave
        return { providerRef: `out:${input.externalId}`, status: 'pending' };
      }

      if (status < 200 || status >= 300) {
        throw new Error(`onlyup: cashOut falhou (${status}): ${JSON.stringify(json).slice(0, 300)}`);
      }

      // OnlyUp não documenta o nome do campo do ID dela na resposta do POST — tenta os
      // candidatos usuais. Guardar esse ID é o que permite casar o webhook de confirmação
      // depois, quando ela ecoa o próprio ID em vez do nosso x-idempotency-key.
      const onlyUpId = json.id ?? json.transactionId ?? json.paymentId ?? json.txId;
      const providerRef = onlyUpId != null ? `out:${onlyUpId}` : `out:${input.externalId}`;

      // 202 Accepted — assíncrono; status real vem via webhook
      return { providerRef, status: 'pending' };
    },

    async getBalance(): Promise<BalanceResult> {
      // Tenta múltiplos endpoints — OnlyUp não documenta o endpoint de saldo.
      const paths = ['/accounts/balances/', '/accounts/balance/', '/balance/', '/conta/saldo'];
      for (const path of paths) {
        try {
          const json = await accountsGet(path);
          const raw = json.balance ?? json.available ?? json.saldo ?? json.availableBalance ?? json.saldoDisponivel;
          if (raw != null) {
            console.log(`[onlyup] getBalance OK via ${path}: raw=${raw}`);
            return { availableCents: decimalToCents(raw) };
          }
        } catch (e) {
          console.warn(`[onlyup] getBalance path ${path} falhou:`, (e as Error).message?.slice(0, 200));
        }
      }
      // Nenhum endpoint funcionou — retorna 0 com aviso
      console.error('[onlyup] getBalance: nenhum endpoint retornou saldo');
      return { availableCents: 0 };
    },

    async decode(_copyPaste: string): Promise<DecodeResult> {
      throw new Error('onlyup: decode QR não suportado — use GGPix para decodificar');
    },

    async getTransaction(providerRef: string): Promise<ProviderTx> {
      // providerRef: "in:{txid}" para cash-in, "out:{externalId}" para cash-out
      const [prefix, ...rest] = providerRef.split(':');
      const id = rest.join(':');

      if (prefix === 'in') {
        const json = await pixGet(`/cob/${encodeURIComponent(id)}`);
        const valorObj = (json.valor ?? {}) as Record<string, unknown>;
        const pixEntry = Array.isArray(json.pix) ? (json.pix as Array<Record<string, unknown>>)[0] : null;
        const pagador = (pixEntry?.pagador ?? null) as Record<string, unknown> | null;
        return {
          providerRef,
          type: 'PIX_IN',
          status: mapStatus(json.status),
          amountCents: decimalToCents(valorObj.original ?? valorObj.valor),
          gatewayFeeCents: null,
          netAmountCents: null,
          endToEndId: json.endToEndId != null ? String(json.endToEndId) : null,
          paidAt: pixEntry?.horario != null ? String(pixEntry.horario) : null,
          counterparty: pagador ? {
            name: pagador.nome != null ? String(pagador.nome) : null,
            document: (pagador.cpf ?? pagador.cnpj) != null ? String(pagador.cpf ?? pagador.cnpj) : null,
            bankName: null,
          } : null,
        };
      }

      // "out:{externalId}"
      const json = await accountsGet(`/pix/payments/idempotencyKey/${encodeURIComponent(id)}`);
      const creditor = (json.creditorAccount ?? json.favorecido ?? null) as Record<string, unknown> | null;
      return {
        providerRef,
        type: 'PIX_OUT',
        status: mapStatus(json.status),
        amountCents: decimalToCents(json.amount ?? json.valor),
        gatewayFeeCents: null,
        netAmountCents: null,
        endToEndId: json.endToEndId != null ? String(json.endToEndId) : null,
        paidAt: json.completedAt != null ? String(json.completedAt) : json.finishedAt != null ? String(json.finishedAt) : null,
        counterparty: creditor ? {
          name: creditor.name != null ? String(creditor.name) : creditor.nome != null ? String(creditor.nome) : null,
          document: creditor.document != null ? String(creditor.document) : (creditor.cpf ?? creditor.cnpj) != null ? String(creditor.cpf ?? creditor.cnpj) : null,
          bankName: creditor.bankName != null ? String(creditor.bankName) : null,
        } : null,
      };
    },
  };
}

import dns from 'node:dns';
import { createMockBspay } from './mock';
import { createRealBspay } from './real';
import type { BspayClient } from './types';

// BSPay (Cloudflare) resolve via IPv6, mas a whitelist de IP da credencial só aceita IPv4 —
// força resolução IPv4 para que o IP de saída bata com o cadastrado no Dashboard.
dns.setDefaultResultOrder('ipv4first');

const hasRealCreds = !!(process.env.BSPAY_CLIENT_ID && process.env.BSPAY_CLIENT_SECRET);

export const bspay: BspayClient = hasRealCreds
  ? createRealBspay({
      baseUrl: process.env.BSPAY_BASE_URL ?? 'https://api.bspay.co/v2',
      clientId: process.env.BSPAY_CLIENT_ID!,
      clientSecret: process.env.BSPAY_CLIENT_SECRET!,
      postbackUrl: process.env.BSPAY_WEBHOOK_TOKEN
        ? `${process.env.APP_URL}/api/webhook/bspay/${process.env.BSPAY_WEBHOOK_TOKEN}`
        : `${process.env.APP_URL}/api/webhook/bspay`,
      cashoutSigningKey: process.env.BSPAY_CASHOUT_SIGNING_KEY,
      // BSPay tem whitelist de IP; o egress do serverless é dinâmico. Roteamos as
      // chamadas pela Fixie (proxy de IP estático cadastrado no Dashboard da BSPay).
      proxyUrl: process.env.FIXIE_URL,
    })
  : createMockBspay();

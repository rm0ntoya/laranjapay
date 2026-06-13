import { createMockBspay } from './mock';
import { createRealBspay } from './real';
import type { BspayClient } from './types';

const hasRealCreds = !!(process.env.BSPAY_CLIENT_ID && process.env.BSPAY_CLIENT_SECRET);

export const bspay: BspayClient = hasRealCreds
  ? createRealBspay({
      baseUrl: process.env.BSPAY_BASE_URL ?? 'https://api.bspay.co/v2',
      clientId: process.env.BSPAY_CLIENT_ID!,
      clientSecret: process.env.BSPAY_CLIENT_SECRET!,
      postbackUrl: `${process.env.APP_URL}/api/webhooks/bspay/${process.env.BSPAY_WEBHOOK_TOKEN}`,
    })
  : createMockBspay();

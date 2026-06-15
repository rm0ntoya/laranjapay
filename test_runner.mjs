import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from './src/test/db.js';
import { POST } from './app/api/webhooks/bspay/[token]/route.js';

const TOKEN = process.env.BSPAY_WEBHOOK_TOKEN;

function webhookRequest(token, body) {
  return new Request(`http://localhost/api/webhooks/bspay/${token}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
}

describe('webhook error handling', () => {
  it('throws when unknown external_id', async () => {
    const body = {
      requestBody: {
        transactionType: 'RECEIVEPIX',
        transactionId: 'tx-bspay-unknown-1',
        external_id: '00000000-0000-0000-0000-000000000000',
        amount: 100.0,
        paymentType: 'PIX',
        status: 'PAID',
      },
    };
    try {
      const res = await POST(webhookRequest(TOKEN, body), { params: Promise.resolve({ token: TOKEN }) });
      console.log('Status:', res.status);
      const json = await res.json();
      console.log('Response:', json);
    } catch (e) {
      console.log('ERROR THROWN:', e.constructor.name, e.message);
    }
  });
});

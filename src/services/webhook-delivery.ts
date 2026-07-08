import { eq, and, lte, isNull, lt } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { webhookDeliveries, apiApps } from '@/db/schema';
import { signWebhookPayload, decryptSigningKey } from '@/lib/api-signature';
import { assertSafeWebhookUrl } from '@/lib/ssrf-guard';
import { randomUUID } from 'node:crypto';

const RETRY_DELAYS_MS = [0, 1_000, 5_000, 30_000, 120_000, 600_000];

export async function enqueueWebhook(
  db: DB,
  appId: string,
  event: string,
  payload: Record<string, unknown>,
  targetUrl: string,
): Promise<void> {
  await db.insert(webhookDeliveries).values({ appId, event, payload, targetUrl });
}

export async function deliverPendingWebhooks(db: DB): Promise<void> {
  const now = new Date();
  const encKey = process.env.APP_ENCRYPTION_KEY ?? '';

  const pending = await db
    .select({ d: webhookDeliveries, signingKeyHash: apiApps.signingKeyHash })
    .from(webhookDeliveries)
    .innerJoin(apiApps, eq(webhookDeliveries.appId, apiApps.id))
    .where(
      and(
        isNull(webhookDeliveries.deliveredAt),
        lte(webhookDeliveries.nextAttemptAt, now),
        lt(webhookDeliveries.attempts, 6),
      ),
    )
    .limit(50);

  await Promise.all(pending.map(async ({ d, signingKeyHash }) => {
    const webhookId = randomUUID();
    const timestamp = Math.floor(Date.now() / 1000);
    const bodyStr = JSON.stringify({
      ...(d.payload as Record<string, unknown>),
      event: d.event,
      timestamp: new Date().toISOString(),
    });

    const signingKeyPlain = encKey ? await decryptSigningKey(signingKeyHash, encKey) : null;
    const signature = signingKeyPlain ? signWebhookPayload(bodyStr, signingKeyPlain) : '';

    const newAttempts = d.attempts + 1;
    const nextDelay = RETRY_DELAYS_MS[newAttempts] ?? null;
    const nextAttemptAt = nextDelay !== null ? new Date(Date.now() + nextDelay) : new Date(Date.now() + 600_000);

    try {
      await assertSafeWebhookUrl(d.targetUrl);
      const resp = await fetch(d.targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Event': d.event,
          'X-Webhook-Id': webhookId,
          'X-Webhook-Timestamp': String(timestamp),
          'X-Webhook-Signature': signature,
        },
        body: bodyStr,
        signal: AbortSignal.timeout(10_000),
      });

      if (resp.ok) {
        await db.update(webhookDeliveries)
          .set({ deliveredAt: new Date(), attempts: newAttempts })
          .where(eq(webhookDeliveries.id, d.id));
      } else {
        await db.update(webhookDeliveries).set({
          attempts: newAttempts,
          lastError: `HTTP ${resp.status}`,
          nextAttemptAt,
        }).where(eq(webhookDeliveries.id, d.id));
      }
    } catch (err) {
      await db.update(webhookDeliveries).set({
        attempts: newAttempts,
        lastError: String(err),
        nextAttemptAt,
      }).where(eq(webhookDeliveries.id, d.id));
    }
  }));
}

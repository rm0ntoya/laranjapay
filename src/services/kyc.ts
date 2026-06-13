import { eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import type { DiditClient } from '@/src/lib/didit/client';
import { kycSessions, users, webhookEventos } from '@/src/db/schema';
import { mapDiditStatus } from '@/src/lib/didit/status';
import { NotFoundError } from '@/src/lib/errors';
import { criarNotificacao } from '@/src/services/notificacoes';

export interface StartKycInput {
  userId: string;
  email?: string;
  appUrl: string;
}

export interface StartKycResult {
  url: string | null;
  alreadyApproved?: boolean;
}

export async function startKyc(db: DB, didit: DiditClient, input: StartKycInput): Promise<StartKycResult> {
  const [u] = await db.select().from(users).where(eq(users.id, input.userId));
  if (!u) throw new NotFoundError('usuário não encontrado');
  if (u.kycStatus === 'approved') return { url: null, alreadyApproved: true };

  const session = await didit.createSession({
    vendorData: input.userId,
    callback: `${input.appUrl}/onboarding/retorno`,
    email: input.email,
  });

  await db.insert(kycSessions)
    .values({ userId: input.userId, diditSessionId: session.sessionId, diditStatus: session.status, url: session.url, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: kycSessions.userId,
      set: { diditSessionId: session.sessionId, diditStatus: session.status, url: session.url, updatedAt: new Date() },
    });

  if (u.kycStatus !== 'in_review') {
    await db.update(users).set({ kycStatus: 'pending' }).where(eq(users.id, input.userId));
  }

  return { url: session.url };
}

export interface KycWebhookEvent {
  eventId: string;
  vendorData: string;
  status: string;
  sessionId: string;
  decision?: unknown;
}

export async function processKycWebhook(db: DB, ev: KycWebhookEvent): Promise<{ processed: boolean }> {
  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: `didit:${ev.eventId}` })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false };

    const internal = mapDiditStatus(ev.status);
    await tx.update(kycSessions)
      .set({ diditStatus: ev.status, decisionSummary: ev.decision ?? null, updatedAt: new Date() })
      .where(eq(kycSessions.userId, ev.vendorData));
    await tx.update(users).set({ kycStatus: internal }).where(eq(users.id, ev.vendorData));

    if (internal === 'approved') {
      await criarNotificacao(tx, ev.vendorData, {
        tipo: 'kyc_aprovado',
        titulo: 'Verificação aprovada',
        mensagem: 'Sua verificação de identidade foi aprovada. Agora você pode enviar PIX.',
      });
    } else if (internal === 'rejected') {
      await criarNotificacao(tx, ev.vendorData, {
        tipo: 'kyc_rejeitado',
        titulo: 'Verificação não aprovada',
        mensagem: 'Sua verificação de identidade não foi aprovada. Você pode tentar novamente em Configurações.',
      });
    }

    return { processed: true };
  });
}

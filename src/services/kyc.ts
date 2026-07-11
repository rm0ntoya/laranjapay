import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { DiditClient } from '@/lib/didit/client';
import { kycSessions, users, webhookEventos } from '@/db/schema';
import { mapDiditStatus } from '@/lib/didit/status';
import { NotFoundError } from '@/lib/errors';
import { criarNotificacao } from '@/services/notificacoes';
import { isKycEnabled } from '@/services/platform-settings';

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
  // KYC desativado globalmente (admin.configuracoes) — nunca chama o Didit.
  // Sinaliza "alreadyApproved" pro caller (wizard de cadastro / página de
  // onboarding) seguir em frente sem verificação, mesmo sinal que já é
  // tratado quando o usuário individual está aprovado.
  if (!(await isKycEnabled(db))) return { url: null, alreadyApproved: true };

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

    const [u] = await tx.select({ email: users.email, fullName: users.fullName })
      .from(users).where(eq(users.id, ev.vendorData));

    if (internal === 'approved') {
      const titulo = 'Verificação aprovada';
      const mensagem = 'Sua verificação de identidade foi aprovada. Agora você pode enviar PIX.';
      await criarNotificacao(tx, ev.vendorData, { tipo: 'kyc_aprovado', titulo, mensagem });
      const { sendPushToUser } = await import('@/services/push');
      await sendPushToUser(tx as unknown as DB, ev.vendorData, titulo, mensagem).catch(console.error);
      const { sendWebPushToUser } = await import('@/services/web-push');
      await sendWebPushToUser(tx as unknown as DB, ev.vendorData, titulo, mensagem).catch(console.error);
      if (u?.email) {
        const { sendKycApprovedEmail } = await import('@/lib/email/send');
        await sendKycApprovedEmail(u.email, u.fullName ?? 'Usuário').catch(console.error);
      }
    } else if (internal === 'rejected') {
      const titulo = 'Verificação não aprovada';
      const mensagem = 'Sua verificação de identidade não foi aprovada. Você pode tentar novamente em Configurações.';
      await criarNotificacao(tx, ev.vendorData, { tipo: 'kyc_rejeitado', titulo, mensagem });
      const { sendPushToUser } = await import('@/services/push');
      await sendPushToUser(tx as unknown as DB, ev.vendorData, titulo, mensagem).catch(console.error);
      const { sendWebPushToUser } = await import('@/services/web-push');
      await sendWebPushToUser(tx as unknown as DB, ev.vendorData, titulo, mensagem).catch(console.error);
      const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
      if (u?.email) {
        const { sendKycRejectedEmail } = await import('@/lib/email/send');
        await sendKycRejectedEmail(
          u.email,
          u.fullName ?? 'Usuário',
          `${appUrl}/app/config/seguranca?contestar=1`,
        ).catch(console.error);
      }
    }

    return { processed: true };
  });
}

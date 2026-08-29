import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const startKycFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { startKyc } = await import('@/services/kyc');
    const { getDidit } = await import('@/lib/didit/instance');
    const { eq } = await import('drizzle-orm');
    const { users } = await import('@/db/schema');

    const db = getDb();
    const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, context.userId));
    const didit = await getDidit();

    return startKyc(db, didit, {
      userId: context.userId,
      email: u?.email,
      appUrl: process.env.APP_URL!,
    });
  });

export const contestarKycFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ mensagem: z.string().min(10).max(1000) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const db = getDb();
    const { eq } = await import('drizzle-orm');
    const { users } = await import('@/db/schema');
    const [u] = await db.select({ email: users.email, fullName: users.fullName, kycStatus: users.kycStatus })
      .from(users).where(eq(users.id, context.userId));

    if (!u) throw new Error('usuário não encontrado');
    if (u.kycStatus !== 'rejected') throw new Error('KYC não está reprovado');

    const supportEmail = process.env.SUPPORT_EMAIL ?? 'suporte@laranja.site';
    const { getTransporter, smtpFrom } = await import('@/lib/email/smtp');
    const t = getTransporter();
    await t.sendMail({
      from: smtpFrom(),
      to: supportEmail,
      replyTo: u.email,
      subject: `[Contestação KYC] ${u.fullName ?? u.email}`,
      text: `Usuário: ${u.fullName ?? 'N/A'}\nEmail: ${u.email}\nID: ${context.userId}\n\nMensagem:\n${data.mensagem}`,
      html: `<p><strong>Usuário:</strong> ${u.fullName ?? 'N/A'}<br><strong>Email:</strong> ${u.email}<br><strong>ID:</strong> ${context.userId}</p><p><strong>Mensagem:</strong></p><p>${data.mensagem.replace(/\n/g, '<br>')}</p>`,
    });

    return { ok: true };
  });

export const kycStatusFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { assertKycApproved } = await import('@/services/gating');
    try {
      await assertKycApproved(getDb(), context.userId);
      // userId volta para o cliente poder medir o desfecho do KYC sem uma
      // chamada extra — é o UUID interno, não PII.
      return { status: 'approved' as const, userId: context.userId };
    } catch {
      return { status: 'pending' as const, userId: context.userId };
    }
  });

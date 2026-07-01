import type { EmailContent, cobrancaEmailTemplate } from './templates';

async function deliver(to: string, content: EmailContent): Promise<void> {
  const { getTransporter, smtpFrom } = await import('./smtp');
  const t = getTransporter();
  await t.sendMail({ from: smtpFrom(), to, subject: content.subject, html: content.html, text: content.text });
}

export async function sendVerificationEmail(to: string, code: string): Promise<void> {
  const { verificationEmail } = await import('./templates');
  await deliver(to, verificationEmail(code));
}

export async function sendPasswordResetEmail(to: string, code: string): Promise<void> {
  const { passwordResetEmail } = await import('./templates');
  await deliver(to, passwordResetEmail(code));
}

export async function sendKycApprovedEmail(to: string, name: string): Promise<void> {
  const { kycApprovedEmail } = await import('./templates');
  await deliver(to, kycApprovedEmail(name));
}

export async function sendKycRejectedEmail(to: string, name: string, contestUrl: string): Promise<void> {
  const { kycRejectedEmail } = await import('./templates');
  await deliver(to, kycRejectedEmail(name, contestUrl));
}

export async function sendKycFeeAnnouncementEmail(to: string, name: string): Promise<void> {
  const { kycFeeAnnouncementEmail } = await import('./templates');
  await deliver(to, kycFeeAnnouncementEmail(name));
}

export async function sendCobrancaEmail(
  to: string,
  args: Parameters<typeof cobrancaEmailTemplate>[0],
): Promise<void> {
  const { cobrancaEmailTemplate } = await import('./templates');
  await deliver(to, cobrancaEmailTemplate(args));
}

export async function sendDeliveryEmail(to: string, args: {
  productName: string;
  buyerName: string | null;
  deliveryContent: string;
  customSubject?: string | null;
  customBody?: string | null;
}): Promise<void> {
  const { deliveryEmail } = await import('./templates');
  await deliver(to, deliveryEmail(args));
}

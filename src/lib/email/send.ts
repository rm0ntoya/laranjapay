import type { EmailContent, boletoEmailTemplate, boletoReminderEmail, cobrancaEmailTemplate, cobrancaReminderEmail, cobrancaThankYouEmail, partnerAccountSetupEmail, lovableCredentialEmail } from './templates';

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

export async function sendWelcomeEmail(to: string, name: string): Promise<void> {
  const { welcomeEmail } = await import('./templates');
  await deliver(to, welcomeEmail(name));
}

export async function sendLoginAlertEmail(to: string, name: string, opts: {
  ip: string | null;
  country: string | null;
  countryCode: string | null;
  userAgent: string | null;
  when: Date;
}): Promise<void> {
  const { loginAlertEmail } = await import('./templates');
  await deliver(to, loginAlertEmail(name, opts));
}

export async function sendTransferReceivedEmail(
  to: string,
  name: string,
  amountReais: number,
  contraparte?: string,
): Promise<void> {
  const { transferReceivedEmail } = await import('./templates');
  await deliver(to, transferReceivedEmail(name, amountReais, contraparte));
}

export async function sendCardSaleEmail(
  to: string,
  name: string,
  args: { valorReais: number; liquidoReais: number; payerName: string; holdDays: number },
): Promise<void> {
  const { cardSaleEmail } = await import('./templates');
  await deliver(to, cardSaleEmail(name, args));
}

export async function sendAccountDeactivatedEmail(to: string, name: string): Promise<void> {
  const { accountDeactivatedEmail } = await import('./templates');
  await deliver(to, accountDeactivatedEmail(name));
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

export async function sendCobrancaReminderEmail(
  to: string,
  args: Parameters<typeof cobrancaReminderEmail>[0],
): Promise<void> {
  const { cobrancaReminderEmail } = await import('./templates');
  await deliver(to, cobrancaReminderEmail(args));
}

export async function sendCobrancaThankYouEmail(
  to: string,
  args: Parameters<typeof cobrancaThankYouEmail>[0],
): Promise<void> {
  const { cobrancaThankYouEmail } = await import('./templates');
  await deliver(to, cobrancaThankYouEmail(args));
}

/** Envia um email de disparo em massa (Plano 2b, Task 4) com assunto e HTML crus
 *  fornecidos pelo admin — usa o mesmo `deliver()`/transporter/from-address de todo
 *  o resto deste arquivo, sem duplicar a configuração SMTP. `html` já deve vir com o
 *  rodapé de descadastro injetado (ver `injectUnsubscribeFooter` em
 *  `services/broadcast-email.ts`) — esta função só entrega, não injeta nada. */
export async function sendBroadcastEmail(to: string, subject: string, html: string): Promise<void> {
  await deliver(to, { subject, html, text: html.replace(/<[^>]+>/g, '') });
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

export async function sendLovableCredentialEmail(
  to: string,
  args: Parameters<typeof lovableCredentialEmail>[0],
): Promise<void> {
  const { lovableCredentialEmail } = await import('./templates');
  await deliver(to, lovableCredentialEmail(args));
}

export async function sendPartnerAccountSetupEmail(to: string, name: string, setupUrl: string): Promise<void> {
  const { partnerAccountSetupEmail } = await import('./templates');
  await deliver(to, partnerAccountSetupEmail(name, setupUrl));
}

export async function sendBoletoEmail(
  to: string,
  args: Parameters<typeof boletoEmailTemplate>[0],
): Promise<void> {
  const { boletoEmailTemplate } = await import('./templates');
  await deliver(to, boletoEmailTemplate(args));
}

export async function sendBoletoReminderEmail(
  to: string,
  args: Parameters<typeof boletoReminderEmail>[0],
): Promise<void> {
  const { boletoReminderEmail } = await import('./templates');
  await deliver(to, boletoReminderEmail(args));
}

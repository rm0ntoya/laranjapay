import type { EmailContent } from './templates';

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

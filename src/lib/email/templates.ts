export interface EmailContent { subject: string; html: string; text: string; }

const ORANGE = '#E25A12';

function shell(title: string, intro: string, code: string, footer: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f5f5f5;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:32px 0;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;border:1px solid #eee;">
        <tr><td style="background:${ORANGE};padding:24px 32px;">
          <span style="color:#fff;font-size:20px;font-weight:800;letter-spacing:-0.5px;">🍊 LaranjaPay</span>
        </td></tr>
        <tr><td style="padding:32px;">
          <h1 style="margin:0 0 8px;font-size:20px;color:#1a1a1a;">${title}</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#555;">${intro}</p>
          <div style="text-align:center;margin:8px 0 24px;">
            <div style="display:inline-block;background:#fff7f2;border:1px solid ${ORANGE}33;border-radius:12px;padding:18px 28px;">
              <span style="font-size:34px;font-weight:800;letter-spacing:8px;color:${ORANGE};font-family:monospace;">${code}</span>
            </div>
          </div>
          <p style="margin:0;font-size:12px;color:#999;">${footer}</p>
        </td></tr>
        <tr><td style="padding:16px 32px;border-top:1px solid #f0f0f0;">
          <p style="margin:0;font-size:11px;color:#aaa;">© ${new Date().getFullYear()} LaranjaPay. Este é um email automático.</p>
        </td></tr>
      </table>
    </td></tr>
  </table></body></html>`;
}

export function verificationEmail(code: string): EmailContent {
  return {
    subject: 'Verifique seu email — LaranjaPay',
    html: shell('Confirme seu email', 'Use o código abaixo para verificar sua conta LaranjaPay. Ele expira em 15 minutos.', code, 'Se você não criou esta conta, ignore este email.'),
    text: `Seu código de verificação LaranjaPay: ${code} (expira em 15 minutos).`,
  };
}

export function passwordResetEmail(code: string): EmailContent {
  return {
    subject: 'Redefinição de senha — LaranjaPay',
    html: shell('Redefinir senha', 'Use o código abaixo para redefinir sua senha. Ele expira em 15 minutos.', code, 'Se você não solicitou, ignore este email — sua senha segue a mesma.'),
    text: `Seu código de redefinição de senha LaranjaPay: ${code} (expira em 15 minutos).`,
  };
}

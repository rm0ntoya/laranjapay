export interface EmailContent { subject: string; html: string; text: string; }

const ORANGE = '#E25A12';
const ORANGE_DARK = '#C24A0E';
const INK = '#16181D';
const MUTED = '#6B7280';
const LINE = '#ECECEE';
const BG = '#F4F4F5';
const SUPPORT = 'suporte@laranja.site';

interface ShellOpts {
  preheader: string;
  title: string;
  intro: string;
  code: string;
  codeLabel: string;
  expiry: string;
  security: string;
}

/** Layout de email premium, à prova de cliente (tabelas + estilos inline). */
function shell(o: ShellOpts): string {
  const year = new Date().getFullYear();
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<title>${o.title}</title>
</head>
<body style="margin:0;padding:0;background:${BG};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${BG};font-size:1px;line-height:1px;">${o.preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};">
  <tr><td align="center" style="padding:40px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;">

      <!-- marca -->
      <tr><td style="padding:0 4px 20px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td style="vertical-align:middle;">
            <span style="display:inline-block;width:30px;height:30px;border-radius:9px;background:${ORANGE};color:#fff;text-align:center;line-height:30px;font-family:Arial,sans-serif;font-weight:800;font-size:16px;">L</span>
          </td>
          <td style="vertical-align:middle;padding-left:10px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:18px;font-weight:700;letter-spacing:-0.3px;color:${INK};">LaranjaPay</td>
        </tr></table>
      </td></tr>

      <!-- card -->
      <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:18px;overflow:hidden;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="height:4px;background:${ORANGE};background:linear-gradient(90deg,${ORANGE},${ORANGE_DARK});font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="padding:40px 40px 8px;">
            <h1 style="margin:0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.4px;color:${INK};">${o.title}</h1>
          </td></tr>
          <tr><td style="padding:12px 40px 0;">
            <p style="margin:0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:${MUTED};">${o.intro}</p>
          </td></tr>

          <!-- código -->
          <tr><td style="padding:28px 40px 4px;">
            <p style="margin:0 0 10px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:1px;color:${MUTED};">${o.codeLabel}</p>
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
              <td align="center" style="background:#FFF7F2;border:1px solid ${ORANGE}2E;border-radius:14px;padding:22px 16px;">
                <span style="font-family:'SF Mono',Menlo,Consolas,monospace;font-size:36px;font-weight:700;letter-spacing:12px;color:${ORANGE_DARK};padding-left:12px;">${o.code}</span>
              </td>
            </tr></table>
            <p style="margin:12px 0 0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;color:${MUTED};">${o.expiry}</p>
          </td></tr>

          <!-- nota de segurança -->
          <tr><td style="padding:24px 40px 36px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td style="border-top:1px solid ${LINE};padding-top:20px;">
                <p style="margin:0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:${MUTED};">${o.security}</p>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>

      <!-- rodapé -->
      <tr><td style="padding:24px 24px 0;text-align:center;">
        <p style="margin:0 0 6px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:${MUTED};">
          Precisa de ajuda? Fale com a gente em <a href="mailto:${SUPPORT}" style="color:${ORANGE_DARK};text-decoration:none;font-weight:600;">${SUPPORT}</a>
        </p>
        <p style="margin:0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#9AA0A6;">
          © ${year} LaranjaPay · Intermediadora de pagamentos<br>
          Você recebeu este email porque há uma conta associada a este endereço.
        </p>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>`;
}

export function verificationEmail(code: string): EmailContent {
  return {
    subject: 'Seu código de verificação — LaranjaPay',
    html: shell({
      preheader: `Seu código de verificação é ${code}. Expira em 15 minutos.`,
      title: 'Confirme seu endereço de email',
      intro: 'Boas-vindas à LaranjaPay! Para ativar sua conta e começar a receber e enviar pagamentos, confirme seu email com o código abaixo.',
      code,
      codeLabel: 'Código de verificação',
      expiry: 'Este código expira em 15 minutos.',
      security: 'Se você não criou uma conta na LaranjaPay, pode ignorar esta mensagem com segurança — nenhuma conta será ativada.',
    }),
    text: `Confirme seu email na LaranjaPay.\n\nSeu código de verificação: ${code}\nExpira em 15 minutos.\n\nSe você não criou esta conta, ignore este email.\n\n— LaranjaPay`,
  };
}

export function passwordResetEmail(code: string): EmailContent {
  return {
    subject: 'Redefinição de senha — LaranjaPay',
    html: shell({
      preheader: `Seu código para redefinir a senha é ${code}. Expira em 15 minutos.`,
      title: 'Redefinição de senha',
      intro: 'Recebemos um pedido para redefinir a senha da sua conta LaranjaPay. Use o código abaixo para criar uma nova senha.',
      code,
      codeLabel: 'Código de redefinição',
      expiry: 'Este código expira em 15 minutos.',
      security: 'Se você não solicitou a redefinição, ignore este email — sua senha atual continua válida e segura. Recomendamos ativar a verificação em duas etapas (2FA) nas configurações.',
    }),
    text: `Redefinição de senha — LaranjaPay.\n\nSeu código: ${code}\nExpira em 15 minutos.\n\nSe você não solicitou, ignore este email; sua senha continua a mesma.\n\n— LaranjaPay`,
  };
}

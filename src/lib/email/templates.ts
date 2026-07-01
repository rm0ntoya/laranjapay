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

export function deliveryEmail(args: {
  productName: string;
  buyerName: string | null;
  deliveryContent: string;
  customSubject?: string | null;
  customBody?: string | null;
}): EmailContent {
  const subject = args.customSubject ?? `Seu acesso chegou! 🎉`;
  if (args.customBody) {
    const html = args.customBody
      .replace(/\{\{nome\}\}/g, args.buyerName ?? 'Cliente')
      .replace(/\{\{produto\}\}/g, args.productName)
      .replace(/\{\{entrega\}\}/g, args.deliveryContent);
    return { subject, html, text: html.replace(/<[^>]+>/g, '') };
  }
  const name = args.buyerName ?? 'Cliente';
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px">
      <h1 style="color:#1a1a1a;font-size:24px;margin-bottom:8px">🎉 Pagamento confirmado!</h1>
      <p style="color:#555;font-size:16px">Olá ${name}, seu pagamento por <strong>${args.productName}</strong> foi recebido.</p>
      <div style="background:#f8f8f8;border-radius:8px;padding:20px;margin:20px 0;border-left:4px solid #10b981">
        <p style="font-weight:700;color:#1a1a1a;margin:0 0 8px">O que você recebeu:</p>
        <p style="color:#333;white-space:pre-wrap;margin:0">${args.deliveryContent}</p>
      </div>
      <p style="color:#999;font-size:12px;margin-top:24px">LaranjaPay · Pagamentos seguros</p>
    </div>
  `;
  const text = `Pagamento confirmado! Olá ${name}, seu pagamento por ${args.productName} foi confirmado.\n\nO que você recebeu:\n${args.deliveryContent}`;
  return { subject, html, text };
}

export function kycApprovedEmail(name: string): EmailContent {
  const subject = '✅ Sua verificação foi aprovada — LaranjaPay';
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px 24px">
      <div style="background:#10b981;width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin-bottom:24px">
        <span style="color:#fff;font-size:28px">✓</span>
      </div>
      <h1 style="color:#1a1a1a;font-size:22px;margin:0 0 12px">Verificação aprovada!</h1>
      <p style="color:#555;font-size:16px;line-height:1.6">Olá ${name}, sua identidade foi verificada com sucesso.</p>
      <p style="color:#555;font-size:16px;line-height:1.6">Agora você tem acesso completo à plataforma e pode enviar e receber PIX normalmente.</p>
      <a href="${process.env.APP_URL ?? 'https://www.laranja.site'}/app"
         style="display:inline-block;background:#10b981;color:#fff;text-decoration:none;padding:14px 28px;border-radius:8px;font-weight:700;font-size:16px;margin-top:16px">
        Acessar minha conta →
      </a>
      <p style="color:#999;font-size:12px;margin-top:32px">LaranjaPay · Pagamentos seguros</p>
    </div>
  `;
  const text = `Verificação aprovada! Olá ${name}, sua identidade foi verificada com sucesso. Acesse: ${process.env.APP_URL ?? 'https://www.laranja.site'}/app`;
  return { subject, html, text };
}

export function kycRejectedEmail(name: string, contestUrl: string): EmailContent {
  const subject = '⚠️ Verificação não aprovada — LaranjaPay';
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px 24px">
      <div style="background:#f59e0b;width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin-bottom:24px">
        <span style="color:#fff;font-size:28px">!</span>
      </div>
      <h1 style="color:#1a1a1a;font-size:22px;margin:0 0 12px">Verificação não aprovada</h1>
      <p style="color:#555;font-size:16px;line-height:1.6">Olá ${name}, infelizmente sua verificação de identidade não foi aprovada.</p>
      <p style="color:#555;font-size:16px;line-height:1.6">Você pode tentar novamente acessando suas configurações de conta.</p>
      <div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:16px;margin:20px 0">
        <p style="color:#92400e;font-size:14px;margin:0;font-weight:600">Acredita que houve um erro?</p>
        <p style="color:#92400e;font-size:14px;margin:8px 0 0">Se você acredita que a reprovação foi um equívoco, pode solicitar uma revisão manual por nosso time.</p>
      </div>
      <a href="${contestUrl}"
         style="display:inline-block;background:#1a1a1a;color:#fff;text-decoration:none;padding:14px 28px;border-radius:8px;font-weight:700;font-size:16px;margin-top:8px">
        Contestar reprovação
      </a>
      <p style="color:#999;font-size:12px;margin-top:32px">LaranjaPay · Pagamentos seguros</p>
    </div>
  `;
  const text = `Verificação não aprovada. Olá ${name}. Para contestar, acesse: ${contestUrl}`;
  return { subject, html, text };
}

interface AnnouncementOpts {
  preheader: string;
  title: string;
  intro: string;
  bulletsTitle: string;
  bullets: string[];
  highlight?: { label: string; value: string; caption: string };
  ctaLabel: string;
  ctaUrl: string;
}

/** Layout de comunicado/anúncio — mesma marca do shell(), sem caixa de código, com lista + CTA. */
function announcementShell(o: AnnouncementOpts): string {
  const year = new Date().getFullYear();
  const bullets = o.bullets
    .map(
      (b) => `<tr><td style="padding:0 0 10px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="vertical-align:top;padding-right:10px;"><span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${ORANGE};margin-top:8px;"></span></td>
        <td style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:${INK};">${b}</td>
      </tr></table></td></tr>`,
    )
    .join('');
  const highlight = o.highlight
    ? `<tr><td style="padding:22px 40px 4px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
          <td align="center" style="background:#FFF7F2;border:1px solid ${ORANGE}2E;border-radius:14px;padding:20px 16px;">
            <p style="margin:0 0 4px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:1px;color:${MUTED};">${o.highlight.label}</p>
            <span style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:30px;font-weight:800;color:${ORANGE_DARK};">${o.highlight.value}</span>
            <p style="margin:6px 0 0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;color:${MUTED};">${o.highlight.caption}</p>
          </td>
        </tr></table>
      </td></tr>`
    : '';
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

      <tr><td style="padding:0 4px 20px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td style="vertical-align:middle;">
            <span style="display:inline-block;width:30px;height:30px;border-radius:9px;background:${ORANGE};color:#fff;text-align:center;line-height:30px;font-family:Arial,sans-serif;font-weight:800;font-size:16px;">L</span>
          </td>
          <td style="vertical-align:middle;padding-left:10px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:18px;font-weight:700;letter-spacing:-0.3px;color:${INK};">LaranjaPay</td>
        </tr></table>
      </td></tr>

      <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:18px;overflow:hidden;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="height:4px;background:${ORANGE};background:linear-gradient(90deg,${ORANGE},${ORANGE_DARK});font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="padding:40px 40px 8px;">
            <h1 style="margin:0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.4px;color:${INK};">${o.title}</h1>
          </td></tr>
          <tr><td style="padding:12px 40px 0;">
            <p style="margin:0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:${MUTED};">${o.intro}</p>
          </td></tr>

          ${highlight}

          <tr><td style="padding:26px 40px 4px;">
            <p style="margin:0 0 12px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:1px;color:${MUTED};">${o.bulletsTitle}</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${bullets}</table>
          </td></tr>

          <tr><td style="padding:20px 40px 40px;">
            <table role="presentation" cellpadding="0" cellspacing="0"><tr>
              <td style="border-radius:12px;background:linear-gradient(90deg,${ORANGE},${ORANGE_DARK});">
                <a href="${o.ctaUrl}" style="display:inline-block;padding:14px 28px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;color:#fff;text-decoration:none;">${o.ctaLabel}</a>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>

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

export function kycFeeAnnouncementEmail(name: string): EmailContent {
  const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
  const subject = 'Novidades na LaranjaPay: sem verificação de documentos e taxa única de R$ 0,50';
  const html = announcementShell({
    preheader: 'Conta aprovada na hora, taxa fixa de R$ 0,50 por transação e premiação para quem chegar primeiro a R$ 1.000.',
    title: `Olá, ${name} — temos novidades boas 🍊`,
    intro: 'Simplificamos a LaranjaPay pra você focar no que importa: receber e enviar dinheiro sem fricção.',
    bulletsTitle: 'O que mudou',
    bullets: [
      '<strong>Sem verificação de documentos.</strong> Sua conta agora é aprovada automaticamente — sem selfie, sem envio de documento, sem espera.',
      '<strong>Taxa única e fixa de R$ 0,50 por transação</strong>, independente do valor movimentado. Sem percentual, sem letra miúda.',
      '<strong>Premiação para os 5 primeiros.</strong> Os 5 primeiros usuários a movimentar R$ 1.000 na plataforma ganham uma pulseira + garrafa LaranjaPay exclusivas e personalizadas.',
    ],
    highlight: { label: 'Nova taxa por transação', value: 'R$ 0,50', caption: 'fixo, para qualquer valor enviado ou recebido' },
    ctaLabel: 'Acessar minha conta →',
    ctaUrl: `${appUrl}/app`,
  });
  const text = `Olá, ${name}!

Novidades na LaranjaPay:

- Sem verificação de documentos: sua conta é aprovada automaticamente.
- Taxa única e fixa de R$ 0,50 por transação, independente do valor.
- Premiação: os 5 primeiros usuários a movimentar R$ 1.000 na plataforma ganham uma pulseira + garrafa LaranjaPay exclusivas e personalizadas.

Acesse sua conta: ${appUrl}/app

— LaranjaPay`;
  return { subject, html, text };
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

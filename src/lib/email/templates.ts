import laranjaPayLogoUrl from '@/assets/laranajapay-logo.png';
import laranjaPayPremioUrl from '@/assets/laranajapay-premio.png';

export interface EmailContent { subject: string; html: string; text: string; }

const ORANGE = '#E25A12';
const ORANGE_DARK = '#C24A0E';
const INK = '#16181D';
const MUTED = '#6B7280';
const LINE = '#ECECEE';
const BG = '#F4F4F5';
const SUPPORT = 'suporte@laranja.site';

/** Emails não têm noção de domínio relativo — garante URL absoluta pros assets do build. */
function absAsset(url: string): string {
  if (url.startsWith('http')) return url;
  const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
  return `${appUrl}${url}`;
}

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
        <img src="${absAsset(laranjaPayLogoUrl)}" width="150" alt="LaranjaPay" style="display:block;height:auto;max-width:150px;">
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

interface ContentShellOpts {
  preheader: string;
  title: string;
  /** Parágrafos já em HTML (cada um vira um <p> na mesma tipografia do shell()). */
  bodyParagraphs: string[];
  iconEmoji: string;
  /** Cor de fundo do círculo do ícone — verde=sucesso, âmbar=atenção, laranja=neutro/marca. */
  iconColor: string;
  ctaLabel?: string;
  ctaUrl?: string;
  /** Nota pequena abaixo do CTA (ou do corpo, se não houver CTA) — prazo de expiração, aviso de segurança etc. */
  footNote?: string;
}

/** Layout de email de conteúdo (ícone + título + texto + CTA opcional) — mesma marca/rodapé
 *  do shell() acima, mas sem a caixa de código. Usado pelos emails transacionais que não
 *  giram em torno de um código (boas-vindas, KYC, PIX recebido, conta desativada etc). */
function contentShell(o: ContentShellOpts): string {
  const year = new Date().getFullYear();
  const paragraphs = o.bodyParagraphs
    .map((p) => `<p style="margin:0 0 12px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:${MUTED};">${p}</p>`)
    .join('');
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
        <img src="${absAsset(laranjaPayLogoUrl)}" width="150" alt="LaranjaPay" style="display:block;height:auto;max-width:150px;">
      </td></tr>

      <!-- card -->
      <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:18px;overflow:hidden;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="height:4px;background:linear-gradient(90deg,${ORANGE},${ORANGE_DARK});font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="padding:36px 40px 0;">
            <span style="display:inline-block;width:48px;height:48px;line-height:48px;border-radius:9999px;background:${o.iconColor};color:#fff;text-align:center;font-size:24px;">${o.iconEmoji}</span>
          </td></tr>
          <tr><td style="padding:16px 40px 0;">
            <h1 style="margin:0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.4px;color:${INK};">${o.title}</h1>
          </td></tr>
          <tr><td style="padding:12px 40px 0;">
            ${paragraphs}
          </td></tr>
          ${o.ctaUrl ? `<tr><td style="padding:16px 40px 4px;">
            <a href="${o.ctaUrl}" style="display:inline-block;background:${ORANGE};color:#fff;text-decoration:none;padding:14px 28px;border-radius:12px;font-weight:700;font-size:15px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">${o.ctaLabel}</a>
          </td></tr>` : ''}
          ${o.footNote ? `<tr><td style="padding:20px 40px 36px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td style="border-top:1px solid ${LINE};padding-top:16px;">
                <p style="margin:0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:${MUTED};">${o.footNote}</p>
              </td>
            </tr></table>
          </td></tr>` : `<tr><td style="padding-bottom:32px;">&nbsp;</td></tr>`}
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
  const html = contentShell({
    preheader: `Seu pagamento por ${args.productName} foi confirmado.`,
    title: 'Pagamento confirmado!',
    iconEmoji: '🎉',
    iconColor: '#10B981',
    bodyParagraphs: [
      `Olá ${name}, seu pagamento por <strong>${args.productName}</strong> foi recebido.`,
      `<strong>O que você recebeu:</strong><br><span style="white-space:pre-wrap;">${args.deliveryContent}</span>`,
    ],
  });
  const text = `Pagamento confirmado! Olá ${name}, seu pagamento por ${args.productName} foi confirmado.\n\nO que você recebeu:\n${args.deliveryContent}`;
  return { subject, html, text };
}

/** Email de entrega da conta Lovable vendida por link de pagamento.
 *  O aviso do vínculo de dispositivo é obrigatório: o primeiro login prende a conta
 *  àquela máquina para sempre, e só o dono consegue desfazer pelo painel. */
export function lovableCredentialEmail(args: {
  email: string;
  password: string;
  accessExpiresAt: Date | null;
  extensionUrl: string;
  buyerName: string | null;
}): EmailContent {
  const nome = args.buyerName ?? 'Cliente';
  const validade = args.accessExpiresAt
    ? args.accessExpiresAt.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    : 'Vitalício';

  const credencial = `
    <div style="background:#111;border:1px solid #2a2a2a;border-radius:12px;padding:16px;margin:8px 0;">
      <div style="color:#9a9a9a;font-size:12px;">E-mail</div>
      <div style="color:#fff;font-size:16px;font-weight:600;">${args.email}</div>
      <div style="color:#9a9a9a;font-size:12px;margin-top:12px;">Senha</div>
      <div style="color:#FF6A00;font-size:16px;font-weight:700;font-family:monospace;">${args.password}</div>
      <div style="color:#9a9a9a;font-size:12px;margin-top:12px;">Validade do acesso</div>
      <div style="color:#fff;font-size:16px;font-weight:600;">${validade}</div>
    </div>`;

  const botao = args.extensionUrl
    ? `<p style="margin:20px 0;"><a href="${args.extensionUrl}" style="background:#FF6A00;color:#050505;font-weight:700;padding:12px 22px;border-radius:10px;text-decoration:none;display:inline-block;">Baixar a extensão</a></p>`
    : '';

  const html = contentShell({
    preheader: 'Sua conta dos Créditos Infinitos Lovable está pronta.',
    title: 'Sua conta está pronta!',
    iconEmoji: '⚡',
    iconColor: '#FF6A00',
    bodyParagraphs: [
      `Olá ${nome}, seu pagamento foi confirmado e sua conta da extensão de créditos infinitos da Lovable já está ativa.`,
      credencial,
      botao,
      '<strong>Importante:</strong> o primeiro dispositivo que entrar nesta conta fica vinculado a ela permanentemente. Faça o primeiro login no computador em que você vai usar a extensão.',
      'Guarde este e-mail: a senha não é exibida em nenhum outro lugar e não existe recuperação automática.',
    ],
  });

  const text = [
    `Sua conta está pronta! Olá ${nome}, seu pagamento foi confirmado.`,
    ``,
    `E-mail: ${args.email}`,
    `Senha: ${args.password}`,
    `Validade: ${validade}`,
    args.extensionUrl ? `Baixar a extensão: ${args.extensionUrl}` : '',
    ``,
    `IMPORTANTE: o primeiro dispositivo que entrar nesta conta fica vinculado a ela permanentemente.`,
    `Guarde este e-mail: a senha não é exibida em nenhum outro lugar.`,
  ].filter(Boolean).join('\n');

  return { subject: 'Sua conta dos Créditos Infinitos Lovable', html, text };
}

export function kycApprovedEmail(name: string): EmailContent {
  const subject = '✅ Sua verificação foi aprovada — LaranjaPay';
  const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
  const html = contentShell({
    preheader: `${name}, sua identidade foi verificada com sucesso.`,
    title: 'Verificação aprovada!',
    iconEmoji: '✓',
    iconColor: '#10B981',
    bodyParagraphs: [
      `Olá ${name}, sua identidade foi verificada com sucesso.`,
      'Agora você tem acesso completo à plataforma e pode enviar e receber PIX normalmente.',
    ],
    ctaLabel: 'Acessar minha conta →',
    ctaUrl: `${appUrl}/app`,
  });
  const text = `Verificação aprovada! Olá ${name}, sua identidade foi verificada com sucesso. Acesse: ${appUrl}/app`;
  return { subject, html, text };
}

export function welcomeEmail(name: string): EmailContent {
  const subject = 'Bem-vindo(a) à LaranjaPay!';
  const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
  const html = contentShell({
    preheader: `${name}, sua conta LaranjaPay foi criada com sucesso.`,
    title: 'Bem-vindo(a) à LaranjaPay!',
    iconEmoji: '👋',
    iconColor: ORANGE,
    bodyParagraphs: [
      `Olá ${name}, sua conta foi criada com sucesso.`,
      'Agora você já pode receber e enviar PIX, gerar cobranças e acompanhar tudo pelo painel.',
    ],
    ctaLabel: 'Acessar minha conta →',
    ctaUrl: `${appUrl}/app`,
  });
  const text = `Bem-vindo(a) à LaranjaPay! Olá ${name}, sua conta foi criada com sucesso. Acesse: ${appUrl}/app`;
  return { subject, html, text };
}

export function transferReceivedEmail(name: string, amountReais: number, contraparte?: string): EmailContent {
  const subject = 'Você recebeu um PIX! — LaranjaPay';
  const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
  const valorFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amountReais);
  const origem = contraparte ? `de ${contraparte} ` : '';
  const html = contentShell({
    preheader: `Você recebeu um PIX ${origem}no valor de ${valorFmt}.`,
    title: 'Você recebeu um PIX!',
    iconEmoji: '💰',
    iconColor: '#10B981',
    bodyParagraphs: [
      `Olá ${name}, você recebeu um PIX ${origem}no valor de <strong>${valorFmt}</strong>.`,
    ],
    ctaLabel: 'Ver extrato →',
    ctaUrl: `${appUrl}/app/extrato`,
  });
  const text = `Você recebeu um PIX! Olá ${name}, você recebeu um PIX ${origem}no valor de ${valorFmt}. Veja em: ${appUrl}/app/extrato`;
  return { subject, html, text };
}

/** Venda aprovada no cartão. Diferente do PIX, o dinheiro do cartão NÃO fica disponível na
 *  hora: liquida na adquirente (D+32 sem antecipação) e só depois cumpre o hold. O e-mail
 *  precisa dizer isso, senão o vendedor procura o valor no saldo e acha que sumiu. */
export function cardSaleEmail(name: string, args: {
  valorReais: number;
  liquidoReais: number;
  payerName: string;
  holdDays: number;
}): EmailContent {
  const subject = 'Venda aprovada no cartão — LaranjaPay';
  const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
  const brl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
  const valorFmt = brl(args.valorReais);
  const liquidoFmt = brl(args.liquidoReais);
  const html = contentShell({
    preheader: `Venda de ${valorFmt} no cartão aprovada.`,
    title: 'Venda aprovada no cartão!',
    iconEmoji: '💳',
    iconColor: '#FF6A00',
    bodyParagraphs: [
      `Olá ${name}, sua venda de <strong>${valorFmt}</strong> para ${args.payerName} foi aprovada.`,
      `Valor líquido: <strong>${liquidoFmt}</strong>.`,
      `O dinheiro entra no seu saldo disponível ${args.holdDays} dia(s) após a liquidação na adquirente — até lá ele aparece como saldo pendente em Vendas no cartão.`,
    ],
    ctaLabel: 'Ver vendas no cartão →',
    ctaUrl: `${appUrl}/app/vendas-cartao`,
  });
  const text =
    `Venda aprovada no cartão! Olá ${name}, sua venda de ${valorFmt} para ${args.payerName} foi aprovada. ` +
    `Líquido: ${liquidoFmt}. O valor entra no saldo disponível ${args.holdDays} dia(s) após a liquidação na adquirente. ` +
    `Veja em: ${appUrl}/app/vendas-cartao`;
  return { subject, html, text };
}

export function loginAlertEmail(name: string, opts: {
  ip: string | null;
  country: string | null;
  countryCode: string | null;
  userAgent: string | null;
  when: Date;
}): EmailContent {
  const subject = 'Novo login na sua conta — LaranjaPay';
  const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
  const local = opts.country ? `${opts.country}${opts.countryCode ? ` (${opts.countryCode})` : ''}` : 'localização desconhecida';
  const quando = opts.when.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
  const html = contentShell({
    preheader: `Detectamos um login na sua conta em ${quando}, a partir de ${local}.`,
    title: 'Detectamos um novo login',
    iconEmoji: '🔐',
    iconColor: ORANGE,
    bodyParagraphs: [
      `Olá ${name}, alguém acessou sua conta LaranjaPay em <strong>${quando}</strong>.`,
      `Local aproximado: <strong>${local}</strong>${opts.ip ? ` · IP: ${opts.ip}` : ''}${opts.userAgent ? ` · ${opts.userAgent}` : ''}.`,
      'Se foi você, pode ignorar este email. Se não reconhece este acesso, troque sua senha imediatamente e ative a autenticação em duas etapas.',
    ],
    ctaLabel: 'Revisar segurança da conta →',
    ctaUrl: `${appUrl}/app/config/seguranca`,
  });
  const text = `Detectamos um novo login na sua conta em ${quando}, a partir de ${local}${opts.ip ? ` (IP: ${opts.ip})` : ''}. Se não foi você, troque sua senha: ${appUrl}/app/config/seguranca`;
  return { subject, html, text };
}

export function kycRejectedEmail(name: string, contestUrl: string): EmailContent {
  const subject = '⚠️ Verificação não aprovada — LaranjaPay';
  const html = contentShell({
    preheader: `${name}, sua verificação de identidade não foi aprovada.`,
    title: 'Verificação não aprovada',
    iconEmoji: '!',
    iconColor: '#F59E0B',
    bodyParagraphs: [
      `Olá ${name}, infelizmente sua verificação de identidade não foi aprovada.`,
      'Você pode tentar novamente acessando suas configurações de conta.',
      '<strong style="color:#92400E;">Acredita que houve um erro?</strong> Se você acredita que a reprovação foi um equívoco, pode solicitar uma revisão manual por nosso time.',
    ],
    ctaLabel: 'Contestar reprovação',
    ctaUrl: contestUrl,
  });
  const text = `Verificação não aprovada. Olá ${name}. Para contestar, acesse: ${contestUrl}`;
  return { subject, html, text };
}

interface AnnouncementOpts {
  preheader: string;
  title: string;
  eyebrow: string;
  heroLines: string[];
  benefits: { emoji: string; title: string; desc: string }[];
  highlight: { label: string; value: string; caption: string };
  prizeTitle: string;
  prizeDesc: string;
  prizeImageSrc: string;
  ctaLabel: string;
  ctaUrl: string;
  shareUrl: string;
  logoSrc: string;
}

/** Layout de comunicado/anúncio — hero escuro, cards de benefício, vitrine de prêmio com foto real. */
function announcementShell(o: AnnouncementOpts): string {
  const year = new Date().getFullYear();
  const font = "'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

  const heroTitle = o.heroLines
    .map((l) => `<span style="display:block;">${l}</span>`)
    .join('');

  const benefits = o.benefits
    .map(
      (b) => `<tr><td style="padding:0 0 14px;">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
          <td width="44" style="vertical-align:top;">
            <span style="display:inline-block;width:36px;height:36px;border-radius:11px;background:#FFF1E8;text-align:center;line-height:36px;font-size:18px;">${b.emoji}</span>
          </td>
          <td style="vertical-align:top;padding-left:12px;">
            <p style="margin:0 0 2px;font-family:${font};font-size:15px;font-weight:700;color:${INK};">${b.title}</p>
            <p style="margin:0;font-family:${font};font-size:13.5px;line-height:1.55;color:${MUTED};">${b.desc}</p>
          </td>
        </tr></table>
      </td></tr>`,
    )
    .join('');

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
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">

      <!-- marca -->
      <tr><td align="center" style="padding:0 4px 22px;">
        <img src="${o.logoSrc}" width="150" alt="LaranjaPay" style="display:block;height:auto;max-width:150px;">
      </td></tr>

      <!-- hero escuro -->
      <tr><td style="background:${INK};border-radius:20px 20px 0 0;padding:34px 36px 30px;">
        <p style="margin:0 0 10px;font-family:${font};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.6px;color:${ORANGE};">${o.eyebrow}</p>
        <h1 style="margin:0;font-family:${font};font-size:27px;line-height:1.28;font-weight:800;letter-spacing:-0.5px;color:#ffffff;">${heroTitle}</h1>
      </td></tr>

      <!-- corpo -->
      <tr><td style="background:#ffffff;border:1px solid ${LINE};border-top:none;border-radius:0 0 20px 20px;overflow:hidden;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">

          <!-- destaque da taxa -->
          <tr><td style="padding:30px 36px 6px;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
              <td align="center" style="background:linear-gradient(135deg,#FFF3EA,#FFF8F3);border:1px solid ${ORANGE}33;border-radius:16px;padding:22px 16px;">
                <p style="margin:0 0 4px;font-family:${font};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;color:${ORANGE_DARK};">${o.highlight.label}</p>
                <span style="font-family:${font};font-size:38px;font-weight:800;color:${ORANGE_DARK};letter-spacing:-1px;">${o.highlight.value}</span>
                <p style="margin:6px 0 0;font-family:${font};font-size:13px;color:${MUTED};">${o.highlight.caption}</p>
              </td>
            </tr></table>
          </td></tr>

          <!-- benefícios -->
          <tr><td style="padding:28px 36px 4px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${benefits}</table>
          </td></tr>

          <!-- vitrine do prêmio -->
          <tr><td style="padding:16px 36px 6px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${INK};border-radius:18px;overflow:hidden;"><tr>
              <td align="center" style="padding:24px 20px 0;">
                <img src="${o.prizeImageSrc}" width="220" alt="Kit exclusivo LaranjaPay" style="display:block;width:220px;max-width:70%;height:auto;">
              </td>
            </tr><tr>
              <td style="padding:18px 26px 26px;text-align:center;">
                <p style="margin:0 0 6px;font-family:${font};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.4px;color:${ORANGE};">${o.prizeTitle}</p>
                <p style="margin:0;font-family:${font};font-size:14px;line-height:1.6;color:#E8E9EC;">${o.prizeDesc}</p>
              </td>
            </tr></table>
          </td></tr>

          <!-- cta -->
          <tr><td align="center" style="padding:26px 36px 8px;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
              <td align="center" style="border-radius:14px;background:linear-gradient(90deg,${ORANGE},${ORANGE_DARK});">
                <a href="${o.ctaUrl}" style="display:block;padding:16px 28px;font-family:${font};font-size:15.5px;font-weight:700;color:#fff;text-decoration:none;">${o.ctaLabel}</a>
              </td>
            </tr></table>
          </td></tr>

          <!-- compartilhar -->
          <tr><td style="padding:20px 36px 38px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px dashed ${LINE};padding-top:20px;"><tr>
              <td>
                <p style="margin:0 0 3px;font-family:${font};font-size:14px;font-weight:700;color:${INK};">📣 Espalha essa novidade</p>
                <p style="margin:0 0 14px;font-family:${font};font-size:13px;line-height:1.55;color:${MUTED};">Chama a galera pra aproveitar antes que os 5 vagas do prêmio acabem.</p>
                <table role="presentation" cellpadding="0" cellspacing="0"><tr>
                  <td style="border-radius:10px;border:1.5px solid ${ORANGE};">
                    <a href="${o.shareUrl}" style="display:inline-block;padding:10px 18px;font-family:${font};font-size:13.5px;font-weight:700;color:${ORANGE_DARK};text-decoration:none;">Compartilhar no WhatsApp →</a>
                  </td>
                </tr></table>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>

      <!-- rodapé -->
      <tr><td style="padding:24px 24px 0;text-align:center;">
        <p style="margin:0 0 6px;font-family:${font};font-size:12px;line-height:1.6;color:${MUTED};">
          Precisa de ajuda? Fale com a gente em <a href="mailto:${SUPPORT}" style="color:${ORANGE_DARK};text-decoration:none;font-weight:600;">${SUPPORT}</a>
        </p>
        <p style="margin:0;font-family:${font};font-size:11px;line-height:1.6;color:#9AA0A6;">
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

export function kycFeeAnnouncementEmail(name: string, opts?: { logoSrc?: string; prizeImageSrc?: string }): EmailContent {
  const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
  const logoSrc = opts?.logoSrc ?? absAsset(laranjaPayLogoUrl);
  const prizeImageSrc = opts?.prizeImageSrc ?? absAsset(laranjaPayPremioUrl);
  const subject = `${name}, sua conta agora é aprovada na hora — e a taxa caiu pra R$ 0,50`;
  const html = announcementShell({
    preheader: 'Sem verificação de documentos, taxa fixa de R$ 0,50 por transação e um kit exclusivo pros 5 primeiros a bater R$ 1.000.',
    title: subject,
    eyebrow: `E aí, ${name} 🍊`,
    heroLines: ['Sua conta aprovada', 'na hora. Sua taxa,', 'quase de graça.'],
    benefits: [
      {
        emoji: '⚡',
        title: 'Zero verificação de documentos',
        desc: 'Chega de esperar selfie e documento aprovar. Sua conta LaranjaPay agora libera na hora, automaticamente.',
      },
      {
        emoji: '🏷️',
        title: 'Taxa fixa de R$ 0,50 por transação',
        desc: 'Não importa se é R$10 ou R$10.000: você paga R$0,50, ponto final. Sem percentual escondido.',
      },
      {
        emoji: '🏆',
        title: 'Corrida pelo kit exclusivo',
        desc: 'Os 5 primeiros usuários a movimentar R$1.000 na plataforma levam um kit LaranjaPay exclusivo e personalizado.',
      },
    ],
    highlight: { label: 'Sua nova taxa por transação', value: 'R$ 0,50', caption: 'fixo, pra qualquer valor enviado ou recebido' },
    prizeTitle: 'Prêmio para os 5 primeiros',
    prizeDesc: 'Garrafa térmica + pulseira LaranjaPay exclusivas, com seu nome no processo de fabricação. Só pros 5 primeiros a chegar em R$1.000 movimentados — corre.',
    prizeImageSrc,
    ctaLabel: 'Quero movimentar agora →',
    ctaUrl: `${appUrl}/app`,
    shareUrl: `https://wa.me/?text=${encodeURIComponent(`Saca só: a LaranjaPay agora aprova conta na hora, sem verificação de documentos, e cobra só R$0,50 fixo por transação. Os 5 primeiros a movimentar R$1.000 ainda ganham um kit exclusivo. Bora: ${appUrl}`)}`,
    logoSrc,
  });
  const text = `E aí, ${name}!

Sua conta LaranjaPay agora é aprovada automaticamente — sem verificação de documentos.

Novidades:
- Zero verificação de documentos: conta liberada na hora.
- Taxa fixa de R$0,50 por transação, não importa o valor.
- Prêmio: os 5 primeiros a movimentar R$1.000 ganham garrafa + pulseira LaranjaPay exclusivas.

Acesse sua conta: ${appUrl}/app

— LaranjaPay`;
  return { subject, html, text };
}

interface CobrancaEmailLayoutOpts {
  preheader: string;
  title: string;
  merchantName: string;
  valorReais: string;
  descricao?: string | null;
  qrCodeImageUrl: string;
  copyPasteCode: string;
  statusUrl: string;
  expiresAt: string;
  primaryColor: string;
  accentColor: string;
  /** Bloco HTML extra (linhas de <table>), inserido dentro do card, depois do
   *  CTA e antes da linha de expiração. Usado pelo bloco visual de order bump. */
  extraBlockHtml?: string;
}

/** Layout específico de cobrança PIX enviada por email — QR + copia-e-cola + status.
 *  Não reaproveita shell() (que é moldado pra código OTP), mas segue os mesmos
 *  padrões de segurança de email (tabelas, estilos inline, preheader oculto). */
function cobrancaEmailShell(o: CobrancaEmailLayoutOpts): string {
  const year = new Date().getFullYear();
  const font = "'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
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
            <span style="display:inline-block;width:30px;height:30px;border-radius:9px;background:${o.primaryColor};color:#fff;text-align:center;line-height:30px;font-family:Arial,sans-serif;font-weight:800;font-size:16px;">L</span>
          </td>
          <td style="vertical-align:middle;padding-left:10px;font-family:${font};font-size:18px;font-weight:700;letter-spacing:-0.3px;color:${INK};">LaranjaPay</td>
        </tr></table>
      </td></tr>

      <!-- card -->
      <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:18px;overflow:hidden;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="height:4px;background:linear-gradient(90deg,${o.primaryColor},${o.accentColor});font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="padding:36px 40px 4px;">
            <p style="margin:0 0 4px;font-family:${font};font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:1px;color:${MUTED};">${o.merchantName} está te cobrando</p>
            <h1 style="margin:0;font-family:${font};font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.4px;color:${INK};">${o.title}</h1>
          </td></tr>
          ${o.descricao ? `<tr><td style="padding:10px 40px 0;"><p style="margin:0;font-family:${font};font-size:14px;line-height:1.6;color:${MUTED};">${o.descricao}</p></td></tr>` : ''}

          <!-- valor -->
          <tr><td style="padding:24px 40px 4px;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
              <td align="center" style="background:${o.primaryColor}0D;border:1px solid ${o.primaryColor}33;border-radius:14px;padding:22px 16px;">
                <p style="margin:0 0 4px;font-family:${font};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;color:${o.accentColor};">Valor a pagar</p>
                <span style="font-family:${font};font-size:36px;font-weight:800;color:${INK};letter-spacing:-0.5px;">R$ ${o.valorReais}</span>
              </td>
            </tr></table>
          </td></tr>

          <!-- qr code -->
          <tr><td align="center" style="padding:28px 40px 4px;">
            <p style="margin:0 0 12px;font-family:${font};font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:1px;color:${MUTED};">Escaneie com o app do seu banco</p>
            <img src="${o.qrCodeImageUrl}" width="220" height="220" alt="QR Code PIX" style="display:block;width:220px;height:220px;border-radius:14px;border:1px solid ${LINE};">
          </td></tr>

          <!-- copia e cola -->
          <tr><td style="padding:20px 40px 4px;">
            <p style="margin:0 0 8px;font-family:${font};font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:1px;color:${MUTED};">Ou copie o código PIX</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td style="background:${BG};border:1px solid ${LINE};border-radius:10px;padding:14px 16px;">
                <span style="font-family:'SF Mono',Menlo,Consolas,monospace;font-size:11px;line-height:1.5;color:${INK};word-break:break-all;">${o.copyPasteCode}</span>
              </td>
            </tr></table>
          </td></tr>

          <!-- cta -->
          <tr><td align="center" style="padding:26px 40px 8px;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
              <td align="center" style="border-radius:12px;background:linear-gradient(90deg,${o.primaryColor},${o.accentColor});">
                <a href="${o.statusUrl}" style="display:block;padding:15px 28px;font-family:${font};font-size:15px;font-weight:700;color:#fff;text-decoration:none;">Acompanhar pagamento →</a>
              </td>
            </tr></table>
          </td></tr>

          ${o.extraBlockHtml ?? ''}

          <!-- expiração -->
          <tr><td style="padding:8px 40px 32px;">
            <p style="margin:0;font-family:${font};font-size:12.5px;color:${MUTED};text-align:center;">Este PIX expira em ${o.expiresAt}.</p>
          </td></tr>
        </table>
      </td></tr>

      <!-- rodapé -->
      <tr><td style="padding:24px 24px 0;text-align:center;">
        <p style="margin:0 0 6px;font-family:${font};font-size:12px;line-height:1.6;color:${MUTED};">
          Precisa de ajuda? Fale com a gente em <a href="mailto:${SUPPORT}" style="color:${ORANGE_DARK};text-decoration:none;font-weight:600;">${SUPPORT}</a>
        </p>
        <p style="margin:0;font-family:${font};font-size:11px;line-height:1.6;color:#9AA0A6;">
          © ${year} LaranjaPay · Intermediadora de pagamentos<br>
          Você recebeu este email porque ${o.merchantName} solicitou um pagamento pra este endereço.
        </p>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>`;
}

export function cobrancaEmailTemplate(args: {
  valorReais: string;
  descricao?: string | null;
  qrCodeImageUrl: string;
  copyPasteCode: string;
  statusUrl: string;
  merchantName: string;
  primaryColor?: string;
  accentColor?: string;
  expiresAt: string;
}): EmailContent {
  const primaryColor = args.primaryColor?.trim() || ORANGE;
  const accentColor = args.accentColor?.trim() || ORANGE_DARK;
  const subject = `${args.merchantName} está te cobrando R$ ${args.valorReais} — LaranjaPay`;
  const html = cobrancaEmailShell({
    preheader: `${args.merchantName} está te cobrando R$ ${args.valorReais} via PIX. Escaneie o QR code ou copie o código pra pagar.`,
    title: `Cobrança de R$ ${args.valorReais}`,
    merchantName: args.merchantName,
    valorReais: args.valorReais,
    descricao: args.descricao,
    qrCodeImageUrl: args.qrCodeImageUrl,
    copyPasteCode: args.copyPasteCode,
    statusUrl: args.statusUrl,
    expiresAt: args.expiresAt,
    primaryColor,
    accentColor,
  });
  const text = `${args.merchantName} está te cobrando R$ ${args.valorReais} via PIX.

${args.descricao ? `${args.descricao}\n\n` : ''}Copie o código PIX abaixo e pague pelo app do seu banco:
${args.copyPasteCode}

Este PIX expira em ${args.expiresAt}.

Acompanhe o status do pagamento em: ${args.statusUrl}

— LaranjaPay`;
  return { subject, html, text };
}

/** Email de lembrete de cobrança pendente — mesma marca/estrutura de `cobrancaEmailTemplate`,
 *  mas com corpo (`bodyText`) definido pelo próprio merchant via `charge_message_configs`
 *  (já interpolado com {{nome}}/{{valor}}/{{descricao}}/{{link}}/{{desconto}}/{{codigo_pix}}). */
export function cobrancaReminderEmail(args: {
  merchantName: string;
  valorReais: string;
  descricao?: string | null;
  qrCodeImageUrl: string;
  copyPasteCode: string;
  statusUrl: string;
  bodyText: string;
  primaryColor?: string;
  accentColor?: string;
  /** Order bump opcional deste step — bloco visual (borda destacada + CTA)
   *  renderizado logo depois do corpo da mensagem, quando presente. */
  bumpTitle?: string;
  bumpDescription?: string | null;
  bumpValorReais?: string;
  bumpLink?: string;
}): EmailContent {
  const primaryColor = args.primaryColor?.trim() || ORANGE;
  const accentColor = args.accentColor?.trim() || ORANGE_DARK;
  const subject = `Você ainda não pagou — ${args.merchantName} — LaranjaPay`;
  const font = "'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const hasBump = !!(args.bumpTitle && args.bumpValorReais && args.bumpLink);
  const bumpBlockHtml = hasBump
    ? `<tr><td style="padding:24px 40px 4px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF7F2;border:2px dashed ${ORANGE};border-radius:14px;">
          <tr><td style="padding:20px 22px;">
            <p style="margin:0 0 6px;font-family:${font};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;color:${ORANGE_DARK};">🎁 Oferta especial pra você</p>
            <p style="margin:0 0 4px;font-family:${font};font-size:16px;font-weight:700;color:${INK};">${args.bumpTitle}</p>
            ${args.bumpDescription ? `<p style="margin:0 0 12px;font-family:${font};font-size:13.5px;line-height:1.6;color:${MUTED};">${args.bumpDescription}</p>` : ''}
            <p style="margin:0 0 14px;font-family:${font};font-size:14px;color:${INK};">Adicione por apenas <strong style="color:${ORANGE_DARK};">${args.bumpValorReais}</strong> a mais.</p>
            <table role="presentation" cellpadding="0" cellspacing="0"><tr>
              <td align="center" style="border-radius:10px;background:linear-gradient(90deg,${ORANGE},${ORANGE_DARK});">
                <a href="${args.bumpLink}" style="display:block;padding:12px 22px;font-family:${font};font-size:14px;font-weight:700;color:#fff;text-decoration:none;">Quero adicionar →</a>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>`
    : '';
  const html = cobrancaEmailShell({
    preheader: args.bodyText.slice(0, 140),
    title: `Ainda não recebemos seu pagamento de R$ ${args.valorReais}`,
    merchantName: args.merchantName,
    valorReais: args.valorReais,
    descricao: args.bodyText,
    qrCodeImageUrl: args.qrCodeImageUrl,
    copyPasteCode: args.copyPasteCode,
    statusUrl: args.statusUrl,
    expiresAt: 'em breve',
    primaryColor,
    accentColor,
    extraBlockHtml: bumpBlockHtml,
  });
  const bumpText = hasBump
    ? `\n\n🎁 Oferta especial: ${args.bumpTitle}${args.bumpDescription ? ` — ${args.bumpDescription}` : ''} por apenas ${args.bumpValorReais} a mais. Adicione em: ${args.bumpLink}`
    : '';
  const text = `${args.bodyText}\n\nCopie o código PIX abaixo e pague pelo app do seu banco:\n${args.copyPasteCode}\n\nAcompanhe o status do pagamento em: ${args.statusUrl}${bumpText}\n\n— LaranjaPay`;
  return { subject, html, text };
}

/** Email de agradecimento enviado quando uma cobrança é confirmada como paga.
 *  Corpo (`bodyText`) definido pelo merchant, sem QR/copia-e-cola (pagamento já concluído). */
export function cobrancaThankYouEmail(args: {
  merchantName: string;
  valorReais: string;
  descricao?: string | null;
  bodyText: string;
}): EmailContent {
  const subject = `Pagamento confirmado — obrigado! — ${args.merchantName}`;
  const html = `
    <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;padding:32px 16px">
      <h1 style="color:#16181D;font-size:22px;margin-bottom:12px">Pagamento confirmado! 🎉</h1>
      <p style="color:#6B7280;font-size:15px;line-height:1.65;white-space:pre-wrap">${args.bodyText}</p>
      <p style="color:#9AA0A6;font-size:12px;margin-top:32px">LaranjaPay · Pagamentos seguros</p>
    </div>`;
  const text = args.bodyText;
  return { subject, html, text };
}

interface BoletoEmailLayoutOpts {
  preheader: string;
  title: string;
  merchantName: string;
  valorReais: string;
  descricao?: string | null;
  dueDateBR: string;
  bankSlipUrl: string;
  identificationField?: string | null;
  primaryColor: string;
  accentColor: string;
  /** Bloco HTML extra (linhas de <table>), inserido dentro do card, depois da
   *  linha digitável e antes do rodapé. Usado pelo aviso de juros/multa do lembrete. */
  extraBlockHtml?: string;
}

/** Layout específico de boleto enviado por email — valor + vencimento + CTA de
 *  pagamento + linha digitável. Segue os mesmos padrões visuais de `cobrancaEmailShell`
 *  (marca, card com barra gradiente, tabelas, estilos inline). */
function boletoEmailShell(o: BoletoEmailLayoutOpts): string {
  const year = new Date().getFullYear();
  const font = "'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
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
            <span style="display:inline-block;width:30px;height:30px;border-radius:9px;background:${o.primaryColor};color:#fff;text-align:center;line-height:30px;font-family:Arial,sans-serif;font-weight:800;font-size:16px;">L</span>
          </td>
          <td style="vertical-align:middle;padding-left:10px;font-family:${font};font-size:18px;font-weight:700;letter-spacing:-0.3px;color:${INK};">LaranjaPay</td>
        </tr></table>
      </td></tr>

      <!-- card -->
      <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:18px;overflow:hidden;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="height:4px;background:linear-gradient(90deg,${o.primaryColor},${o.accentColor});font-size:0;line-height:0;">&nbsp;</td></tr>
          <tr><td style="padding:36px 40px 4px;">
            <p style="margin:0 0 4px;font-family:${font};font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:1px;color:${MUTED};">${o.merchantName}</p>
            <h1 style="margin:0;font-family:${font};font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.4px;color:${INK};">${o.title}</h1>
          </td></tr>
          ${o.descricao ? `<tr><td style="padding:10px 40px 0;"><p style="margin:0;font-family:${font};font-size:14px;line-height:1.6;color:${MUTED};">${o.descricao}</p></td></tr>` : ''}

          <!-- valor -->
          <tr><td style="padding:24px 40px 4px;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
              <td align="center" style="background:${o.primaryColor}0D;border:1px solid ${o.primaryColor}33;border-radius:14px;padding:22px 16px;">
                <p style="margin:0 0 4px;font-family:${font};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;color:${o.accentColor};">Valor do boleto</p>
                <span style="font-family:${font};font-size:36px;font-weight:800;color:${INK};letter-spacing:-0.5px;">R$ ${o.valorReais}</span>
              </td>
            </tr></table>
          </td></tr>

          <!-- vencimento -->
          <tr><td align="center" style="padding:18px 40px 4px;">
            <p style="margin:0;font-family:${font};font-size:14px;color:${INK};">Vencimento: <strong>${o.dueDateBR}</strong></p>
          </td></tr>

          <!-- cta -->
          <tr><td align="center" style="padding:26px 40px 8px;">
            <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
              <td align="center" style="border-radius:12px;background:linear-gradient(90deg,${o.primaryColor},${o.accentColor});">
                <a href="${o.bankSlipUrl}" style="display:block;padding:15px 28px;font-family:${font};font-size:15px;font-weight:700;color:#fff;text-decoration:none;">Ver / pagar boleto →</a>
              </td>
            </tr></table>
          </td></tr>

          ${o.identificationField ? `<!-- linha digitável -->
          <tr><td style="padding:20px 40px 4px;">
            <p style="margin:0 0 8px;font-family:${font};font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:1px;color:${MUTED};">Linha digitável (copie e cole no seu banco)</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td style="background:${BG};border:1px solid ${LINE};border-radius:10px;padding:14px 16px;">
                <span style="font-family:'SF Mono',Menlo,Consolas,monospace;font-size:11px;line-height:1.5;color:${INK};word-break:break-all;">${o.identificationField}</span>
              </td>
            </tr></table>
          </td></tr>` : ''}

          ${o.extraBlockHtml ?? ''}

          <tr><td style="padding:8px 40px 32px;font-size:0;line-height:0;">&nbsp;</td></tr>
        </table>
      </td></tr>

      <!-- rodapé -->
      <tr><td style="padding:24px 24px 0;text-align:center;">
        <p style="margin:0 0 6px;font-family:${font};font-size:12px;line-height:1.6;color:${MUTED};">
          Precisa de ajuda? Fale com a gente em <a href="mailto:${SUPPORT}" style="color:${ORANGE_DARK};text-decoration:none;font-weight:600;">${SUPPORT}</a>
        </p>
        <p style="margin:0;font-family:${font};font-size:11px;line-height:1.6;color:#9AA0A6;">
          © ${year} LaranjaPay · Intermediadora de pagamentos<br>
          Você recebeu este email porque ${o.merchantName} emitiu um boleto pra este endereço.
        </p>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>`;
}

/** Email enviado na criação (ou reenvio) de um boleto — valor, vencimento, CTA
 *  pro PDF/link do boleto e linha digitável pra copiar no banco. */
export function boletoEmailTemplate(args: {
  valorReais: string;
  descricao?: string | null;
  dueDateBR: string;
  bankSlipUrl: string;
  identificationField?: string | null;
  merchantName: string;
}): EmailContent {
  const subject = `Boleto de R$ ${args.valorReais} — vence em ${args.dueDateBR}`;
  const html = boletoEmailShell({
    preheader: `Você recebeu um boleto de R$ ${args.valorReais}, vencimento em ${args.dueDateBR}.`,
    title: 'Você recebeu um boleto',
    merchantName: args.merchantName,
    valorReais: args.valorReais,
    descricao: args.descricao,
    dueDateBR: args.dueDateBR,
    bankSlipUrl: args.bankSlipUrl,
    identificationField: args.identificationField,
    primaryColor: ORANGE,
    accentColor: ORANGE_DARK,
  });
  const text = `Você recebeu um boleto de R$ ${args.valorReais}.

${args.descricao ? `${args.descricao}\n\n` : ''}Vencimento: ${args.dueDateBR}

Pague pelo link: ${args.bankSlipUrl}
${args.identificationField ? `\nLinha digitável: ${args.identificationField}\n` : ''}
— LaranjaPay`;
  return { subject, html, text };
}

/** Email de lembrete de boleto pendente — mesma marca/estrutura de `boletoEmailTemplate`,
 *  disparado antes do vencimento (`before`), no dia do vencimento (`due`) ou depois
 *  (`overdue`, com aviso de juros/multa quando `hasInterestOrFine`). */
export function boletoReminderEmail(args: {
  kind: 'before' | 'due' | 'overdue';
  valorReais: string;
  descricao?: string | null;
  dueDateBR: string;
  bankSlipUrl: string;
  identificationField?: string | null;
  merchantName: string;
  hasInterestOrFine: boolean;
}): EmailContent {
  const titleByKind: Record<'before' | 'due' | 'overdue', string> = {
    before: 'Seu boleto vence em 3 dias',
    due: 'Seu boleto vence hoje',
    overdue: 'Seu boleto está vencido',
  };
  const title = titleByKind[args.kind];
  const subject = title;
  const showEncargosWarning = args.kind === 'overdue' && args.hasInterestOrFine;
  const extraBlockHtml = showEncargosWarning
    ? `<tr><td style="padding:20px 40px 4px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF7F2;border:1px solid ${ORANGE}55;border-radius:10px;">
          <tr><td style="padding:14px 16px;">
            <p style="margin:0;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:${ORANGE_DARK};font-weight:600;">⚠️ Juros e multa podem ser aplicados ao valor.</p>
          </td></tr>
        </table>
      </td></tr>`
    : '';
  const html = boletoEmailShell({
    preheader: `${title} — R$ ${args.valorReais}, vencimento em ${args.dueDateBR}.`,
    title,
    merchantName: args.merchantName,
    valorReais: args.valorReais,
    descricao: args.descricao,
    dueDateBR: args.dueDateBR,
    bankSlipUrl: args.bankSlipUrl,
    identificationField: args.identificationField,
    primaryColor: ORANGE,
    accentColor: ORANGE_DARK,
    extraBlockHtml,
  });
  const text = `${title}

Valor: R$ ${args.valorReais}
Vencimento: ${args.dueDateBR}
${args.descricao ? `${args.descricao}\n\n` : ''}${showEncargosWarning ? 'Juros e multa podem ser aplicados ao valor.\n\n' : ''}Pague pelo link: ${args.bankSlipUrl}
${args.identificationField ? `\nLinha digitável: ${args.identificationField}\n` : ''}
— LaranjaPay`;
  return { subject, html, text };
}

export function accountDeactivatedEmail(name: string): EmailContent {
  const subject = 'Sua conta foi desativada — LaranjaPay';
  const html = contentShell({
    preheader: `${name}, sua conta LaranjaPay foi desativada por um administrador.`,
    title: 'Sua conta foi desativada',
    iconEmoji: '!',
    iconColor: '#F59E0B',
    bodyParagraphs: [
      `Olá ${name}, sua conta na LaranjaPay foi desativada por um administrador e o acesso foi suspenso.`,
      `Se você acredita que isso foi um engano, entre em contato com nosso suporte em <strong>${SUPPORT}</strong>.`,
    ],
  });
  const text = `Sua conta foi desativada. Olá ${name}, sua conta na LaranjaPay foi desativada por um administrador. Dúvidas: ${SUPPORT}`;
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

export function partnerAccountSetupEmail(name: string, setupUrl: string): EmailContent {
  const subject = 'Sua conta LaranjaPay foi criada — defina sua senha';
  const html = contentShell({
    preheader: `${name}, uma conta LaranjaPay foi criada para você — defina sua senha.`,
    title: 'Sua conta foi criada!',
    iconEmoji: '🔐',
    iconColor: ORANGE,
    bodyParagraphs: [
      `Olá ${name}! Uma conta LaranjaPay foi criada para você. Para acessá-la, defina sua senha e complete seu cadastro.`,
      'Você já pode receber PIX; saques são liberados após a verificação de identidade.',
    ],
    ctaLabel: 'Definir senha e completar cadastro →',
    ctaUrl: setupUrl,
    footNote: 'Este link expira em 7 dias. Se você não esperava este email, ignore-o.',
  });
  const text = `Sua conta LaranjaPay foi criada!\n\nOlá ${name}, uma conta LaranjaPay foi criada para você.\n\nPara acessá-la, defina sua senha e complete seu cadastro:\n${setupUrl}\n\nVocê já pode receber PIX; saques são liberados após a verificação de identidade.\n\nEste link expira em 7 dias. Se você não esperava este email, ignore-o.\n\n— LaranjaPay`;
  return { subject, html, text };
}

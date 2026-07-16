// Lógica de negócio compartilhada por "Cobrar por Email" e "Cobrar por WhatsApp" —
// extraída dos server functions web (`src/lib/api/cobranca-email.functions.ts` e
// `cobranca-whatsapp.functions.ts`) pra ser chamada tanto por eles quanto pelas rotas
// mobile v2 (`src/routes/api/v2/cobranca/*`), sem duplicar a regra de negócio.
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { cobrancas, type Cobranca } from '@/db/schema';
import { criarCobranca } from '@/services/cobranca';
import { assertVerified } from '@/services/verification';
import { getPixProvider } from '@/lib/payments/instance';
import { reaisToCents, centsToReais } from '@/adapters/money';
import { resolveMerchantDisplayName } from '@/services/username';
import { sendCobrancaEmail } from '@/lib/email/send';
import { resolverSessaoEnvio } from '@/services/user-whatsapp';
import { getWhatsappFeeConfig, aplicarFeeWhatsapp } from '@/services/whatsapp-fee';
import { DomainError } from '@/lib/errors';

const RATE_LIMIT_MS = 5 * 60 * 1000;

/** Monta a mensagem enviada como legenda da imagem do QR code no WhatsApp.
 *  Texto monoespaçado (backticks) pro código copia-e-cola ser fácil de copiar no app. */
export function buildWhatsappCobrancaMessage(args: {
  merchantName: string;
  valorFormatado: string;
  descricao?: string | null;
  copyPasteCode: string;
  statusUrl: string;
}): string {
  const linhas = [
    `💰 *${args.merchantName}* está te cobrando *${args.valorFormatado}*`,
  ];
  if (args.descricao) linhas.push(args.descricao);
  linhas.push('', 'Pague com o QR code acima ou copie o código PIX abaixo:', `\`${args.copyPasteCode}\``);
  linhas.push('', `Acompanhe o pagamento: ${args.statusUrl}`);
  return linhas.join('\n');
}

/** Checa o rate limit de 5 min entre cobranças enviadas pelo MESMO canal (a coluna
 *  varia: `recipientEmail` pro canal email, `recipientPhone` pro canal WhatsApp — os
 *  dois canais têm limites independentes). Lança Error com mensagem pt-BR amigável,
 *  igual ao comportamento original de cada server fn. */
async function assertRateLimit(
  db: DB,
  userId: string,
  column: typeof cobrancas.recipientEmail | typeof cobrancas.recipientPhone,
  canal: string,
): Promise<void> {
  const [lastSent] = await db.select({ createdAt: cobrancas.createdAt }).from(cobrancas)
    .where(and(eq(cobrancas.userId, userId), isNotNull(column)))
    .orderBy(desc(cobrancas.createdAt)).limit(1);
  if (lastSent && Date.now() - lastSent.createdAt.getTime() < RATE_LIMIT_MS) {
    const waitMs = RATE_LIMIT_MS - (Date.now() - lastSent.createdAt.getTime());
    // Equivalente matematicamente às duas variantes originais (Math.ceil(Math.ceil(waitMs/1000)/60)
    // pro email e Math.ceil(waitMs/60000) pro whatsapp) — ceil(ceil(n/1000)/60) === ceil(n/60000)
    // pra qualquer n positivo, então unificar aqui não muda o resultado em nenhum caso.
    // DomainError (não Error puro): mesma `.message`/`instanceof Error` que o código original
    // (o web só faz `err instanceof Error ? err.message : ...`), mas agora com `.code` pra rota
    // v2 mapear pra um status HTTP (429) sem depender de parsing de string.
    throw new DomainError(`Aguarde ${Math.ceil(waitMs / 60000)} min pra enviar outra cobrança por ${canal}.`, 'RATE_LIMITED');
  }
}

export interface CriarCobrancaPorEmailArgs {
  valorReais: number;
  recipientEmail: string;
  descricao?: string;
  primaryColor?: string;
  accentColor?: string;
  wallet: 'onlyup' | 'ggpix';
  remindersEnabled: boolean;
}

export interface CriarCobrancaPorEmailResult {
  id: string;
  valor: number;
  recipientEmail: string;
  descricao: string | null;
  status: Cobranca['status'];
  createdAt: Date;
  emailSent: boolean;
}

/** Cria a cobrança PIX e, best-effort, envia por email (QR code + código copia-e-cola).
 *  Falha de envio de email NÃO derruba a operação — a cobrança já foi criada e cobrável
 *  por outros meios (link/QR direto); só reportamos `emailSent: false`. */
export async function criarCobrancaPorEmail(
  db: DB,
  userId: string,
  args: CriarCobrancaPorEmailArgs,
): Promise<CriarCobrancaPorEmailResult> {
  await assertVerified(db, userId);
  await assertRateLimit(db, userId, cobrancas.recipientEmail, 'email');

  const wallet = args.wallet;
  const valorCents = reaisToCents(args.valorReais);
  const pixProvider = await getPixProvider(wallet);

  const cob = await criarCobranca(db, pixProvider, {
    userId,
    valorCents,
    descricao: args.descricao,
    wallet,
    recipientEmail: args.recipientEmail,
    primaryColor: args.primaryColor,
    accentColor: args.accentColor,
    postbackUrl: `${process.env.APP_URL}/api/webhook/ggpix`,
    remindersEnabled: args.remindersEnabled,
  });

  let emailSent = false;
  try {
    const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
    const qrCodeImageUrl = `${appUrl}/api/cobranca-email/${cob.id}/qrcode`;
    const statusUrl = `${appUrl}/cobranca-email/${cob.id}`;
    const merchantName = await resolveMerchantDisplayName(db, userId);
    const expiresAt = new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }).format(cob.expiresAt);

    await sendCobrancaEmail(args.recipientEmail, {
      valorReais: centsToReais(cob.valorBaseCents).toFixed(2).replace('.', ','),
      descricao: cob.descricao,
      qrCodeImageUrl,
      copyPasteCode: cob.qrCode ?? '',
      statusUrl,
      merchantName,
      primaryColor: args.primaryColor,
      accentColor: args.accentColor,
      expiresAt: expiresAt.replace(',', ' às'),
    });

    await db.update(cobrancas).set({ emailSentAt: new Date() }).where(eq(cobrancas.id, cob.id));
    emailSent = true;
  } catch (err) {
    console.error('[cobranca-email] falha ao enviar email da cobrança', cob.id, err);
  }

  return {
    id: cob.id,
    valor: centsToReais(cob.valorBaseCents),
    recipientEmail: args.recipientEmail,
    descricao: cob.descricao,
    status: cob.status,
    createdAt: cob.createdAt,
    emailSent,
  };
}

export interface CriarCobrancaPorWhatsappArgs {
  valorReais: number;
  recipientPhone: string;
  descricao?: string;
  primaryColor?: string;
  accentColor?: string;
  wallet: 'onlyup' | 'ggpix';
  remindersEnabled: boolean;
}

export interface CriarCobrancaPorWhatsappResult {
  id: string;
  valor: number;
  recipientPhone: string | null;
  descricao: string | null;
  status: Cobranca['status'];
  createdAt: Date;
  whatsappSent: boolean;
  /** true = mensagem chegou ao servidor WhatsApp mas foi barrada (erro 463: conta
   *  restrita/sem tctoken pro contato) — número recém-pareado, sem histórico de conversa
   *  com o destinatário. Distinto de whatsappSent:false (falha de infra/rede). */
  whatsappRestricted: boolean;
}

/** Cria a cobrança PIX e, best-effort, envia por WhatsApp (QR code + legenda). Resolve
 *  ANTES de criar a cobrança qual sessão vai enviar (número próprio do usuário vs. sessão
 *  compartilhada da plataforma) e aplica o fee adicional correspondente, pra já gravar
 *  taxaCents/liquidoCents corretos (decisão do plano: sem coluna nova pro fee). Falha de
 *  envio NÃO derruba a operação — só reportamos `whatsappSent: false`. */
export async function criarCobrancaPorWhatsapp(
  db: DB,
  userId: string,
  args: CriarCobrancaPorWhatsappArgs,
): Promise<CriarCobrancaPorWhatsappResult> {
  await assertVerified(db, userId);
  await assertRateLimit(db, userId, cobrancas.recipientPhone, 'WhatsApp');

  const wallet = args.wallet;
  const valorCents = reaisToCents(args.valorReais);
  const phoneDigits = args.recipientPhone.replace(/\D/g, '');
  const pixProvider = await getPixProvider(wallet);

  // Resolve qual sessão vai enviar (número próprio do usuário vs. plataforma) e
  // calcula o fee adicional correspondente ANTES de criar a cobrança, pra já
  // gravar taxaCents/liquidoCents corretos (decisão do plano: sem coluna nova).
  const { sessionId, ownNumber } = await resolverSessaoEnvio(db, userId);
  const feeCfg = await getWhatsappFeeConfig(db);
  const extraFeeCents = aplicarFeeWhatsapp(valorCents, feeCfg, ownNumber);

  const cob = await criarCobranca(db, pixProvider, {
    userId,
    valorCents,
    descricao: args.descricao,
    wallet,
    recipientPhone: phoneDigits,
    primaryColor: args.primaryColor,
    accentColor: args.accentColor,
    postbackUrl: `${process.env.APP_URL}/api/webhook/ggpix`,
    extraFeeCents,
    remindersEnabled: args.remindersEnabled,
  });

  let whatsappSent = false;
  let whatsappRestricted = false;
  try {
    const appUrl = process.env.APP_URL ?? 'https://www.laranja.site';
    const qrCodeImageUrl = `${appUrl}/api/cobranca-email/${cob.id}/qrcode`;
    const statusUrl = `${appUrl}/cobranca-whatsapp/${cob.id}`;
    const merchantName = await resolveMerchantDisplayName(db, userId);
    const valorFormatado = `R$ ${centsToReais(cob.valorBaseCents).toFixed(2).replace('.', ',')}`;

    const caption = buildWhatsappCobrancaMessage({
      merchantName,
      valorFormatado,
      descricao: cob.descricao,
      copyPasteCode: cob.qrCode ?? '',
      statusUrl,
    });

    const sendViaSession = async (sid: string) => fetch(`${process.env.WHATSAPP_SERVICE_URL}/send`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.WHATSAPP_SERVICE_API_KEY ?? '',
      },
      body: JSON.stringify({
        sessionId: sid,
        phone: cob.recipientPhone ?? phoneDigits,
        imageUrl: qrCodeImageUrl,
        caption,
      }),
      signal: AbortSignal.timeout(10000),
    });

    let res = await sendViaSession(sessionId);

    // Fallback: se a sessão própria caiu no meio, tenta 1x pela sessão da
    // plataforma. O serviço EC2 real responde 409 (sessão não conectada) no
    // POST /send — 503/404 mantidos por robustez a versões futuras do serviço.
    // A cobrança já foi criada com o fee do número próprio — não recalculamos,
    // só logamos a divergência pra auditoria manual.
    if (!res.ok && ownNumber && (res.status === 409 || res.status === 503 || res.status === 404)) {
      console.warn('[cobranca-whatsapp] sessão própria falhou, tentando fallback pela plataforma', cob.id, res.status);
      res = await sendViaSession('platform');
      if (res.ok) {
        console.warn('[cobranca-whatsapp] enviado via fallback platform, mas fee cobrado foi de own-number', cob.id, extraFeeCents);
      }
    }

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
    }

    const resBody: { restricted?: boolean } = typeof res.json === 'function'
      ? await res.json().catch(() => ({}))
      : {};
    if (resBody.restricted) {
      // Servidor WhatsApp recebeu e barrou a mensagem (463) — não é envio bem-sucedido,
      // mas também não é falha de infra: não marca whatsappSentAt.
      whatsappRestricted = true;
      console.warn('[cobranca-whatsapp] mensagem barrada pelo WhatsApp (463: conta restrita)', cob.id);
    } else {
      await db.update(cobrancas).set({ whatsappSentAt: new Date() }).where(eq(cobrancas.id, cob.id));
      whatsappSent = true;
    }
  } catch (err) {
    console.error('[cobranca-whatsapp] falha ao enviar mensagem da cobrança', cob.id, err);
  }

  return {
    id: cob.id,
    valor: centsToReais(cob.valorBaseCents),
    recipientPhone: cob.recipientPhone,
    descricao: cob.descricao,
    status: cob.status,
    createdAt: cob.createdAt,
    whatsappSent,
    whatsappRestricted,
  };
}

export interface CobrancaEnvioListItem {
  id: string;
  valorReais: number;
  descricao: string | null;
  status: Cobranca['status'];
  createdAt: Date;
  paidAt: Date | null;
}

export interface CobrancaEmailListItem extends CobrancaEnvioListItem {
  recipientEmail: string | null;
  emailSentAt: Date | null;
}

export interface CobrancaWhatsappListItem extends CobrancaEnvioListItem {
  recipientPhone: string | null;
  whatsappSentAt: Date | null;
}

/** Últimas 50 cobranças por email do usuário logado, mais recentes primeiro. */
export async function listarCobrancasPorEmail(db: DB, userId: string): Promise<CobrancaEmailListItem[]> {
  const rows = await db
    .select()
    .from(cobrancas)
    .where(and(eq(cobrancas.userId, userId), isNotNull(cobrancas.recipientEmail)))
    .orderBy(desc(cobrancas.createdAt))
    .limit(50);

  return rows.map((r) => ({
    id: r.id,
    valorReais: centsToReais(r.valorBaseCents),
    descricao: r.descricao,
    recipientEmail: r.recipientEmail,
    status: r.status,
    createdAt: r.createdAt,
    paidAt: r.paidAt,
    emailSentAt: r.emailSentAt,
  }));
}

/** Últimas 50 cobranças por WhatsApp do usuário logado, mais recentes primeiro. */
export async function listarCobrancasPorWhatsapp(db: DB, userId: string): Promise<CobrancaWhatsappListItem[]> {
  const rows = await db
    .select()
    .from(cobrancas)
    .where(and(eq(cobrancas.userId, userId), isNotNull(cobrancas.recipientPhone)))
    .orderBy(desc(cobrancas.createdAt))
    .limit(50);

  return rows.map((r) => ({
    id: r.id,
    valorReais: centsToReais(r.valorBaseCents),
    descricao: r.descricao,
    recipientPhone: r.recipientPhone,
    status: r.status,
    createdAt: r.createdAt,
    paidAt: r.paidAt,
    whatsappSentAt: r.whatsappSentAt,
  }));
}

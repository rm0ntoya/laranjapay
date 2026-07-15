import { createHash } from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { paymentLinkClicks, paymentLinks } from '@/db/schema';
import type { GeoInfo } from '@/lib/geo/ipinfo';
import type { BrStateInfo } from '@/lib/geo/br-state';

/** Hash do IP (nunca guardamos o IP em claro) — só pra permitir contagem de
 *  visitantes únicos sem reter dado pessoal identificável diretamente. */
function hashIp(ip: string): string {
  return createHash('sha256').update(ip).digest('hex');
}

export interface RecordClickInput {
  linkId: string;
  ip?: string | null;
  userAgent?: string | null;
  referrer?: string | null;
  geo?: GeoInfo | null;
  brState?: BrStateInfo | null;
}

/** Registra um clique/carregamento da página pública de checkout. Best-effort
 *  por natureza — nunca deve derrubar o checkout se falhar (chamador decide
 *  se envolve em try/catch; aqui só a escrita em si). */
export async function recordPaymentLinkClick(db: DB, input: RecordClickInput): Promise<void> {
  await db.insert(paymentLinkClicks).values({
    linkId: input.linkId,
    ipHash: input.ip ? hashIp(input.ip) : null,
    country: input.geo?.country ?? null,
    countryCode: input.geo?.countryCode ?? null,
    regionCode: input.brState?.code ?? null,
    regionName: input.brState?.name ?? null,
    userAgent: input.userAgent ?? null,
    referrer: input.referrer ?? null,
  });
}

export interface CliqueView {
  id: string;
  country: string | null;
  countryCode: string | null;
  regionCode: string | null;
  regionName: string | null;
  userAgent: string | null;
  referrer: string | null;
  createdAt: Date;
}

export interface ResumoCliques {
  total: number;
  visitantesUnicos: number;
  porPais: { countryCode: string | null; country: string | null; total: number }[];
  porEstado: { regionCode: string | null; regionName: string | null; total: number }[];
  recentes: CliqueView[];
}

/** Resumo de cliques de um link — dono só vê os próprios (checagem de posse
 *  via join com payment_links.user_id). */
export async function resumoCliquesLink(db: DB, userId: string, linkId: string): Promise<ResumoCliques> {
  const [owned] = await db.select({ id: paymentLinks.id })
    .from(paymentLinks)
    .where(and(eq(paymentLinks.id, linkId), eq(paymentLinks.userId, userId)));
  if (!owned) return { total: 0, visitantesUnicos: 0, porPais: [], porEstado: [], recentes: [] };

  const [totais] = await db.select({
    total: sql<number>`count(*)`,
    unicos: sql<number>`count(distinct ${paymentLinkClicks.ipHash})`,
  }).from(paymentLinkClicks).where(eq(paymentLinkClicks.linkId, linkId));

  const porPais = await db.select({
    countryCode: paymentLinkClicks.countryCode,
    country: paymentLinkClicks.country,
    total: sql<number>`count(*)`,
  }).from(paymentLinkClicks)
    .where(eq(paymentLinkClicks.linkId, linkId))
    .groupBy(paymentLinkClicks.countryCode, paymentLinkClicks.country)
    .orderBy(desc(sql`count(*)`));

  const porEstadoRaw = await db.select({
    regionCode: paymentLinkClicks.regionCode,
    regionName: paymentLinkClicks.regionName,
    total: sql<number>`count(*)`,
  }).from(paymentLinkClicks)
    .where(and(eq(paymentLinkClicks.linkId, linkId), sql`${paymentLinkClicks.regionCode} is not null`))
    .groupBy(paymentLinkClicks.regionCode, paymentLinkClicks.regionName)
    .orderBy(desc(sql`count(*)`));

  const recentes = await db.select({
    id: paymentLinkClicks.id,
    country: paymentLinkClicks.country,
    countryCode: paymentLinkClicks.countryCode,
    regionCode: paymentLinkClicks.regionCode,
    regionName: paymentLinkClicks.regionName,
    userAgent: paymentLinkClicks.userAgent,
    referrer: paymentLinkClicks.referrer,
    createdAt: paymentLinkClicks.createdAt,
  }).from(paymentLinkClicks)
    .where(eq(paymentLinkClicks.linkId, linkId))
    .orderBy(desc(paymentLinkClicks.createdAt))
    .limit(50);

  return {
    total: Number(totais?.total ?? 0),
    visitantesUnicos: Number(totais?.unicos ?? 0),
    porPais: porPais.map((p) => ({ ...p, total: Number(p.total) })),
    porEstado: porEstadoRaw.map((p) => ({ ...p, total: Number(p.total) })),
    recentes,
  };
}

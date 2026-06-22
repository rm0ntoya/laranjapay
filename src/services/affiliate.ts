import { eq } from 'drizzle-orm';
import { customAlphabet } from 'nanoid';
import type { DB } from '@/db/client';
import { affiliates, affiliateClicks, affiliateConversions, users, type Affiliate, type AffiliateClick } from '@/db/schema';
import { DomainError } from '@/lib/errors';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const genCode = customAlphabet(CODE_ALPHABET, 8);

export async function criarAfiliado(db: DB, args: { userId: string; code?: string }): Promise<Affiliate> {
  const code = (args.code?.trim() || genCode()).toUpperCase();
  for (let i = 0; i < 5; i++) {
    try {
      const [row] = await db.insert(affiliates).values({ userId: args.userId, code: i === 0 ? code : genCode() }).returning();
      return row;
    } catch (e) {
      const isCollision = e instanceof Error && 'code' in e && (e as { code?: string }).code === '23505' && !args.code;
      if (isCollision && i < 4) continue;
      if (isCollision) throw new DomainError('falha ao gerar código de afiliado', 'AFFILIATE_CODE_COLLISION');
      throw e;
    }
  }
  throw new DomainError('falha ao gerar código de afiliado', 'AFFILIATE_CODE_COLLISION'); // inalcançável: todo iteração retorna ou lança
}

export async function getAfiliadoByUser(db: DB, userId: string): Promise<Affiliate | null> {
  const [r] = await db.select().from(affiliates).where(eq(affiliates.userId, userId));
  return r ?? null;
}
export async function getAfiliadoByCode(db: DB, code: string): Promise<Affiliate | null> {
  const [r] = await db.select().from(affiliates).where(eq(affiliates.code, code.toUpperCase()));
  return r ?? null;
}

export async function registrarClique(db: DB, args: { affiliateId: string; ipHash?: string; userAgent?: string; landingPage?: string; cookieId?: string }): Promise<AffiliateClick> {
  const [r] = await db.insert(affiliateClicks).values(args).returning();
  return r;
}

export async function resolverAtribuicao(db: DB, args: {
  newUserId: string; newUserEmail: string; newUserCpf: string;
  manualCode?: string; cookieCode?: string; sourceClickId?: string;
}): Promise<{ affiliateId: string; needsReview: boolean } | null> {
  // 1. código manual vence cookie
  const code = args.manualCode?.trim() || args.cookieCode?.trim();
  if (!code) return null;
  const aff = await getAfiliadoByCode(db, code);
  if (!aff || aff.status !== 'active') return null;

  // 2. dados do dono do código para antifraude
  const [owner] = await db.select({ email: users.email, cpf: users.cpf }).from(users).where(eq(users.id, aff.userId));

  // 3. autoindicação: mesmo usuário ou mesmo email → recusa.
  //    mesmo CPF do dono → suspeita de multi-conta, não recusa automática: needsReview.
  if (aff.userId === args.newUserId) return null;
  if (owner && owner.email === args.newUserEmail) return null;
  const needsReview = !!(owner && owner.cpf === args.newUserCpf);

  return await db.transaction(async (tx) => {
    const [conv] = await tx.insert(affiliateConversions).values({
      affiliateId: aff.id, referredUserId: args.newUserId, sourceClickId: args.sourceClickId ?? null, needsReview,
    }).returning();
    await tx.update(users).set({ referredByAffiliateId: aff.id }).where(eq(users.id, args.newUserId));
    return { affiliateId: conv.affiliateId, needsReview: conv.needsReview };
  });
}

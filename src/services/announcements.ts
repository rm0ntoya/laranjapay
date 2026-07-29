import { and, desc, eq, or } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { announcements, announcementDismissals, users, type Announcement } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';

export interface CriarAnuncioInput {
  message: string;
  scope: 'global' | 'user';
  targetUserId?: string | null;
  createdBy: string;
}

/** Cria um aviso. `scope='user'` exige `targetUserId`; `scope='global'` ignora targetUserId. */
export async function criarAnuncio(db: DB, input: CriarAnuncioInput): Promise<Announcement> {
  const message = input.message.trim();
  if (!message) throw new DomainError('mensagem é obrigatória', 'MISSING_REQUIRED_FIELD');
  if (input.scope === 'user' && !input.targetUserId) {
    throw new DomainError('usuário alvo é obrigatório para aviso individual', 'MISSING_REQUIRED_FIELD');
  }
  const [row] = await db.insert(announcements).values({
    message,
    scope: input.scope,
    targetUserId: input.scope === 'user' ? input.targetUserId : null,
    createdBy: input.createdBy,
  }).returning();
  return row;
}

export interface AnuncioListItem extends Announcement {
  targetUserEmail: string | null;
}

/** Lista todos os avisos (mais recentes primeiro), com o email do usuário-alvo quando individual. */
export async function listarAnuncios(db: DB): Promise<AnuncioListItem[]> {
  const rows = await db.select({
    id: announcements.id,
    message: announcements.message,
    scope: announcements.scope,
    targetUserId: announcements.targetUserId,
    active: announcements.active,
    createdBy: announcements.createdBy,
    createdAt: announcements.createdAt,
    targetUserEmail: users.email,
  })
    .from(announcements)
    .leftJoin(users, eq(users.id, announcements.targetUserId))
    .orderBy(desc(announcements.createdAt));
  return rows;
}

/** Desativa um aviso — para de aparecer para quem ainda não viu. */
export async function desativarAnuncio(db: DB, id: string): Promise<void> {
  const [row] = await db.update(announcements).set({ active: false }).where(eq(announcements.id, id)).returning();
  if (!row) throw new NotFoundError('aviso não encontrado');
}

/** Retorna o aviso ativo (global ou individual) que o usuário ainda não fechou, ou null. */
export async function getAnuncioAtivo(db: DB, userId: string): Promise<Announcement | null> {
  const rows = await db.select().from(announcements)
    .where(and(
      eq(announcements.active, true),
      or(eq(announcements.scope, 'global'), and(eq(announcements.scope, 'user'), eq(announcements.targetUserId, userId))),
    ))
    .orderBy(desc(announcements.createdAt));

  if (rows.length === 0) return null;

  const dismissed = await db.select({ announcementId: announcementDismissals.announcementId })
    .from(announcementDismissals)
    .where(eq(announcementDismissals.userId, userId));
  const dismissedIds = new Set(dismissed.map((d) => d.announcementId));

  return rows.find((r) => !dismissedIds.has(r.id)) ?? null;
}

/** Marca um aviso como fechado pelo usuário — idempotente, nunca mostra de novo depois disso. */
export async function dismissAnuncio(db: DB, userId: string, announcementId: string): Promise<void> {
  await db.insert(announcementDismissals).values({ announcementId, userId })
    .onConflictDoNothing({ target: [announcementDismissals.announcementId, announcementDismissals.userId] });
}

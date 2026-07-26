import { eq, desc, and } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { scripts, type Script } from '@/db/schema';
import { slugify } from '@/domain/scripts';

export type ScriptInput = {
  title: string;
  shortDescription: string;
  description: string;
  imageUrl: string;
  downloadUrl: string;
  active?: boolean;
};

/** Gera um slug único a partir do título, sufixando -2, -3... em caso de colisão.
 *  excludeId permite reusar o próprio slug ao editar. */
async function uniqueSlug(db: DB, title: string, excludeId?: string): Promise<string> {
  const base = slugify(title);
  let candidate = base;
  let n = 1;
  // Loop pequeno: na prática raríssimo passar de 1-2 iterações.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const rows = await db.select({ id: scripts.id }).from(scripts).where(eq(scripts.slug, candidate));
    const taken = rows.some((r) => r.id !== excludeId);
    if (!taken) return candidate;
    n += 1;
    candidate = `${base}-${n}`;
  }
}

export async function listAllScripts(db: DB): Promise<Script[]> {
  return db.select().from(scripts).orderBy(desc(scripts.createdAt));
}

export async function listActiveScripts(db: DB): Promise<Script[]> {
  return db.select().from(scripts).where(eq(scripts.active, true)).orderBy(desc(scripts.createdAt));
}

export async function getActiveScriptBySlug(db: DB, slug: string): Promise<Script | null> {
  const [row] = await db.select().from(scripts).where(and(eq(scripts.slug, slug), eq(scripts.active, true)));
  return row ?? null;
}

export async function createScript(db: DB, input: ScriptInput): Promise<Script> {
  const slug = await uniqueSlug(db, input.title);
  const [row] = await db.insert(scripts).values({
    slug,
    title: input.title,
    shortDescription: input.shortDescription,
    description: input.description,
    imageUrl: input.imageUrl,
    downloadUrl: input.downloadUrl,
    active: input.active ?? true,
  }).returning();
  return row;
}

export async function updateScript(db: DB, id: string, input: ScriptInput): Promise<Script | null> {
  const slug = await uniqueSlug(db, input.title, id);
  const [row] = await db.update(scripts).set({
    slug,
    title: input.title,
    shortDescription: input.shortDescription,
    description: input.description,
    imageUrl: input.imageUrl,
    downloadUrl: input.downloadUrl,
    active: input.active ?? true,
    updatedAt: new Date(),
  }).where(eq(scripts.id, id)).returning();
  return row ?? null;
}

export async function deleteScript(db: DB, id: string): Promise<boolean> {
  const rows = await db.delete(scripts).where(eq(scripts.id, id)).returning({ id: scripts.id });
  return rows.length > 0;
}

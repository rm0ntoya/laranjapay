import { eq, and, desc } from "drizzle-orm";
import type { DB } from "@/db/client";
import { funnels, type Funnel } from "@/db/schema";
import { defaultFunnelConfig } from "@/domain/funnel/config-schema";
import { NotFoundError, DomainError } from "@/lib/errors";

export async function requireFunnelOwned(
  db: DB,
  userId: string,
  funnelId: string,
): Promise<Funnel> {
  const [f] = await db
    .select()
    .from(funnels)
    .where(and(eq(funnels.id, funnelId), eq(funnels.userId, userId)));
  if (!f) throw new NotFoundError("funil não encontrado");
  return f;
}

export async function criarFunnel(
  db: DB,
  input: { userId: string; name: string; description?: string; country?: "BR" | "GLOBAL" },
): Promise<Funnel> {
  const [f] = await db
    .insert(funnels)
    .values({
      userId: input.userId,
      name: input.name,
      description: input.description ?? null,
      country: input.country ?? "BR",
      configJson: defaultFunnelConfig(),
    })
    .returning();
  return f;
}

export async function listarFunnels(db: DB, userId: string): Promise<Funnel[]> {
  return db
    .select()
    .from(funnels)
    .where(eq(funnels.userId, userId))
    .orderBy(desc(funnels.createdAt));
}

export async function obterFunnel(db: DB, userId: string, funnelId: string): Promise<Funnel> {
  return requireFunnelOwned(db, userId, funnelId);
}

export async function atualizarStatus(
  db: DB,
  userId: string,
  funnelId: string,
  status: Funnel["status"],
): Promise<Funnel> {
  await requireFunnelOwned(db, userId, funnelId);
  const [f] = await db
    .update(funnels)
    .set({ status, updatedAt: new Date() })
    .where(eq(funnels.id, funnelId))
    .returning();
  return f;
}

export async function atualizarNome(
  db: DB,
  userId: string,
  funnelId: string,
  input: { name?: string; description?: string },
): Promise<Funnel> {
  await requireFunnelOwned(db, userId, funnelId);
  const [f] = await db
    .update(funnels)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      updatedAt: new Date(),
    })
    .where(eq(funnels.id, funnelId))
    .returning();
  return f;
}

export async function duplicarFunnel(db: DB, userId: string, funnelId: string): Promise<Funnel> {
  const src = await requireFunnelOwned(db, userId, funnelId);
  const [f] = await db
    .insert(funnels)
    .values({
      userId,
      name: `${src.name} (cópia)`,
      description: src.description,
      country: src.country,
      status: "draft",
      configJson: src.configJson,
    })
    .returning();
  return f;
}

export async function arquivarFunnel(db: DB, userId: string, funnelId: string): Promise<void> {
  await requireFunnelOwned(db, userId, funnelId);
  await db
    .update(funnels)
    .set({ status: "archived", updatedAt: new Date() })
    .where(eq(funnels.id, funnelId));
}

export async function setAiModeEnabled(
  db: DB,
  userId: string,
  funnelId: string,
  enabled: boolean,
): Promise<Funnel> {
  await requireFunnelOwned(db, userId, funnelId);
  const [f] = await db
    .update(funnels)
    .set({ aiModeEnabled: enabled, updatedAt: new Date() })
    .where(eq(funnels.id, funnelId))
    .returning();
  return f;
}

export async function setAiApiKey(
  db: DB,
  userId: string,
  funnelId: string,
  apiKey: string,
): Promise<Funnel> {
  await requireFunnelOwned(db, userId, funnelId);
  if (!apiKey.trim()) throw new DomainError("chave da OpenRouter não pode ser vazia", "INVALID_API_KEY");
  const { encryptSecret } = await import("@/lib/crypto/secret-box");
  const [f] = await db
    .update(funnels)
    .set({ aiApiKeyEncrypted: encryptSecret(apiKey.trim()), updatedAt: new Date() })
    .where(eq(funnels.id, funnelId))
    .returning();
  return f;
}

/** USO INTERNO (webhook/engine). Nunca exponha em server fn — retorna a chave em texto puro. */
export async function getFunnelAiApiKey(db: DB, funnelId: string): Promise<string | null> {
  const [f] = await db.select().from(funnels).where(eq(funnels.id, funnelId));
  if (!f?.aiApiKeyEncrypted) return null;
  const { decryptSecret } = await import("@/lib/crypto/secret-box");
  return decryptSecret(f.aiApiKeyEncrypted);
}

/**
 * Redige o segredo de um Funnel antes de expô-lo ao cliente. Nunca deixe
 * `aiApiKeyEncrypted` (nem em texto puro, nem cifrado) atravessar essa função.
 */
export function toClientFunnel<T extends { aiApiKeyEncrypted?: string | null }>(
  f: T,
): Omit<T, "aiApiKeyEncrypted"> & { aiApiKeyConfigured: boolean } {
  const { aiApiKeyEncrypted, ...rest } = f;
  return {
    ...(rest as Omit<T, "aiApiKeyEncrypted">),
    aiApiKeyConfigured: !!aiApiKeyEncrypted,
  };
}

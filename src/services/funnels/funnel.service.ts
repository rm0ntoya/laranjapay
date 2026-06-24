import { eq, and, desc } from "drizzle-orm";
import type { DB } from "@/db/client";
import { funnels, type Funnel } from "@/db/schema";
import { defaultFunnelConfig } from "@/domain/funnel/config-schema";
import { NotFoundError } from "@/lib/errors";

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

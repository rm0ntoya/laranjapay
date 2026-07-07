// src/services/vendedor-destaque.ts
import { eq, asc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { vendedoresDestaque, type VendedorDestaque } from '@/db/schema';
import { DomainError } from '@/lib/errors';

const LIMITE_VENDEDORES = 5;
const DIA_MS = 86_400_000;

export interface VendedorDestaqueInput {
  nomeExibicao: string;
  usernameExibicao: string;
  avatarAssetId?: string | null;
  valorBaseCents: number;
  mediaDiariaCents?: number;
}

/** Projeta o valor "atual" acumulado a partir de `valorBaseCents` + dias inteiros
 *  passados desde `lastUpdatedAt` * `mediaDiariaCents`. Função pura, sem I/O — evita
 *  precisar de um cron pra atualizar o faturamento simulado diariamente. */
export function projetarValorAtualCents(
  vendedor: Pick<VendedorDestaque, 'valorBaseCents' | 'mediaDiariaCents' | 'lastUpdatedAt'>,
  agora: Date = new Date(),
): number {
  const diasPassados = Math.max(0, Math.floor((agora.getTime() - vendedor.lastUpdatedAt.getTime()) / DIA_MS));
  return vendedor.valorBaseCents + diasPassados * vendedor.mediaDiariaCents;
}

export async function criarVendedorDestaque(db: DB, input: VendedorDestaqueInput): Promise<VendedorDestaque> {
  const existentes = await db.select({ id: vendedoresDestaque.id }).from(vendedoresDestaque);
  if (existentes.length >= LIMITE_VENDEDORES) {
    throw new DomainError('Máximo de 5 vendedores em destaque', 'LIMIT_REACHED');
  }
  const [row] = await db.insert(vendedoresDestaque).values({
    nomeExibicao: input.nomeExibicao,
    usernameExibicao: input.usernameExibicao,
    avatarAssetId: input.avatarAssetId ?? null,
    valorBaseCents: input.valorBaseCents,
    mediaDiariaCents: input.mediaDiariaCents ?? 0,
  }).returning();
  return row;
}

export async function editarVendedorDestaque(
  db: DB,
  id: string,
  input: Partial<VendedorDestaqueInput>,
): Promise<VendedorDestaque> {
  const [atual] = await db.select().from(vendedoresDestaque).where(eq(vendedoresDestaque.id, id));
  if (!atual) throw new DomainError('Vendedor não encontrado', 'NOT_FOUND');

  const mudaValor = input.valorBaseCents !== undefined || input.mediaDiariaCents !== undefined;
  const valorProjetado = projetarValorAtualCents(atual);

  const set: Partial<typeof vendedoresDestaque.$inferInsert> = {};
  if (input.nomeExibicao !== undefined) set.nomeExibicao = input.nomeExibicao;
  if (input.usernameExibicao !== undefined) set.usernameExibicao = input.usernameExibicao;
  if (input.avatarAssetId !== undefined) set.avatarAssetId = input.avatarAssetId;
  if (mudaValor) {
    set.valorBaseCents = input.valorBaseCents ?? valorProjetado;
    if (input.valorBaseCents === undefined) set.valorBaseCents = valorProjetado;
    set.mediaDiariaCents = input.mediaDiariaCents ?? atual.mediaDiariaCents;
    set.lastUpdatedAt = new Date();
  }

  const [row] = await db.update(vendedoresDestaque).set(set).where(eq(vendedoresDestaque.id, id)).returning();
  return row;
}

export async function removerVendedorDestaque(db: DB, id: string): Promise<void> {
  await db.delete(vendedoresDestaque).where(eq(vendedoresDestaque.id, id));
}

export async function listarVendedoresDestaqueRanking(
  db: DB,
  agora: Date = new Date(),
): Promise<Array<VendedorDestaque & { valorAtualCents: number }>> {
  const rows = await db.select().from(vendedoresDestaque).orderBy(asc(vendedoresDestaque.createdAt));
  return rows
    .map((v) => ({ ...v, valorAtualCents: projetarValorAtualCents(v, agora) }))
    .sort((a, b) => b.valorAtualCents - a.valorAtualCents);
}

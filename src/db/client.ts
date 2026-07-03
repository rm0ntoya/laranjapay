import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/db/schema';

const url = process.env.DATABASE_URL ?? process.env.DATABASE_URL_TEST;
if (!url) throw new Error('DATABASE_URL not set');

// Serverless (Vercel Fluid Compute) + Neon: cada instância abre seu próprio pool.
// max:10 × N instâncias estourava o limite de conexões do Neon em picos de deploy/cold-start
// (causa dos 500 "Failed query" intermitentes). Pool pequeno + libera ociosas rápido.
// Ideal também: DATABASE_URL apontar para o endpoint POOLED do Neon (host "-pooler").
export const queryClient = postgres(url, {
  max: process.env.NODE_ENV === 'test' ? 1 : 3,
  idle_timeout: 20,
  connect_timeout: 10,
});
export const db = drizzle(queryClient, { schema });
export type DB = typeof db;
/** Tipo do `tx` recebido dentro de `db.transaction(async (tx) => ...)` — usado por funções que
 *  precisam rodar tanto fora quanto dentro de uma transação (ex.: `revokeAllRefreshTokens`
 *  chamada de dentro da transação de `deleteAccount`). Mesmo idioma de `AnyDb` em ledger.ts. */
export type Tx = Parameters<Parameters<DB['transaction']>[0]>[0];
export type AnyDb = DB | Tx;

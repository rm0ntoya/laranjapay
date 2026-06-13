import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/src/db/schema';

const url = process.env.DATABASE_URL ?? process.env.DATABASE_URL_TEST;
if (!url) throw new Error('DATABASE_URL not set');

// max:1 em teste evita corridas entre pools; em produção, ajustar.
export const queryClient = postgres(url, { max: process.env.NODE_ENV === 'test' ? 1 : 10 });
export const db = drizzle(queryClient, { schema });
export type DB = typeof db;

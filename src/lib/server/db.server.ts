// server-only (sufixo .server) — re-export do client drizzle existente
import { db, type DB } from '@/db/client';

export function getDb(): DB {
  return db;
}

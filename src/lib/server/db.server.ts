// server-only (sufixo .server) — re-export do client drizzle existente
import { db, queryClient, type DB } from '@/db/client';

// Top-level await: runs once per cold-start when callers do `await import(...)`.
// Ensures the wallet column exists before any Drizzle query touches payment_links.
try {
  await queryClient`ALTER TABLE "payment_links" ADD COLUMN IF NOT EXISTS "wallet" text NOT NULL DEFAULT 'onlyup'`;
} catch { /* ignore — column already exists or transient error */ }

export function getDb(): DB {
  return db;
}

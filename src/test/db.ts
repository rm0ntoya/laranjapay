// Carrega .env.test explicitamente: dotenv/config por padrão só lê .env,
// e este harness depende de DATABASE_URL_TEST (definida em .env.test).
import { config } from 'dotenv';
config({ path: '.env.test' });

import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { sql } from 'drizzle-orm';
import * as schema from '@/db/schema';

const url = process.env.DATABASE_URL_TEST;
if (!url) throw new Error('DATABASE_URL_TEST not set');

export const testSql = postgres(url, { max: 1 });
export const testDb = drizzle(testSql, { schema });

let migrated = false;
export async function ensureMigrated() {
  if (migrated) return;
  await migrate(testDb, { migrationsFolder: './migrations' });
  migrated = true;
}

/** Limpa todas as tabelas entre testes (ordem segura com CASCADE). */
export async function truncateAll() {
  await testDb.execute(sql`
    TRUNCATE TABLE
      audit_log, webhook_eventos, verification_codes,
      treasury_withdrawals, asaas_customers, provider_credentials,
      temporary_pix_key_receipts, temporary_pix_sessions, temporary_pix_keys,
      efi_pix_key_receipts, efi_pix_key_sessions, efi_pix_keys,
      pix_dict_lookups, dict_user_daily_quota,
      ledger_entries, transacoes,
      contatos, tickets, notificacoes, security_keys, contas, users,
      user_fees, fee_config,
      api_nonces, api_tokens, api_apps,
      affiliate_commissions, affiliate_conversions, affiliate_clicks, affiliates,
      platform_settings,
      user_whatsapp_numbers, whatsapp_fee_config,
      reminder_send_log,
      mobile_refresh_tokens, login_attempts, verification_attempts,
      user_push_tokens, vendedores_destaque,
      tutorial_progress, tutorial_videos, tutorial_modules,
      scripts, lovable_accounts, cron_runs
    RESTART IDENTITY CASCADE;
  `);
}

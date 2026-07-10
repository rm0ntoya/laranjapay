import { pgTable, uuid, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * Credenciais de provedor externo (Asaas, GGPix, Didit) configuráveis pelo admin sem
 * redeploy. `value_encrypted` sempre passa por secret-box.ts (AES-256-GCM) — mesmo campo
 * não-sensível como BASE_URL é cifrado, por uniformidade de código. Banco vence sobre env
 * var; ausência de linha aqui faz o serviço cair no fallback `process.env`.
 */
export const providerCredentials = pgTable(
  'provider_credentials',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    provider: text('provider').notNull(),
    keyName: text('key_name').notNull(),
    valueEncrypted: text('value_encrypted').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid('updated_by').references(() => users.id),
  },
  (t) => ({
    uq: uniqueIndex('provider_credentials_provider_key_uq').on(t.provider, t.keyName),
  }),
);

export type ProviderCredentialRow = typeof providerCredentials.$inferSelect;

import { pgTable, text, boolean, timestamp } from 'drizzle-orm/pg-core';

/** Cache de consultas DICT (Asaas limita 5/min por conta — spec 2026-07-11).
 *  lookup_key = chave como digitada, trim+lowercase. found=false cacheia negativo
 *  (TTL menor — ver src/services/pix-dict-lookup.ts). Nunca é fonte de verdade — só cache. */
export const pixDictLookups = pgTable('pix_dict_lookups', {
  lookupKey: text('lookup_key').primaryKey(),
  found: boolean('found').notNull(),
  ownerName: text('owner_name'),
  ownerDocument: text('owner_document'),
  bankName: text('bank_name'),
  ispb: text('ispb'),
  keyType: text('key_type'),
  lookedUpAt: timestamp('looked_up_at', { withTimezone: true }).notNull().defaultNow(),
});

export type PixDictLookup = typeof pixDictLookups.$inferSelect;

import { pgTable, uuid, text, timestamp, pgEnum, boolean } from 'drizzle-orm/pg-core';

export const kycStatus = pgEnum('kyc_status', ['pending', 'in_review', 'approved', 'rejected']);
export const userStatus = pgEnum('user_status', ['active', 'suspended']);
export const userRole = pgEnum('user_role', ['user', 'admin']);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  cpf: text('cpf').notNull().unique(),          // normalizado (11 dígitos)
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name'),
  username: text('username').unique(),
  usernameChanged: boolean('username_changed').notNull().default(false),
  kycStatus: kycStatus('kyc_status').notNull().default('pending'),
  emailVerified: boolean('email_verified').notNull().default(false),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  status: userStatus('status').notNull().default('active'),
  role: userRole('role').notNull().default('user'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

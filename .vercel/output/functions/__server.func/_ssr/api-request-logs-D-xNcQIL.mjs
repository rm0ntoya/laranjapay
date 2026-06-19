import { p as pgTable, t as timestamp, h as text, j as boolean, u as uuid, k as integer, m as pgEnum, n as index } from "../_libs/drizzle-orm.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
const kycStatus = pgEnum("kyc_status", ["pending", "in_review", "approved", "rejected"]);
const userStatus = pgEnum("user_status", ["active", "suspended"]);
const userRole = pgEnum("user_role", ["user", "admin"]);
const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  cpf: text("cpf").notNull().unique(),
  // normalizado (11 dígitos)
  passwordHash: text("password_hash").notNull(),
  fullName: text("full_name"),
  username: text("username").unique(),
  usernameChanged: boolean("username_changed").notNull().default(false),
  kycStatus: kycStatus("kyc_status").notNull().default("pending"),
  status: userStatus("status").notNull().default("active"),
  role: userRole("role").notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
const USE_CASES = ["checkout", "ecommerce", "fintech", "igaming", "infoproduto", "marketplace", "saas", "outro"];
const apiApps = pgTable("api_apps", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  clientId: text("client_id").notNull().unique(),
  secretHash: text("secret_hash").notNull(),
  signingKeyHash: text("signing_key_hash").notNull(),
  scopes: text("scopes").array().notNull().default([]),
  description: text("description"),
  useCase: text("use_case").$type(),
  webhookUrl: text("webhook_url"),
  ipWhitelist: text("ip_whitelist").array().notNull().default([]),
  active: boolean("active").notNull().default(true),
  failedAuthAttempts: text("failed_auth_attempts").notNull().default("0"),
  authBlockedUntil: timestamp("auth_blocked_until", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byUser: index("api_apps_user_idx").on(t.userId)
}));
const apiTokens = pgTable("api_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  appId: uuid("app_id").notNull().references(() => apiApps.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byApp: index("api_tokens_app_idx").on(t.appId, t.expiresAt)
}));
const apiNonces = pgTable("api_nonces", {
  nonce: text("nonce").primaryKey(),
  appId: uuid("app_id").notNull().references(() => apiApps.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byCreated: index("api_nonces_created_idx").on(t.createdAt)
}));
const apiRequestLogs = pgTable("api_request_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  appId: uuid("app_id").notNull().references(() => apiApps.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  method: text("method").notNull().default("GET"),
  statusCode: integer("status_code").notNull(),
  durationMs: integer("duration_ms"),
  ip: text("ip"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byApp: index("api_request_logs_app_idx").on(t.appId, t.createdAt)
}));
const apiRequestLogs$1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  apiRequestLogs
}, Symbol.toStringTag, { value: "Module" }));
export {
  USE_CASES as U,
  apiApps as a,
  apiNonces as b,
  apiRequestLogs as c,
  apiTokens as d,
  userRole as e,
  userStatus as f,
  apiRequestLogs$1 as g,
  kycStatus as k,
  users as u
};

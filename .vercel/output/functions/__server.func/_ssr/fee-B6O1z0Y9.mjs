import { f as feeConfig, u as userFees } from "./fees-Di-fo66A.mjs";
import { DomainError } from "./errors-DCp6SoFk.mjs";
import { e as eq } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
const DEFAULT_FEE_CONFIG = {
  cashIn: { percentBps: 200, fixedCents: 50 },
  cashOut: { percentBps: 200, fixedCents: 50 }
};
function validarSchedule(percentBps, fixedCents) {
  if (!Number.isInteger(percentBps) || percentBps < 0 || percentBps >= 1e4)
    throw new DomainError("percentual inválido", "INVALID_FEE");
  if (!Number.isInteger(fixedCents) || fixedCents < 0)
    throw new DomainError("taxa fixa inválida", "INVALID_FEE");
}
async function getGlobalFeeConfig(db) {
  const [r] = await db.select().from(feeConfig).where(eq(feeConfig.id, "global"));
  if (!r) return DEFAULT_FEE_CONFIG;
  return {
    cashIn: { percentBps: r.cashInPercentBps, fixedCents: r.cashInFixedCents },
    cashOut: { percentBps: r.cashOutPercentBps, fixedCents: r.cashOutFixedCents }
  };
}
async function setGlobalFeeConfig(db, config) {
  validarSchedule(config.cashIn.percentBps, config.cashIn.fixedCents);
  validarSchedule(config.cashOut.percentBps, config.cashOut.fixedCents);
  const values = {
    id: "global",
    cashInPercentBps: config.cashIn.percentBps,
    cashInFixedCents: config.cashIn.fixedCents,
    cashOutPercentBps: config.cashOut.percentBps,
    cashOutFixedCents: config.cashOut.fixedCents,
    updatedAt: /* @__PURE__ */ new Date()
  };
  await db.insert(feeConfig).values(values).onConflictDoUpdate({ target: feeConfig.id, set: values });
}
async function getUserFees(db, userId) {
  const [r] = await db.select().from(userFees).where(eq(userFees.userId, userId));
  if (!r) return null;
  return {
    cashInPercentBps: r.cashInPercentBps,
    cashInFixedCents: r.cashInFixedCents,
    cashOutPercentBps: r.cashOutPercentBps,
    cashOutFixedCents: r.cashOutFixedCents
  };
}
async function setUserFees(db, userId, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (v != null && (!Number.isInteger(v) || v < 0 || k.includes("Percent") && v >= 1e4)) {
      throw new DomainError("valor de taxa inválido", "INVALID_FEE");
    }
  }
  const values = { userId, ...patch, updatedAt: /* @__PURE__ */ new Date() };
  await db.insert(userFees).values(values).onConflictDoUpdate({ target: userFees.userId, set: { ...patch, updatedAt: /* @__PURE__ */ new Date() } });
}
async function clearUserFees(db, userId) {
  await db.delete(userFees).where(eq(userFees.userId, userId));
}
async function resolveFeeConfig(db, userId) {
  const global = await getGlobalFeeConfig(db);
  const ov = await getUserFees(db, userId);
  if (!ov) return global;
  return {
    cashIn: {
      percentBps: ov.cashInPercentBps ?? global.cashIn.percentBps,
      fixedCents: ov.cashInFixedCents ?? global.cashIn.fixedCents
    },
    cashOut: {
      percentBps: ov.cashOutPercentBps ?? global.cashOut.percentBps,
      fixedCents: ov.cashOutFixedCents ?? global.cashOut.fixedCents
    }
  };
}
export {
  clearUserFees,
  getGlobalFeeConfig,
  getUserFees,
  resolveFeeConfig,
  setGlobalFeeConfig,
  setUserFees
};

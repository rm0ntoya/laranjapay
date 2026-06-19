function assertCents(value) {
  if (!Number.isInteger(value)) throw new Error(`cents must be integer, got ${value}`);
  if (value < 0) throw new Error(`cents must be >= 0, got ${value}`);
  if (value > Number.MAX_SAFE_INTEGER) throw new Error(`cents overflow: ${value}`);
}
function fee(baseCents, s) {
  assertCents(baseCents);
  if (!Number.isInteger(s.percentBps) || s.percentBps < 0) throw new Error("invalid percentBps");
  assertCents(s.fixedCents);
  const pct = Math.ceil(baseCents * s.percentBps / 1e4);
  return pct + s.fixedCents;
}
const MIN_CASH_IN_INVALID = "cash-in value too low: net credit would be <= 0";
function cashInFace(valueCents, s) {
  assertCents(valueCents);
  const feeCents = fee(valueCents, s);
  const netCreditCents = valueCents - feeCents;
  if (netCreditCents <= 0) throw new Error(MIN_CASH_IN_INVALID);
  return { payerPaysCents: valueCents, feeCents, netCreditCents };
}
function cashInNet(desiredNetCents, s) {
  assertCents(desiredNetCents);
  if (desiredNetCents <= 0) throw new Error("desired net must be > 0");
  const denom = 1 - s.percentBps / 1e4;
  if (denom <= 0) throw new Error("percentBps >= 100% is not invertible");
  let face = Math.ceil((desiredNetCents + s.fixedCents) / denom);
  while (face - fee(face, s) < desiredNetCents) face += 1;
  while (face - 1 - fee(face - 1, s) >= desiredNetCents) face -= 1;
  const feeCents = fee(face, s);
  return { payerPaysCents: face, feeCents, netCreditCents: face - feeCents };
}
function cashOut(amountCents, s) {
  assertCents(amountCents);
  if (amountCents <= 0) throw new Error("amount must be > 0");
  const feeCents = fee(amountCents, s);
  return { amountCents, feeCents, totalDebitCents: amountCents + feeCents };
}
export {
  cashInNet as a,
  cashOut as b,
  cashInFace as c
};

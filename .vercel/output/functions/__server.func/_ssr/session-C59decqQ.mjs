import { u as unsealData, s as sealData } from "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
const COOKIE = "ultrapay_session";
const TTL = 60 * 60 * 8;
function password() {
  const p = process.env.SESSION_SECRET;
  if (!p || p.length < 32) throw new Error("SESSION_SECRET ausente ou < 32 chars");
  return p;
}
async function sealSession(data) {
  return sealData(data, { password: password(), ttl: TTL });
}
async function unsealSession(sealed) {
  if (!sealed) return {};
  try {
    return await unsealData(sealed, { password: password(), ttl: TTL }) ?? {};
  } catch {
    return {};
  }
}
async function getUserId() {
  const { getCookie } = await import("./server-BxFQHpYz.mjs").then(function(n) {
    return n.b;
  });
  return (await unsealSession(getCookie(COOKIE))).userId;
}
async function requireUserId() {
  const id = await getUserId();
  if (!id) throw new Error("UNAUTHENTICATED");
  return id;
}
async function setSession(userId) {
  const { setCookie } = await import("./server-BxFQHpYz.mjs").then(function(n) {
    return n.b;
  });
  setCookie(COOKIE, await sealSession({ userId }), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: TTL
  });
}
async function clearSession() {
  const { deleteCookie } = await import("./server-BxFQHpYz.mjs").then(function(n) {
    return n.b;
  });
  deleteCookie(COOKIE);
}
export {
  clearSession,
  getUserId,
  requireUserId,
  sealSession,
  setSession,
  unsealSession
};

const buckets = /* @__PURE__ */ new Map();
function checkRateLimit(key, opts) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now >= b.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    return true;
  }
  if (b.count >= opts.limit) return false;
  b.count++;
  return true;
}
function clientIpFrom(headers) {
  const get = (k) => headers instanceof Headers ? headers.get(k) : headers[k];
  const xff = get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return get("x-real-ip") ?? "unknown";
}
export {
  checkRateLimit,
  clientIpFrom
};

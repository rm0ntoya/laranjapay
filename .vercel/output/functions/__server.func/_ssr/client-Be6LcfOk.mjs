import { createHmac, timingSafeEqual } from "node:crypto";
function verifyWebhookSignature(args) {
  const tolerance = args.toleranceSeconds ?? 300;
  const now = Math.floor(Date.now() / 1e3);
  if (!Number.isFinite(args.timestamp) || Math.abs(now - args.timestamp) > tolerance) return false;
  const expected = createHmac("sha256", args.secret).update(args.rawBody, "utf8").digest("hex");
  const a = Buffer.from(expected, "hex");
  let b;
  try {
    b = Buffer.from(args.signature, "hex");
  } catch {
    return false;
  }
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
function createDiditClient(cfg) {
  const doFetch = cfg.fetchImpl ?? fetch;
  return {
    async createSession(input) {
      const res = await doFetch(`${cfg.baseUrl}/session/`, {
        method: "POST",
        headers: { "x-api-key": cfg.apiKey, "content-type": "application/json" },
        body: JSON.stringify({
          workflow_id: cfg.workflowId,
          vendor_data: input.vendorData,
          callback: input.callback,
          language: input.language ?? "pt",
          ...input.email ? { contact_details: { email: input.email, send_notification_emails: true } } : {},
          ...input.expectedDetails ? { expected_details: input.expectedDetails } : {}
        })
      });
      if (!res.ok) throw new Error(`Didit create-session failed: ${res.status}`);
      const json = await res.json();
      return { sessionId: json.session_id, url: json.url, status: json.status };
    }
  };
}
export {
  createDiditClient as c,
  verifyWebhookSignature as v
};

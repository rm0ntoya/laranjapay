import { createHmac, timingSafeEqual } from 'node:crypto';

export interface VerifyArgs {
  rawBody: string;
  signature: string;
  timestamp: number;
  secret: string;
  toleranceSeconds?: number;
}

export function verifyWebhookSignature(args: VerifyArgs): boolean {
  const tolerance = args.toleranceSeconds ?? 300;
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(args.timestamp) || Math.abs(now - args.timestamp) > tolerance) return false;
  const expected = createHmac('sha256', args.secret).update(args.rawBody, 'utf8').digest('hex');
  const a = Buffer.from(expected, 'hex');
  let b: Buffer;
  try {
    b = Buffer.from(args.signature, 'hex');
  } catch {
    return false;
  }
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export interface CreateSessionInput {
  vendorData: string;
  callback: string;
  email?: string;
  language?: string;
  expectedDetails?: Record<string, unknown>;
}

export interface CreateSessionResult {
  sessionId: string;
  url: string;
  status: string;
}

export interface DiditClient {
  createSession(input: CreateSessionInput): Promise<CreateSessionResult>;
}

export interface DiditClientConfig {
  baseUrl: string;
  apiKey: string;
  workflowId: string;
  fetchImpl?: typeof fetch;
}

export function createDiditClient(cfg: DiditClientConfig): DiditClient {
  const doFetch = cfg.fetchImpl ?? fetch;
  return {
    async createSession(input) {
      const res = await doFetch(`${cfg.baseUrl}/session/`, {
        method: 'POST',
        headers: { 'x-api-key': cfg.apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({
          workflow_id: cfg.workflowId,
          vendor_data: input.vendorData,
          callback: input.callback,
          language: input.language ?? 'pt',
          ...(input.email ? { contact_details: { email: input.email, send_notification_emails: true } } : {}),
          ...(input.expectedDetails ? { expected_details: input.expectedDetails } : {}),
        }),
      });
      if (!res.ok) throw new Error(`Didit create-session failed: ${res.status}`);
      const json = (await res.json()) as { session_id: string; url: string; status: string };
      return { sessionId: json.session_id, url: json.url, status: json.status };
    },
  };
}

import { randomUUID } from 'node:crypto';

export function makeRequestId(): string {
  return randomUUID();
}

export function apiSuccess<T>(data: T, extra?: Record<string, unknown>, status = 200): Response {
  const body = {
    success: true,
    ...extra,
    ...((data !== null && typeof data === 'object' && !Array.isArray(data)) ? data : { data }),
    request_id: makeRequestId(),
    timestamp: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function apiError(
  code: string,
  message: string,
  status: number,
  details?: Record<string, unknown>,
): Response {
  const body = {
    success: false,
    error: code,
    message,
    ...(details ? { details } : {}),
    request_id: makeRequestId(),
    timestamp: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function accepted<T>(data: T, message = 'PENDING'): Response {
  const body = {
    success: true,
    data,
    message,
    request_id: makeRequestId(),
    timestamp: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body), {
    status: 202,
    headers: { 'Content-Type': 'application/json' },
  });
}

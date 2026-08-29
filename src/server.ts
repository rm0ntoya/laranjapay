import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

/**
 * Security headers applied to every response.
 *
 * CSP notes:
 *  - 'unsafe-inline' for style-src is required by Tailwind / Radix UI inline styles.
 *  - 'unsafe-inline' for script-src is required because TanStack Start injects
 *    inline hydration scripts. Tighten this once nonces or a hash-based CSP is
 *    implemented (remove unsafe-inline, add per-request nonce to script tags).
 *  - connect-src allows all HTTPS origins so the app can call BsPay / Didit APIs.
 *    Tighten to explicit origins if the set stabilises.
 *  - TODO: audit and tighten CSP when moving to production hardening.
 */
const IS_PROD = process.env.NODE_ENV === "production";

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  // 2 years; safe to send over HTTP too (browsers ignore it on plain HTTP)
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  // CSP SÓ em produção. Em dev, um CSP estrito quebra o runtime do Vite
  // (HMR via WebSocket ws:, eval do dev server) e impede a hidratação —
  // deixando a página em branco/carregando. Headers acima são inofensivos em dev.
  ...(IS_PROD
    ? {
        "Content-Security-Policy": [
          "default-src 'self'",
          // imagens externas (ex.: social/og em storage.googleapis.com) permitidas via https
          "img-src 'self' data: blob: https:",
          // Google Fonts: o <link> do CSS vem de fonts.googleapis.com
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          // googletagmanager.com serve o gtag.js do GA4. Sem esta origem o
          // navegador bloqueia o script e a medição morre em silêncio: o
          // dataLayer enfileira os eventos e nada nunca é enviado.
          "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
          "connect-src 'self' https:",
          // Google Fonts: os arquivos .woff2 vêm de fonts.gstatic.com
          "font-src 'self' data: https://fonts.gstatic.com",
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ].join("; "),
      }
    : {}),
};

function applySecurityHeaders(response: Response): Response {
  // Mutate headers when possible; otherwise clone into a new Response.
  try {
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      response.headers.set(key, value);
    }
    return response;
  } catch {
    // Headers are immutable (e.g. opaque responses) — rebuild with merged headers.
    const merged = new Headers(response.headers);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      merged.set(key, value);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: merged,
    });
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const normalized = await normalizeCatastrophicSsrResponse(response);
      return applySecurityHeaders(normalized);
    } catch (error) {
      console.error(error);
      return applySecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};

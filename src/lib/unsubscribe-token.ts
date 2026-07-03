// src/lib/unsubscribe-token.ts
//
// Token de descadastro de broadcast (Plano 2b, Task 5 — LGPD). HMAC determinístico
// a partir de `userId + secret`, no formato `${userId}.${hmacHex}` — o próprio token
// carrega o userId, então a rota pública `/unsubscribe/:token` não precisa de uma
// tabela de tokens nem de sessão pra descobrir de quem é o link. Mesmo padrão de
// primitivas de `src/lib/api-signature.ts` (createHmac + timingSafeEqual pra
// comparação em tempo constante, evitando timing attack).
//
// Secret: reaproveita SESSION_SECRET (o mesmo secret app-wide já usado por
// `src/lib/session.ts` pra selar o cookie de sessão). É apropriado aqui porque é um
// secret interno da aplicação, não uma chave de assinatura por-integração feita pra
// ser compartilhada com terceiros (ao contrário de BSPAY_CLIENT_SECRET,
// DIDIT_WEBHOOK_SECRET, GGPIXAPI_WEBHOOK_HMAC_SECRET etc.) — não faz sentido criar
// uma env var nova só pra isso.
import { createHmac, timingSafeEqual } from 'node:crypto';

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET ausente ou < 32 chars');
  return s;
}

function hmacFor(userId: string): string {
  return createHmac('sha256', secret()).update(userId).digest('hex');
}

/** Gera o token de descadastro pra um usuário. Determinístico: chamar de novo pro
 *  mesmo userId sempre produz o mesmo token (não há estado/expiração). */
export function signUnsubscribeToken(userId: string): string {
  return `${userId}.${hmacFor(userId)}`;
}

/** Verifica um token de descadastro. Retorna o `userId` embutido se a assinatura
 *  bate, ou `null` se o token estiver ausente, malformado ou adulterado. */
export function verifyUnsubscribeToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const idx = token.indexOf('.');
  if (idx === -1) return null;
  const userId = token.slice(0, idx);
  const provided = token.slice(idx + 1);
  if (!userId || !provided) return null;

  const expected = hmacFor(userId);
  try {
    const expectedBuf = Buffer.from(expected, 'hex');
    const providedBuf = Buffer.from(provided, 'hex');
    if (providedBuf.length !== expectedBuf.length) return null;
    return timingSafeEqual(expectedBuf, providedBuf) ? userId : null;
  } catch {
    return null;
  }
}

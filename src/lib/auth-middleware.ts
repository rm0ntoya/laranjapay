// auth-middleware.ts — lives outside src/lib/server/ so the TanStack Start
// import-protection plugin doesn't block it from being imported at module scope
// in *.functions.ts files (which are reachable from the client bundle entry).
// The .server() callback still executes only on the server.
import { createMiddleware } from '@tanstack/react-start';
import { renewSessionIfStale, requireUserId } from '@/lib/session';

export const authMiddleware = createMiddleware({ type: 'function' }).server(
  async ({ next }) => {
    const userId = await requireUserId();
    // Renovação deslizante: todo server fn autenticado estende a sessão pelo TTL cheio (com
    // guarda interna, então não vira um Set-Cookie por chamada). É o que faz "inatividade"
    // significar de fato ausência de requests — antes o cookie tinha prazo absoluto de 8h e
    // morria mesmo com o usuário usando o app todo dia. Best-effort: falhar aqui não pode
    // derrubar a chamada que o usuário pediu.
    try {
      await renewSessionIfStale();
    } catch (err) {
      console.error('[authMiddleware] renovação de sessão falhou', String(err));
    }
    return next({ context: { userId } });
  },
);

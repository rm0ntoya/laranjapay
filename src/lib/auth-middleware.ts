// auth-middleware.ts — lives outside src/lib/server/ so the TanStack Start
// import-protection plugin doesn't block it from being imported at module scope
// in *.functions.ts files (which are reachable from the client bundle entry).
// The .server() callback still executes only on the server.
import { createMiddleware } from '@tanstack/react-start';
import { requireUserId } from '@/lib/session';

export const authMiddleware = createMiddleware({ type: 'function' }).server(
  async ({ next }) => {
    const userId = await requireUserId();
    return next({ context: { userId } });
  },
);

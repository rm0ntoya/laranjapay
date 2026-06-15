// Re-export from shared location so server-only code can still import from here.
// The actual definition lives in @/lib/auth-middleware (outside server/) so that
// *.functions.ts files (client-reachable) can import it without triggering the
// TanStack Start import-protection plugin.
export { authMiddleware } from '@/lib/auth-middleware';

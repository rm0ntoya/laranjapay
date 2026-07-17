import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

/** Registra (de forma idempotente) os schedules QStash que substituem os crons
 *  de 5min removidos do vercel.json (Hobby plan só permite cron diário).
 *  Sem isso, /api/cron/cobranca-reminders e /api/cron/flow-jobs nunca são
 *  invocados em prod — o endpoint existe e está deployado, mas ninguém bate nele.
 *
 *  Admin-only, auth via cookie de sessão (mesmo mecanismo usado pelas server
 *  functions admin, mas validado manualmente aqui pois isto é uma rota HTTP
 *  crua, não uma server function). Idempotente: consulta os schedules
 *  existentes na QStash antes de criar, então pode ser chamado várias vezes
 *  sem duplicar. */

const QSTASH_API = 'https://qstash.upstash.io/v2/schedules';

interface QStashSchedule {
  scheduleId: string;
  destination: string;
  cron: string;
}

const TARGETS = [
  { name: 'cobranca-reminders', path: '/api/cron/cobranca-reminders', cron: '*/5 * * * *' },
  { name: 'flow-jobs', path: '/api/cron/flow-jobs', cron: '*/5 * * * *' },
  { name: 'broadcast-whatsapp', path: '/api/cron/broadcast-whatsapp', cron: '*/5 * * * *' },
  { name: 'broadcast-email', path: '/api/cron/broadcast-email', cron: '*/5 * * * *' },
  { name: 'temp-pix-key-maintenance', path: '/api/cron/temp-pix-key-maintenance', cron: '*/1 * * * *' },
  { name: 'efi-pix-key-maintenance', path: '/api/cron/efi-pix-key-maintenance', cron: '*/1 * * * *' },
] as const;

export const Route = createFileRoute('/api/admin/registrar-schedules')({
  server: {
    handlers: {
      POST: async () => {
        const { getUserId } = await import('@/lib/session');
        const userId = await getUserId();
        if (!userId) return new Response('unauthorized', { status: 401 });

        const { getDb } = await import('@/lib/server/db.server');
        const { assertAdmin } = await import('@/services/admin/access');
        try {
          await assertAdmin(getDb(), userId);
        } catch {
          return new Response('forbidden', { status: 403 });
        }

        const token = process.env.QSTASH_TOKEN;
        const rawAppUrl = process.env.APP_URL;
        const appUrl = rawAppUrl && !/^https?:\/\//.test(rawAppUrl) ? `https://${rawAppUrl}` : rawAppUrl;
        if (!token) {
          return new Response(JSON.stringify({ ok: false, error: 'QSTASH_TOKEN ausente' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (!appUrl) {
          return new Response(JSON.stringify({ ok: false, error: 'APP_URL ausente' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        try {
          const listRes = await fetch(QSTASH_API, {
            method: 'GET',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!listRes.ok) {
            const text = await listRes.text();
            return new Response(
              JSON.stringify({ ok: false, error: `falha ao listar schedules: ${listRes.status} ${text}` }),
              { status: 502, headers: { 'Content-Type': 'application/json' } },
            );
          }
          const existingSchedules = (await listRes.json()) as QStashSchedule[];

          const created: string[] = [];
          const existing: string[] = [];

          for (const target of TARGETS) {
            const destination = `${appUrl}${target.path}`;
            const already = existingSchedules.some((s) => s.destination.endsWith(target.path));
            if (already) {
              existing.push(target.name);
              continue;
            }

            // API real do QStash v2: destination vai na URL do POST
            // (/v2/schedules/{destination}) e cron/method vão em headers
            // Upstash-* — não em body JSON (isso causava 400 invalid destination).
            // destination vai literal na URL (sem encodeURIComponent — o QStash
            // não decodifica e rejeitaria o scheme https%3A%2F%2F como inválido)
            const createRes = await fetch(`${QSTASH_API}/${destination}`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Upstash-Cron': target.cron,
                'Upstash-Method': 'POST',
              },
            });

            if (!createRes.ok) {
              const text = await createRes.text();
              return new Response(
                JSON.stringify({
                  ok: false,
                  error: `falha ao criar schedule ${target.name}: ${createRes.status} ${text}`,
                  created,
                  existing,
                }),
                { status: 502, headers: { 'Content-Type': 'application/json' } },
              );
            }
            created.push(target.name);
          }

          return new Response(JSON.stringify({ ok: true, created, existing }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        } catch (e) {
          return new Response(JSON.stringify({ ok: false, error: String(e) }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      },
    },
  },
});

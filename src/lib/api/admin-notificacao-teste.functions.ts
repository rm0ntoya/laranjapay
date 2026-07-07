import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from '@/lib/api/admin.functions';
import { NOTIFICACAO_TEMPLATES } from '@/lib/notificacao-teste';

export const buscarUsuariosParaNotificacaoTesteFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ q: z.string().min(1).max(120) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarUsuarios } = await import('@/services/admin/usuarios');
    const { items } = await listarUsuarios(getDb(), { q: data.q, limit: 10 });
    return items.map((u) => ({ id: u.id, email: u.email, username: u.username, fullName: u.fullName }));
  });

const AgendarInput = z
  .object({
    userId: z.string().uuid(),
    canal: z.enum(['ambos', 'expo', 'webpush']),
    template: z.enum(NOTIFICACAO_TEMPLATES),
    valorReais: z.number().positive().max(1_000_000),
    quantidade: z.number().int().min(1).max(50),
    intervaloModo: z.enum(['fixo', 'aleatorio']),
    intervaloMinMinutos: z.number().min(0.0166667).max(1440),
    intervaloMaxMinutos: z.number().min(0.0166667).max(1440).optional(),
  })
  .refine(
    (v) => v.intervaloModo === 'fixo' || (v.intervaloMaxMinutos !== undefined && v.intervaloMaxMinutos >= v.intervaloMinMinutos),
    { message: 'intervaloMaxMinutos deve ser >= intervaloMinMinutos no modo aleatório', path: ['intervaloMaxMinutos'] },
  );

/** Agenda `quantidade` notificações de teste para `userId`, uma logo (delay 0)
 *  e as demais espaçadas pelo intervalo escolhido (fixo ou sorteado dentro do
 *  intervalo min/max), publicando cada uma via QStash com delay individual
 *  para `/api/cron/notificacao-teste-deliver`. Reaproveita o mesmo mecanismo
 *  de assinatura QStash já usado pelos crons existentes (ver
 *  `src/routes/api/admin/registrar-schedules.ts`). */
export const agendarNotificacaoTesteFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(AgendarInput)
  .handler(async ({ data }) => {
    const token = process.env.QSTASH_TOKEN;
    const rawAppUrl = process.env.APP_URL;
    const appUrl = rawAppUrl && !/^https?:\/\//.test(rawAppUrl) ? `https://${rawAppUrl}` : rawAppUrl;
    if (!token) throw new Error('QSTASH_TOKEN ausente');
    if (!appUrl) throw new Error('APP_URL ausente');

    const { buildNotificacaoTeste, computeDelaysSegundos } = await import('@/lib/notificacao-teste');
    const { title, body } = buildNotificacaoTeste(data.template, data.valorReais);
    const delaysSegundos = computeDelaysSegundos(data);

    const destino = `${appUrl}/api/cron/notificacao-teste-deliver`;
    for (const delay of delaysSegundos) {
      const res = await fetch(`https://qstash.upstash.io/v2/publish/${destino}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Upstash-Delay': `${delay}s`,
        },
        body: JSON.stringify({ userId: data.userId, canal: data.canal, title, body }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`QStash publish falhou (${res.status}): ${errText}`);
      }
    }

    return { ok: true as const, agendadas: data.quantidade, delaysSegundos };
  });

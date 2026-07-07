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
 *  intervalo min/max). O agendamento em si roda no EC2 do whatsapp-service
 *  (processo Node de vida longa, sem timeout de função serverless) — reaproveita
 *  a mesma URL/API key já usadas pelo envio de WhatsApp
 *  (`src/services/cobranca-envio.ts`), não QStash: o QStash free tier tem cota
 *  diária de 1000 publishes e os crons de 5min já existentes (ver
 *  `src/routes/api/admin/registrar-schedules.ts`) consomem quase toda ela
 *  sozinhos. O EC2 recebe a lista de delays + destino e faz `setTimeout` por
 *  item, chamando de volta `/api/cron/notificacao-teste-deliver` autenticado
 *  via CRON_SECRET (ver esse arquivo — aceita CRON_SECRET independente de
 *  chaves QStash configuradas). */
export const agendarNotificacaoTesteFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(AgendarInput)
  .handler(async ({ data }) => {
    const serviceUrl = process.env.WHATSAPP_SERVICE_URL;
    const serviceKey = process.env.WHATSAPP_SERVICE_API_KEY;
    const cronSecret = process.env.CRON_SECRET;
    const rawAppUrl = process.env.APP_URL;
    const appUrl = rawAppUrl && !/^https?:\/\//.test(rawAppUrl) ? `https://${rawAppUrl}` : rawAppUrl;
    if (!serviceUrl) throw new Error('WHATSAPP_SERVICE_URL ausente');
    if (!cronSecret) throw new Error('CRON_SECRET ausente');
    if (!appUrl) throw new Error('APP_URL ausente');

    const { buildNotificacaoTeste, computeDelaysSegundos } = await import('@/lib/notificacao-teste');
    const { title, body } = buildNotificacaoTeste(data.template, data.valorReais);
    const delaysSegundos = computeDelaysSegundos(data);

    const destino = `${appUrl}/api/cron/notificacao-teste-deliver`;
    const res = await fetch(`${serviceUrl}/agendar-notificacoes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': serviceKey ?? '',
      },
      body: JSON.stringify({
        destino,
        secret: cronSecret,
        itens: delaysSegundos.map((delaySegundos) => ({ delaySegundos, userId: data.userId, canal: data.canal, title, body })),
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Agendamento no EC2 falhou (${res.status}): ${errText}`);
    }

    return { ok: true as const, agendadas: data.quantidade, delaysSegundos };
  });

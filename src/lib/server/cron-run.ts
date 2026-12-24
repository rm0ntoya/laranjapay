import { verifyCronRequest } from '@/lib/server/cron-auth';

/**
 * Envelope único das rotas `api/cron/*`: autoriza, executa e REGISTRA a execução.
 *
 * O registro é o ponto: entre a migração pro Vercel e 2026-08-04 nenhum cron rodou em
 * produção e ninguém percebeu por meses, porque um job parado não produz sinal nenhum — o
 * sintoma (cartão fora do extrato, webhook não entregue) aparece longe da causa. Com uma
 * linha por execução dá para responder "quando esse job rodou pela última vez?".
 *
 * Garantias:
 * - **falha do job não vira 500 silencioso**: o erro é gravado e devolvido como 500 com
 *   corpo JSON, para aparecer também no log da Lambda;
 * - **falha ao registrar nunca derruba o job**: monitoramento não pode quebrar produção;
 * - 401 não gera linha — requisição não autorizada não é execução (senão os schedules
 *   órfãos do Upstash, que batem e tomam 401, poluiriam o histórico).
 */
export function cronHandler<T>(job: string, fn: () => Promise<T>) {
  return async ({ request }: { request: Request }): Promise<Response> => {
    const authorized = await verifyCronRequest(request.clone());
    if (!authorized) return new Response('unauthorized', { status: 401 });

    const startedAt = Date.now();
    let runId: string | null = null;
    try {
      const { getDb } = await import('@/lib/server/db.server');
      const { iniciarCronRun } = await import('@/services/cron-monitor');
      runId = await iniciarCronRun(getDb(), job);
    } catch (e) {
      console.error(`[cron/${job}] não foi possível registrar o início da execução`, e);
    }

    try {
      const resultado = await fn();
      // Vários jobs capturam o próprio erro e devolvem `{ ok: false, error }` com HTTP 200
      // (comportamento antigo, mantido de propósito para o agendador não ficar em retry
      // eterno). Sem esta checagem o monitor marcaria essas execuções como sucesso e o
      // painel mostraria verde num job que não faz nada há semanas.
      const falhouNoCorpo =
        typeof resultado === 'object' && resultado !== null && (resultado as { ok?: unknown }).ok === false;

      await fecharRun(job, runId, {
        ok: !falhouNoCorpo,
        resultado,
        erro: falhouNoCorpo ? String((resultado as { error?: unknown }).error ?? 'job retornou ok:false') : undefined,
        startedAt,
      });
      return new Response(JSON.stringify(resultado ?? { ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    } catch (err) {
      const mensagem = err instanceof Error ? (err.stack ?? err.message) : String(err);
      console.error(`[cron/${job}] falhou`, mensagem);
      await fecharRun(job, runId, { ok: false, erro: mensagem.slice(0, 4000), startedAt });
      return new Response(JSON.stringify({ ok: false, erro: err instanceof Error ? err.message : String(err) }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      });
    }
  };
}

async function fecharRun(
  job: string,
  runId: string | null,
  dados: { ok: boolean; resultado?: unknown; erro?: string; startedAt: number },
): Promise<void> {
  if (!runId) return;
  try {
    const { getDb } = await import('@/lib/server/db.server');
    const { finalizarCronRun } = await import('@/services/cron-monitor');
    await finalizarCronRun(getDb(), runId, dados);
  } catch (e) {
    console.error(`[cron/${job}] não foi possível registrar o fim da execução`, e);
  }
}

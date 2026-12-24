import { and, desc, eq, lt, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { cronRuns } from '@/db/schema';

/** Intervalo esperado de cada job, em minutos. Espelha a lista `JOBS` de
 *  `scripts/aws-crons.sh` (EventBridge Scheduler → Lambda `laranjapay-cron`), que é o único
 *  agendador do produto.
 *
 *  ⚠️ Job novo entra aqui E no script. Sem a entrada aqui o job roda e é registrado, mas
 *  aparece como "desconhecido" no painel — nunca como atrasado, que é o alerta que importa. */
export const CRON_INTERVALO_MIN: Record<string, number> = {
  'temp-pix-key-maintenance': 1,
  'efi-pix-key-maintenance': 1,
  'cobranca-reminders': 5,
  'flow-jobs': 5,
  'broadcast-whatsapp': 5,
  'broadcast-email': 5,
  'card-balance-release': 60,
  'deliver-webhooks': 60 * 24,
  'liberar-comissoes': 60 * 24,
  'funnel-jobs': 60 * 24,
  'boleto-reminders': 60 * 24,
};

/** Tolerância antes de chamar um job de atrasado: 2x o intervalo + 2 min de folga.
 *
 *  O múltiplo existe porque uma execução perdida é ruído normal (cold start, retry, deploy);
 *  duas seguidas já indicam que o agendador parou. Os 2 min cobrem jobs de 1 minuto, onde
 *  2x seria apertado demais e geraria alarme falso. */
export function limiteAtrasoMinutos(intervaloMin: number): number {
  return intervaloMin * 2 + 2;
}

export type CronStatus = 'ok' | 'atrasado' | 'nunca_rodou' | 'falhando' | 'desconhecido';

export interface CronJobStatus {
  job: string;
  /** null para job registrado que não está em CRON_INTERVALO_MIN. */
  intervaloMin: number | null;
  status: CronStatus;
  ultimaExecucao: Date | null;
  ultimaComSucesso: Date | null;
  minutosDesdeUltima: number | null;
  ultimoOk: boolean | null;
  ultimoErro: string | null;
  ultimaDuracaoMs: number | null;
  /** Falhas consecutivas mais recentes (para diferenciar "falhou uma vez" de "quebrado"). */
  falhasSeguidas: number;
}

/** Registra uma execução e devolve o id — usado por `runCron` para fechar a linha depois. */
export async function iniciarCronRun(db: DB, job: string): Promise<string> {
  const [row] = await db.insert(cronRuns).values({ job, startedAt: new Date() }).returning({ id: cronRuns.id });
  return row.id;
}

export async function finalizarCronRun(
  db: DB,
  id: string,
  dados: { ok: boolean; resultado?: unknown; erro?: string; startedAt: number },
): Promise<void> {
  await db
    .update(cronRuns)
    .set({
      finishedAt: new Date(),
      durationMs: Date.now() - dados.startedAt,
      ok: dados.ok,
      resultado: dados.resultado === undefined ? null : (dados.resultado as never),
      erro: dados.erro ?? null,
    })
    .where(eq(cronRuns.id, id));
}

/** Situação de cada job conhecido + de qualquer job registrado fora da lista.
 *
 *  Um job que nunca rodou aparece como `nunca_rodou` em vez de sumir: era exatamente o estado
 *  invisível de todos eles antes de 2026-08-04. */
export async function listarStatusCrons(db: DB, agora: Date = new Date()): Promise<CronJobStatus[]> {
  // Última execução de cada job (inclusive falhas).
  const ultimas = await db
    .selectDistinctOn([cronRuns.job], {
      job: cronRuns.job,
      startedAt: cronRuns.startedAt,
      ok: cronRuns.ok,
      erro: cronRuns.erro,
      durationMs: cronRuns.durationMs,
    })
    .from(cronRuns)
    .orderBy(cronRuns.job, desc(cronRuns.startedAt));

  // Última execução BEM-SUCEDIDA — distinta da anterior: um job que roda e falha sempre tem
  // execução recente mas não faz nada, e sem esta coluna pareceria saudável.
  const ultimasOk = await db
    .selectDistinctOn([cronRuns.job], { job: cronRuns.job, startedAt: cronRuns.startedAt })
    .from(cronRuns)
    .where(eq(cronRuns.ok, true))
    .orderBy(cronRuns.job, desc(cronRuns.startedAt));

  const okPorJob = new Map(ultimasOk.map((r) => [r.job, r.startedAt]));
  const ultimaPorJob = new Map(ultimas.map((r) => [r.job, r]));

  const falhasSeguidasPorJob = await contarFalhasSeguidas(db);

  const jobs = new Set([...Object.keys(CRON_INTERVALO_MIN), ...ultimas.map((r) => r.job)]);

  return Array.from(jobs)
    .map((job): CronJobStatus => {
      const intervaloMin = CRON_INTERVALO_MIN[job] ?? null;
      const ultima = ultimaPorJob.get(job);
      const ultimaComSucesso = okPorJob.get(job) ?? null;
      const falhasSeguidas = falhasSeguidasPorJob.get(job) ?? 0;

      if (!ultima) {
        return {
          job, intervaloMin, status: intervaloMin === null ? 'desconhecido' : 'nunca_rodou',
          ultimaExecucao: null, ultimaComSucesso: null, minutosDesdeUltima: null,
          ultimoOk: null, ultimoErro: null, ultimaDuracaoMs: null, falhasSeguidas: 0,
        };
      }

      const minutosDesdeUltima = Math.floor((agora.getTime() - ultima.startedAt.getTime()) / 60_000);

      let status: CronStatus;
      if (intervaloMin === null) status = 'desconhecido';
      else if (minutosDesdeUltima > limiteAtrasoMinutos(intervaloMin)) status = 'atrasado';
      else if (falhasSeguidas >= 3) status = 'falhando';
      else status = 'ok';

      return {
        job, intervaloMin, status,
        ultimaExecucao: ultima.startedAt,
        ultimaComSucesso,
        minutosDesdeUltima,
        ultimoOk: ultima.ok,
        ultimoErro: ultima.erro,
        ultimaDuracaoMs: ultima.durationMs,
        falhasSeguidas,
      };
    })
    .sort((a, b) => {
      // Problemas primeiro — a tela existe para mostrar o que está quebrado.
      const peso: Record<CronStatus, number> = {
        atrasado: 0, nunca_rodou: 1, falhando: 2, desconhecido: 3, ok: 4,
      };
      return peso[a.status] - peso[b.status] || a.job.localeCompare(b.job);
    });
}

/** Falhas consecutivas mais recentes por job: conta execuções com ok=false até encontrar o
 *  primeiro sucesso (mais novo → mais antigo). */
async function contarFalhasSeguidas(db: DB): Promise<Map<string, number>> {
  // Dois níveis de CTE porque o Postgres não aceita window function aninhada no argumento de
  // outra: numera as execuções (mais nova = 1), acha em que posição está o primeiro sucesso,
  // e conta as falhas antes dele.
  const rows = await db.execute<{ job: string; falhas: number }>(sql`
    WITH numeradas AS (
      SELECT job, ok, ROW_NUMBER() OVER (PARTITION BY job ORDER BY started_at DESC) AS rn
      FROM cron_runs
      WHERE finished_at IS NOT NULL
    ),
    primeiro AS (
      SELECT job, MIN(rn) FILTER (WHERE ok) AS primeiro_sucesso
      FROM numeradas
      GROUP BY job
    )
    SELECT n.job, COUNT(*)::int AS falhas
    FROM numeradas n
    JOIN primeiro p ON p.job = n.job
    WHERE NOT n.ok AND (p.primeiro_sucesso IS NULL OR n.rn < p.primeiro_sucesso)
    GROUP BY n.job
  `);
  return new Map((rows as unknown as { job: string; falhas: number }[]).map((r) => [r.job, Number(r.falhas)]));
}

/** Há algo errado agora? Usado pelo badge de alerta no shell do admin. */
export async function contarCronsComProblema(db: DB, agora: Date = new Date()): Promise<number> {
  const status = await listarStatusCrons(db, agora);
  return status.filter((s) => s.status === 'atrasado' || s.status === 'falhando' || s.status === 'nunca_rodou').length;
}

/** Retenção: 30 dias. Sem limpeza, `temp-pix-key-maintenance` sozinho (1/min) escreve ~43k
 *  linhas por mês. Roda no fim do job diário `deliver-webhooks`. */
export async function limparCronRunsAntigos(db: DB, diasRetencao = 30): Promise<{ removidos: number }> {
  const corte = new Date(Date.now() - diasRetencao * 24 * 60 * 60 * 1000);
  const removidos = await db.delete(cronRuns).where(lt(cronRuns.startedAt, corte)).returning({ id: cronRuns.id });
  return { removidos: removidos.length };
}

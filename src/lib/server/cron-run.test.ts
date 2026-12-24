import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { desc, eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { cronRuns } from '@/db/schema';

// `cronHandler` resolve o db por import dinâmico de db.server; nos testes apontamos para o
// banco de teste. Mesma abordagem usada nos testes de rota de cron já existentes.
vi.mock('@/lib/server/db.server', async () => {
  const { testDb } = await import('@/test/db');
  return { getDb: () => testDb };
});

// Autorização não é o objeto deste teste — é coberta por cron-auth. Aqui interessa o
// registro da execução.
vi.mock('@/lib/server/cron-auth', () => ({
  verifyCronRequest: vi.fn(async () => autorizado),
}));

let autorizado = true;

import { cronHandler } from './cron-run';

const req = () => new Request('https://exemplo/api/cron/x', { method: 'POST' });

async function runsDe(job: string) {
  return testDb.select().from(cronRuns).where(eq(cronRuns.job, job)).orderBy(desc(cronRuns.startedAt));
}

describe('cronHandler', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    autorizado = true;
  });

  it('registra a execução bem-sucedida com resultado e duração', async () => {
    const handler = cronHandler('job-teste', async () => ({ liberadas: 3 }));

    const res = await handler({ request: req() });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ liberadas: 3 });

    const [run] = await runsDe('job-teste');
    expect(run.ok).toBe(true);
    expect(run.finishedAt).not.toBeNull();
    expect(run.durationMs).toBeGreaterThanOrEqual(0);
    expect(run.resultado).toEqual({ liberadas: 3 });
    expect(run.erro).toBeNull();
  });

  it('job que lança vira 500 + linha de falha com a mensagem', async () => {
    const handler = cronHandler('job-teste', async () => { throw new Error('banco fora'); });

    const res = await handler({ request: req() });

    expect(res.status).toBe(500);
    const [run] = await runsDe('job-teste');
    expect(run.ok).toBe(false);
    expect(run.erro).toContain('banco fora');
  });

  it('job que devolve ok:false com HTTP 200 é registrado como FALHA', async () => {
    // O caso perverso: vários jobs capturam o próprio erro e respondem 200. Sem esta
    // detecção o painel mostraria verde num job que não faz nada há semanas.
    const handler = cronHandler('job-teste', async () => ({ ok: false, error: 'smtp caiu' }));

    const res = await handler({ request: req() });

    expect(res.status).toBe(200); // comportamento externo preservado
    const [run] = await runsDe('job-teste');
    expect(run.ok).toBe(false);
    expect(run.erro).toContain('smtp caiu');
  });

  it('não autorizado NÃO gera linha (schedules órfãos não poluem o histórico)', async () => {
    autorizado = false;
    const handler = cronHandler('job-teste', async () => ({ ok: true }));

    const res = await handler({ request: req() });

    expect(res.status).toBe(401);
    expect(await runsDe('job-teste')).toHaveLength(0);
  });

  it('cada invocação gera uma linha', async () => {
    const handler = cronHandler('job-teste', async () => ({ ok: true }));
    await handler({ request: req() });
    await handler({ request: req() });

    expect(await runsDe('job-teste')).toHaveLength(2);
  });

  it('`skipped` continua sendo sucesso — pular por configuração não é falha', async () => {
    const handler = cronHandler('job-teste', async () => ({ ok: true, skipped: 'disabled' }));
    await handler({ request: req() });

    const [run] = await runsDe('job-teste');
    expect(run.ok).toBe(true);
  });
});

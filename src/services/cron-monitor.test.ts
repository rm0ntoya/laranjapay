import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { cronRuns } from '@/db/schema';
import {
  CRON_INTERVALO_MIN,
  contarCronsComProblema,
  finalizarCronRun,
  iniciarCronRun,
  limiteAtrasoMinutos,
  limparCronRunsAntigos,
  listarStatusCrons,
} from './cron-monitor';

const MIN_MS = 60_000;

async function registrarRun(
  job: string,
  opts: { minutosAtras: number; ok: boolean; erro?: string; resultado?: unknown },
) {
  const startedAt = new Date(Date.now() - opts.minutosAtras * MIN_MS);
  await testDb.insert(cronRuns).values({
    job,
    startedAt,
    finishedAt: new Date(startedAt.getTime() + 1200),
    durationMs: 1200,
    ok: opts.ok,
    erro: opts.erro ?? null,
    resultado: (opts.resultado ?? null) as never,
  });
}

function statusDe(lista: Awaited<ReturnType<typeof listarStatusCrons>>, job: string) {
  const s = lista.find((x) => x.job === job);
  if (!s) throw new Error(`job ${job} ausente na listagem`);
  return s;
}

describe('cron-monitor', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('job que nunca rodou aparece como nunca_rodou — não some da lista', async () => {
    // Era exatamente o estado invisível de todos os crons antes de 2026-08-04.
    const lista = await listarStatusCrons(testDb);

    expect(lista.length).toBeGreaterThanOrEqual(Object.keys(CRON_INTERVALO_MIN).length);
    expect(statusDe(lista, 'card-balance-release').status).toBe('nunca_rodou');
    expect(statusDe(lista, 'card-balance-release').ultimaExecucao).toBeNull();
  });

  it('execução recente e bem-sucedida fica ok', async () => {
    await registrarRun('card-balance-release', { minutosAtras: 5, ok: true, resultado: { liberadas: 2 } });

    const s = statusDe(await listarStatusCrons(testDb), 'card-balance-release');
    expect(s.status).toBe('ok');
    expect(s.ultimoOk).toBe(true);
    expect(s.minutosDesdeUltima).toBe(5);
  });

  it('passar de 2x o intervalo marca atrasado', async () => {
    // card-balance-release roda de hora em hora → limite = 122 min
    await registrarRun('card-balance-release', { minutosAtras: 200, ok: true });

    expect(statusDe(await listarStatusCrons(testDb), 'card-balance-release').status).toBe('atrasado');
  });

  it('uma execução perdida NÃO marca atrasado (evita alarme falso)', async () => {
    // 90 min < limite de 122 min: uma janela perdida é ruído normal (cold start, deploy).
    await registrarRun('card-balance-release', { minutosAtras: 90, ok: true });

    expect(statusDe(await listarStatusCrons(testDb), 'card-balance-release').status).toBe('ok');
  });

  it('job de 1 minuto tem folga suficiente para não oscilar', async () => {
    expect(limiteAtrasoMinutos(1)).toBe(4);
    await registrarRun('temp-pix-key-maintenance', { minutosAtras: 3, ok: true });
    expect(statusDe(await listarStatusCrons(testDb), 'temp-pix-key-maintenance').status).toBe('ok');
  });

  it('rodando mas falhando sempre é "falhando", não "ok"', async () => {
    // O caso perverso: execução recente (parece saudável) mas o job não faz nada.
    await registrarRun('flow-jobs', { minutosAtras: 9, ok: false, erro: 'boom' });
    await registrarRun('flow-jobs', { minutosAtras: 6, ok: false, erro: 'boom' });
    await registrarRun('flow-jobs', { minutosAtras: 3, ok: false, erro: 'boom' });

    const s = statusDe(await listarStatusCrons(testDb), 'flow-jobs');
    expect(s.status).toBe('falhando');
    expect(s.falhasSeguidas).toBe(3);
    expect(s.ultimoErro).toBe('boom');
    expect(s.ultimaComSucesso).toBeNull();
  });

  it('falha isolada após sucessos não vira "falhando"', async () => {
    await registrarRun('flow-jobs', { minutosAtras: 9, ok: true });
    await registrarRun('flow-jobs', { minutosAtras: 3, ok: false, erro: 'transitório' });

    const s = statusDe(await listarStatusCrons(testDb), 'flow-jobs');
    expect(s.status).toBe('ok');
    expect(s.falhasSeguidas).toBe(1);
    expect(s.ultimaComSucesso).not.toBeNull();
  });

  it('falhas seguidas param de contar no último sucesso', async () => {
    await registrarRun('flow-jobs', { minutosAtras: 20, ok: false });
    await registrarRun('flow-jobs', { minutosAtras: 15, ok: true });
    await registrarRun('flow-jobs', { minutosAtras: 9, ok: false });
    await registrarRun('flow-jobs', { minutosAtras: 3, ok: false });

    expect(statusDe(await listarStatusCrons(testDb), 'flow-jobs').falhasSeguidas).toBe(2);
  });

  it('problemas aparecem antes dos jobs saudáveis', async () => {
    // Só o card-balance-release fica sem execução recente — o status olha a ÚLTIMA execução,
    // então adicionar uma antiga a um job que já rodou agora não o tornaria atrasado.
    for (const job of Object.keys(CRON_INTERVALO_MIN)) {
      if (job === 'card-balance-release') continue;
      await registrarRun(job, { minutosAtras: 0, ok: true });
    }
    await registrarRun('card-balance-release', { minutosAtras: 500, ok: true });

    const lista = await listarStatusCrons(testDb);
    expect(lista[0].job).toBe('card-balance-release');
    expect(lista[0].status).toBe('atrasado');
  });

  it('conta apenas os jobs com problema', async () => {
    for (const job of Object.keys(CRON_INTERVALO_MIN)) {
      await registrarRun(job, { minutosAtras: 0, ok: true });
    }
    expect(await contarCronsComProblema(testDb)).toBe(0);

    // Zera o histórico do job e registra só uma execução antiga.
    await testDb.delete(cronRuns).where(eq(cronRuns.job, 'boleto-reminders'));
    await registrarRun('boleto-reminders', { minutosAtras: 60 * 24 * 5, ok: true });
    expect(await contarCronsComProblema(testDb)).toBe(1);
  });

  it('job fora da lista aparece como desconhecido, nunca como atrasado', async () => {
    await registrarRun('job-que-nao-existe-mais', { minutosAtras: 99999, ok: true });

    const s = statusDe(await listarStatusCrons(testDb), 'job-que-nao-existe-mais');
    expect(s.status).toBe('desconhecido');
    expect(s.intervaloMin).toBeNull();
  });

  it('iniciar/finalizar grava duração e resultado', async () => {
    const id = await iniciarCronRun(testDb, 'card-balance-release');
    await finalizarCronRun(testDb, id, { ok: true, resultado: { liberadas: 3 }, startedAt: Date.now() - 500 });

    const s = statusDe(await listarStatusCrons(testDb), 'card-balance-release');
    expect(s.ultimoOk).toBe(true);
    expect(s.ultimaDuracaoMs).toBeGreaterThanOrEqual(500);
  });

  it('limpeza remove só o que passou da retenção', async () => {
    await registrarRun('flow-jobs', { minutosAtras: 60 * 24 * 40, ok: true }); // 40 dias
    await registrarRun('flow-jobs', { minutosAtras: 60 * 24 * 2, ok: true });  // 2 dias

    const { removidos } = await limparCronRunsAntigos(testDb, 30);

    expect(removidos).toBe(1);
    expect(statusDe(await listarStatusCrons(testDb), 'flow-jobs').ultimaExecucao).not.toBeNull();
  });

  it('todo job agendado tem intervalo declarado (espelha scripts/aws-crons.sh)', () => {
    // Se um job novo entrar no script e esquecerem daqui, ele nunca alerta como atrasado.
    expect(Object.keys(CRON_INTERVALO_MIN).sort()).toEqual([
      'boleto-reminders',
      'broadcast-email',
      'broadcast-whatsapp',
      'card-balance-release',
      'cobranca-reminders',
      'deliver-webhooks',
      'efi-pix-key-maintenance',
      'flow-jobs',
      'funnel-jobs',
      'liberar-comissoes',
      'temp-pix-key-maintenance',
    ]);
  });
});

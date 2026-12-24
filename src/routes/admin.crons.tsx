import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, HelpCircle, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { listarStatusCronsFn, historicoCronFn } from '@/lib/api/admin-crons.functions';

export const Route = createFileRoute('/admin/crons')({
  head: () => ({ meta: [{ title: 'Admin — Crons' }] }),
  component: CronsAdmin,
});

type StatusRow = Awaited<ReturnType<typeof listarStatusCronsFn>>[number];

const STATUS_META: Record<string, { label: string; cor: string; Icone: typeof CheckCircle2 }> = {
  ok: { label: 'OK', cor: 'text-success', Icone: CheckCircle2 },
  atrasado: { label: 'Atrasado', cor: 'text-destructive', Icone: AlertTriangle },
  falhando: { label: 'Falhando', cor: 'text-destructive', Icone: XCircle },
  nunca_rodou: { label: 'Nunca rodou', cor: 'text-warning', Icone: Clock },
  desconhecido: { label: 'Desconhecido', cor: 'text-muted-foreground', Icone: HelpCircle },
};

function fmtMinutos(min: number | null): string {
  if (min === null) return '—';
  if (min < 60) return `${min} min`;
  if (min < 60 * 24) return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
  return `${Math.floor(min / (60 * 24))}d`;
}

function fmtData(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString('pt-BR') : 'nunca';
}

function CronsAdmin() {
  const [aberto, setAberto] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-crons'],
    queryFn: () => listarStatusCronsFn(),
    // A tela é um painel de saúde: sem refetch ela envelhece e mente.
    refetchInterval: 30_000,
  });

  const rows = data ?? [];
  const comProblema = rows.filter((r) => r.status !== 'ok' && r.status !== 'desconhecido');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Crons"
        subtitle="Execução dos jobs agendados (EventBridge → Lambda laranjapay-cron). Um job parado não gera sintoma imediato — esta tela é o sinal."
      />

      {comProblema.length > 0 && (
        <div className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <div className="text-sm">
            <p className="font-semibold text-destructive">
              {comProblema.length} job{comProblema.length === 1 ? '' : 's'} precisando de atenção
            </p>
            <p className="mt-0.5 text-muted-foreground">
              {comProblema.map((r) => r.job).join(', ')}
            </p>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <CronRow
              key={r.job}
              row={r}
              aberto={aberto === r.job}
              onToggle={() => setAberto(aberto === r.job ? null : r.job)}
            />
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Um job é marcado como atrasado depois de 2× o intervalo esperado (mais 2 min de folga) —
        uma execução perdida é normal, duas seguidas indicam agendador parado. Histórico mantido
        por 30 dias.
      </p>
    </div>
  );
}

function CronRow({ row, aberto, onToggle }: { row: StatusRow; aberto: boolean; onToggle: () => void }) {
  const meta = STATUS_META[row.status] ?? STATUS_META.desconhecido;
  const { Icone } = meta;

  const { data: historico } = useQuery({
    queryKey: ['admin-cron-historico', row.job],
    queryFn: () => historicoCronFn({ data: { job: row.job, limit: 20 } }),
    enabled: aberto,
  });

  return (
    <div className="rounded-2xl border border-border bg-card">
      <button onClick={onToggle} className="flex w-full items-center gap-3 p-4 text-left hover:bg-muted/40">
        <Icone className={`h-4 w-4 shrink-0 ${meta.cor}`} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-mono text-sm text-foreground">{row.job}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            última: {fmtData(row.ultimaExecucao)}
            {row.minutosDesdeUltima !== null && ` (${fmtMinutos(row.minutosDesdeUltima)} atrás)`}
            {row.intervaloMin !== null && ` · esperado a cada ${fmtMinutos(row.intervaloMin)}`}
          </p>
          {row.falhasSeguidas > 0 && (
            <p className="mt-0.5 text-xs text-destructive">
              {row.falhasSeguidas} falha{row.falhasSeguidas === 1 ? '' : 's'} seguida{row.falhasSeguidas === 1 ? '' : 's'}
              {row.ultimaComSucesso && ` · último sucesso ${fmtData(row.ultimaComSucesso)}`}
            </p>
          )}
        </div>
        <span className={`shrink-0 text-xs font-semibold ${meta.cor}`}>{meta.label}</span>
      </button>

      {aberto && (
        <div className="border-t border-border p-4">
          {row.ultimoErro && (
            <pre className="mb-3 max-h-40 overflow-auto rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-[11px] leading-relaxed text-destructive">
              {row.ultimoErro}
            </pre>
          )}
          {!historico ? (
            <p className="text-xs text-muted-foreground">Carregando histórico…</p>
          ) : historico.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhuma execução registrada.</p>
          ) : (
            <div className="space-y-1.5">
              {historico.map((h) => (
                <div key={h.id} className="flex items-start gap-2 text-xs">
                  <span className={h.ok ? 'text-success' : 'text-destructive'}>{h.ok ? '✓' : '✗'}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{fmtData(h.startedAt)}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{h.durationMs ?? '—'}ms</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground">
                    {h.erro ?? h.resultado ?? ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  getTreasuryConfigFn,
  getTreasuryWalletsFn,
  quoteTreasuryFn,
  criarTreasuryWithdrawFn,
  refreshTreasuryWithdrawFn,
  listTreasuryWithdrawalsFn,
} from '@/lib/api/treasury.functions';

export const Route = createFileRoute('/admin/tesouraria')({
  head: () => ({ meta: [{ title: 'Admin — Tesouraria USDT' }] }),
  component: Tesouraria,
});

function Campo({ label, value, onChange, ...rest }: { label: string; value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'>) {
  return (
    <label className="block text-sm">{label}
      <input value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" {...rest} />
    </label>
  );
}

function brlToCents(v: string): number {
  const n = parseFloat(v.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function fmtBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente', paid: 'Pago', failed: 'Falhou', canceled: 'Cancelado',
};

function Tesouraria() {
  const qc = useQueryClient();
  const { data: config } = useQuery({ queryKey: ['treasury-config'], queryFn: () => getTreasuryConfigFn() });
  const { data: wallets } = useQuery({ queryKey: ['treasury-wallets'], queryFn: () => getTreasuryWalletsFn() });
  const { data: rows } = useQuery({ queryKey: ['treasury-list'], queryFn: () => listTreasuryWithdrawalsFn() });

  const [amount, setAmount] = useState('');
  const [walletId, setWalletId] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  const [useManual, setUseManual] = useState(false);
  const [confirmStep, setConfirmStep] = useState(false);

  const amountCents = brlToCents(amount);

  const quote = useQuery({
    queryKey: ['treasury-quote', amountCents],
    queryFn: () => quoteTreasuryFn({ data: { amountBRLCents: amountCents } }),
    enabled: amountCents > 0,
  });

  const criar = useMutation({
    mutationFn: () => criarTreasuryWithdrawFn({ data: {
      amountBRLCents: amountCents,
      walletId: useManual ? undefined : (walletId || undefined),
      walletAddress: useManual ? (manualAddress || undefined) : undefined,
    } }),
    onSuccess: () => {
      toast.success('Saque de tesouraria criado');
      setAmount(''); setWalletId(''); setManualAddress(''); setConfirmStep(false);
      qc.invalidateQueries({ queryKey: ['treasury-list'] });
    },
    onError: (e) => { toast.error((e as { message?: string })?.message ?? 'Falha'); setConfirmStep(false); },
  });

  const refresh = useMutation({
    mutationFn: (id: string) => refreshTreasuryWithdrawFn({ data: { id } }),
    onSuccess: () => { toast.success('Status atualizado'); qc.invalidateQueries({ queryKey: ['treasury-list'] }); },
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Falha'),
  });

  const disabled = config === null || config?.enabled === false;
  const walletOk = useManual ? manualAddress.trim().length > 0 : walletId.trim().length > 0;
  const amountOk = amountCents > 0
    && (!config || amountCents >= config.minAmountBRLCents)
    && (!config || amountCents <= config.maxAmountBRLCents);
  const canSubmit = !disabled && amountOk && walletOk && !criar.isPending;

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-xl font-bold text-foreground">Tesouraria USDT</h1>
      <p className="text-sm text-muted-foreground">Converte saldo BRL da plataforma em USDT (BSC) via GGPix.</p>

      {disabled && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-400">
          {config === null
            ? 'Não foi possível carregar a configuração da tesouraria cripto.'
            : 'A tesouraria cripto está desabilitada no provedor.'}
        </div>
      )}

      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <Campo label="Valor (R$)" value={amount} onChange={(v) => { setAmount(v); setConfirmStep(false); }} inputMode="decimal" placeholder="0,00" />

        {config && (
          <p className="text-xs text-muted-foreground">
            Mínimo {fmtBRL(config.minAmountBRLCents)} — Máximo {fmtBRL(config.maxAmountBRLCents)}
          </p>
        )}

        <div className="flex items-center gap-2 text-sm">
          <button type="button" onClick={() => { setUseManual(false); setConfirmStep(false); }} className={`rounded-lg px-3 py-1.5 ${!useManual ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground'}`}>Carteira cadastrada</button>
          <button type="button" onClick={() => { setUseManual(true); setConfirmStep(false); }} className={`rounded-lg px-3 py-1.5 ${useManual ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground'}`}>Endereço manual</button>
        </div>

        {!useManual ? (
          <label className="block text-sm">Carteira
            <select value={walletId} onChange={(e) => { setWalletId(e.target.value); setConfirmStep(false); }} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
              <option value="">Selecione…</option>
              {(wallets ?? []).map((w) => (
                <option key={w.id} value={w.id}>{w.label ? `${w.label} — ` : ''}{w.address}</option>
              ))}
            </select>
          </label>
        ) : (
          <Campo label="Endereço da carteira (BSC)" value={manualAddress} onChange={(v) => { setManualAddress(v); setConfirmStep(false); }} placeholder="0x…" />
        )}

        <div className="rounded-xl border border-border bg-background p-3 text-sm">
          {amountCents <= 0 ? (
            <span className="text-muted-foreground">Informe um valor para ver a cotação.</span>
          ) : quote.isLoading ? (
            <span className="text-muted-foreground">Calculando cotação…</span>
          ) : quote.data ? (
            <div className="flex items-center justify-between">
              <span>Estimado: <strong className="text-foreground">{quote.data.estimatedUSDT.toLocaleString('pt-BR', { maximumFractionDigits: 6 })} USDT</strong></span>
              <span className={quote.data.hasLiquidity ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                {quote.data.hasLiquidity ? 'Com liquidez' : 'Sem liquidez'}
              </span>
            </div>
          ) : (
            <span className="text-muted-foreground">Cotação indisponível.</span>
          )}
        </div>

        {!confirmStep ? (
          <button
            type="button"
            onClick={() => setConfirmStep(true)}
            disabled={!canSubmit}
            className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            Continuar
          </button>
        ) : (
          <div className="space-y-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4">
            <p className="text-sm font-semibold text-red-700 dark:text-red-400">Confirmação — operação on-chain irreversível</p>
            <p className="text-sm text-foreground">
              Enviar {fmtBRL(amountCents)} (~{quote.data?.estimatedUSDT.toLocaleString('pt-BR', { maximumFractionDigits: 6 }) ?? '—'} USDT) para{' '}
              <strong>{useManual ? manualAddress : (wallets ?? []).find((w) => w.id === walletId)?.address ?? walletId}</strong>?
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => criar.mutate()} disabled={criar.isPending} className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                {criar.isPending ? 'Enviando…' : 'Confirmar e enviar'}
              </button>
              <button type="button" onClick={() => setConfirmStep(false)} className="rounded-xl border border-border px-5 py-2.5 text-sm font-medium text-foreground">Cancelar</button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <p className="text-sm font-semibold text-foreground">Saques recentes</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">Data</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Valor BRL</th>
                <th className="py-2 pr-3">USDT est.</th>
                <th className="py-2 pr-3">USDT real</th>
                <th className="py-2 pr-3">Tx</th>
                <th className="py-2 pr-3"></th>
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).length === 0 ? (
                <tr><td colSpan={7} className="py-4 text-center text-muted-foreground">Nenhum saque ainda.</td></tr>
              ) : (rows ?? []).map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="py-2 pr-3 text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString('pt-BR')}</td>
                  <td className="py-2 pr-3">{STATUS_LABEL[r.status] ?? r.status}{r.failureReason ? <span className="block text-xs text-red-500">{r.failureReason}</span> : null}</td>
                  <td className="py-2 pr-3">{fmtBRL(r.amountBrlCents)}</td>
                  <td className="py-2 pr-3">{r.estimatedUsdt ?? '—'}</td>
                  <td className="py-2 pr-3">{r.actualUsdt ?? '—'}</td>
                  <td className="py-2 pr-3">
                    {r.txHash ? (
                      <a href={`https://bscscan.com/tx/${r.txHash}`} target="_blank" rel="noreferrer" className="text-primary underline">ver</a>
                    ) : '—'}
                  </td>
                  <td className="py-2 pr-3">
                    {r.status === 'pending' && r.providerRef ? (
                      <button type="button" onClick={() => refresh.mutate(r.id)} disabled={refresh.isPending} className="rounded-lg border border-border px-2 py-1 text-xs font-medium text-foreground disabled:opacity-60">Atualizar</button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

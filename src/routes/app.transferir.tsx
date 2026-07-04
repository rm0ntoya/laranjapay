import { createFileRoute, Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Users, Check, CheckCircle2, Loader2, Search, ShieldCheck, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  resolveUsernameFn,
  criarTransferenciaInternaFn,
  saldoTransferenciaFn,
  recentesTransferenciaFn,
} from '@/lib/api/transferencia.functions';
import { status2faFn } from '@/lib/api/two-factor.functions';
import { SecurityKeypad } from '@/components/security/SecurityKeypad';
import { SkeletonBlock } from '@/components/ui-pro/SkeletonBlock';
import { EmptyState } from '@/components/ui-pro/EmptyState';

export const Route = createFileRoute('/app/transferir')({
  head: () => ({ meta: [{ title: 'Transferir — LaranjaPay' }] }),
  component: Transferir,
});

function formatBRL(v: number) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

interface Recipient {
  id: string;
  username: string;
  nome: string | null;
  iniciais: string;
}

const STEPS = ['Destinatário', 'Valor', 'Revisão'] as const;

/** Stepper visual (mesmo padrão de app.enviar.tsx). Durante a etapa extra de 2FA
 *  (step 4, fora do fluxo padrão de 3 passos) mostra tudo como concluído — o header
 *  já indica "Autenticação em duas etapas" separadamente. */
function Stepper({ step }: { step: number }) {
  const displayStep = step > STEPS.length ? STEPS.length + 1 : step;
  return (
    <div className="mb-5 flex items-center">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const isActive = displayStep === n;
        const isDone = displayStep > n;
        return (
          <div key={label} className={cn('flex items-center', n < STEPS.length && 'flex-1')}>
            <div className="flex flex-col items-center gap-1.5">
              <span
                className={cn(
                  'grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors',
                  isActive || isDone
                    ? 'bg-gradient-brand text-primary-foreground'
                    : 'border border-border bg-card text-muted-foreground',
                )}
              >
                {isDone ? <Check className="h-4 w-4" /> : n}
              </span>
              <span
                className={cn(
                  'whitespace-nowrap text-[11px] font-medium',
                  isActive ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {label}
              </span>
            </div>
            {n < STEPS.length && (
              <div className={cn('mx-2 h-0.5 flex-1 rounded-full', isDone ? 'bg-gradient-brand' : 'bg-muted')} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Saldo real da carteira que a transferência interna debita (onlyup — ver
 *  services/transferencia-interna.ts), visível o tempo todo, no mesmo padrão do
 *  card de saldo de app.enviar.tsx. Puramente informativo: leitura via
 *  saldoTransferenciaFn, nunca usada pra bloquear o envio (isso continua 100%
 *  server-side em criarTransferenciaInternaFn). */
function SaldoCard() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['saldo-transferencia'],
    queryFn: () => saldoTransferenciaFn(),
    staleTime: 30_000,
    retry: 1,
  });

  return (
    <div className="mb-5 flex items-center justify-between rounded-2xl border border-border bg-lp-orange/5 px-4 py-3">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange">
          <Zap className="h-4 w-4" />
        </span>
        <div>
          <p className="text-xs text-muted-foreground">Transferindo de</p>
          <p className="text-sm font-semibold text-foreground">PIX Principal</p>
        </div>
      </div>
      <div className="text-right">
        <p className="text-xs text-muted-foreground">Saldo disponível</p>
        {isLoading ? (
          <SkeletonBlock variant="line" width={76} height="1rem" className="ml-auto mt-1" />
        ) : isError ? (
          <button onClick={() => refetch()} className="text-xs font-medium text-lp-orange hover:underline">
            Tentar novamente
          </button>
        ) : (
          <p className="text-sm font-bold tabular-nums text-foreground">{formatBRL(data!.onlyupReais)}</p>
        )}
      </div>
    </div>
  );
}

function RecipientAvatar({ iniciais, size = 'md' }: { iniciais: string; size?: 'sm' | 'md' }) {
  return (
    <div
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-lp-orange/10 font-bold text-lp-orange',
        size === 'md' ? 'h-10 w-10 text-sm' : 'h-12 w-12 text-sm',
      )}
    >
      {iniciais}
    </div>
  );
}

function RecentesSkeleton() {
  return (
    <div className="flex gap-3 overflow-x-auto pb-1" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex shrink-0 flex-col items-center gap-1.5">
          <SkeletonBlock variant="circle" width={48} height={48} />
          <SkeletonBlock variant="line" width={40} height={9} />
        </div>
      ))}
    </div>
  );
}

function Transferir() {
  const [step, setStep] = useState(1);
  const [usernameInput, setUsernameInput] = useState('');
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [searching, setSearching] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [valor, setValor] = useState('');
  const [pin, setPin] = useState('');
  const [totp, setTotp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const recentesQuery = useQuery({
    queryKey: ['recentes-transferencia'],
    queryFn: () => recentesTransferenciaFn(),
    staleTime: 15_000,
    retry: 1,
  });

  const numericValor = Number(valor.replace(/\D/g, '')) / 100;

  const handleValor = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace('R$', '').trim() : '');
  };

  // Mesma lógica de sempre (resolveUsernameFn); só aceita um username opcional pra
  // permitir reusar a função a partir de um clique em "Recentes" — a validação/chamada
  // ao servidor é idêntica à busca manual, nunca é pulada.
  const buscarUsuario = async (usernameOverride?: string) => {
    const raw = usernameOverride ?? usernameInput;
    if (!raw.trim()) return;
    setSearching(true);
    setNotFound(false);
    setRecipient(null);
    try {
      const result = await resolveUsernameFn({ data: { username: raw.trim() } });
      if (result) {
        setRecipient(result);
        setStep(2);
      } else {
        setNotFound(true);
      }
    } catch {
      setNotFound(true);
    } finally {
      setSearching(false);
    }
  };

  const selecionarRecente = (r: Recipient) => {
    setUsernameInput(r.username);
    void buscarUsuario(r.username);
  };

  // Keypad completou os 6 dígitos: se 2FA ativo, vai pra etapa do código; senão envia.
  const onPinComplete = async (code: string) => {
    setPin(code);
    setError('');
    let enabled = false;
    try {
      enabled = (await status2faFn()).enabled;
    } catch {
      enabled = false;
    }
    if (enabled) {
      setTotp('');
      setStep(4);
    } else {
      void submit(code, undefined);
    }
  };

  const submit = async (pinCode: string, totpCode: string | undefined) => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    setLoading(true);
    setError('');
    try {
      await criarTransferenciaInternaFn({
        data: {
          toUserId: recipient!.id,
          toUsername: recipient!.username,
          valorReais: numericValor,
          securityKey: pinCode,
          ...(totpCode ? { totpToken: totpCode } : {}),
          idempotencyKey: idempotencyKeyRef.current!,
        },
      });
      setDone(true);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const message = (err as { message?: string })?.message;
      if (code === 'TOTP_REQUIRED' || code === 'TOTP_INVALID') {
        setError('Código 2FA inválido.');
        setTotp('');
        setStep(4);
      } else if (code === 'SECURITY_KEY_INVALID') {
        setError('Chave de segurança incorreta.');
        setStep(3);
      } else if (code === 'SECURITY_KEY_LOCKED') {
        setError('Chave de segurança bloqueada por muitas tentativas. Tente em 15 minutos.');
        setStep(3);
      } else if (code === 'INSUFFICIENT_FUNDS') {
        setError('Saldo insuficiente para esta transferência.');
        setStep(3);
        idempotencyKeyRef.current = null;
      } else if (code === 'DAILY_LIMIT_EXCEEDED') {
        setError('Limite diário atingido.');
        setStep(3);
        idempotencyKeyRef.current = null;
      } else if (code === 'RECIPIENT_NOT_FOUND') {
        setError('Destinatário não encontrado.');
        setStep(1);
        idempotencyKeyRef.current = null;
      } else {
        setError(message ?? 'Não foi possível concluir a transferência. Tente novamente.');
        setStep(3);
        idempotencyKeyRef.current = null;
      }
    } finally {
      setLoading(false);
    }
  };

  if (done && recipient) {
    return (
      <div className="mx-auto max-w-md">
        <div className="rounded-3xl border border-border bg-card p-6 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-green-500" />
          <h2 className="mt-3 text-xl font-bold text-foreground">Transferência realizada!</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatBRL(numericValor)} enviados para{' '}
            <span className="font-semibold text-foreground">{recipient.nome ?? `@${recipient.username}`}</span>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Sem taxa — transferência interna LaranjaPay</p>
          <div className="mt-6 flex flex-col gap-2">
            <Link
              to="/app/extrato"
              className="flex h-11 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
            >
              Ver no extrato
            </Link>
            <Link
              to="/app"
              className="flex h-11 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted"
            >
              Voltar ao início
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-3xl border border-border bg-card p-6">
        <div className="mb-5 flex items-center gap-3">
          {step > 1 ? (
            <button
              onClick={() => { setStep(step - 1); setError(''); }}
              aria-label="Voltar"
              className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-brand text-primary-foreground">
              <Users className="h-5 w-5" />
            </span>
          )}
          <div>
            <h2 className="text-lg font-semibold text-foreground">Transferir LaranjaPay</h2>
            <p className="text-xs text-muted-foreground">
              {step === 4 ? 'Autenticação em duas etapas' : 'Sem taxa entre usuários'}
            </p>
          </div>
        </div>

        <Stepper step={step} />

        <SaldoCard />

        {step === 1 && (
          <div className="space-y-5">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Username do destinatário</label>
              <div className="flex gap-2">
                <input
                  value={usernameInput}
                  onChange={(e) => { setUsernameInput(e.target.value); setNotFound(false); }}
                  onKeyDown={(e) => e.key === 'Enter' && buscarUsuario()}
                  placeholder="@joao ou joao"
                  className="h-11 flex-1 rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                />
                <button
                  onClick={() => buscarUsuario()}
                  disabled={searching || !usernameInput.trim()}
                  className="h-11 px-4 rounded-xl bg-gradient-brand text-primary-foreground disabled:opacity-50"
                >
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                </button>
              </div>
              {notFound && (
                <p role="alert" className="mt-2 flex items-center gap-1.5 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  Usuário não encontrado ou inativo.
                </p>
              )}
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Recentes</p>
              {recentesQuery.isLoading ? (
                <RecentesSkeleton />
              ) : recentesQuery.isError ? (
                <button
                  onClick={() => recentesQuery.refetch()}
                  className="text-xs font-medium text-lp-orange hover:underline"
                >
                  Não foi possível carregar os recentes. Tentar novamente.
                </button>
              ) : recentesQuery.data && recentesQuery.data.length > 0 ? (
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {recentesQuery.data.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => selecionarRecente(r)}
                      disabled={searching}
                      className="flex shrink-0 flex-col items-center gap-1.5 disabled:opacity-50"
                    >
                      <RecipientAvatar iniciais={r.iniciais} />
                      <span className="max-w-16 truncate text-[11px] text-foreground">
                        {(r.nome ?? r.username).split(' ')[0]}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState
                  variant="search"
                  title="Nenhuma transferência recente"
                  description="Transferências pra outros usuários aparecem aqui pra reenvio rápido."
                  className="py-6"
                />
              )}
            </div>
          </div>
        )}

        {step === 2 && recipient && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
              <RecipientAvatar iniciais={recipient.iniciais} />
              <div>
                <p className="text-sm font-semibold text-foreground">{recipient.nome ?? `@${recipient.username}`}</p>
                <p className="text-xs text-muted-foreground">@{recipient.username} · LaranjaPay</p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Valor</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">R$</span>
                <input
                  inputMode="numeric"
                  value={valor}
                  onChange={(e) => handleValor(e.target.value)}
                  placeholder="0,00"
                  className="h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Sem taxa — transferência interna</p>
            </div>

            <button
              onClick={() => numericValor >= 0.01 && setStep(3)}
              disabled={numericValor < 0.01}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Continuar
            </button>
          </div>
        )}

        {step === 3 && recipient && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-muted/40 p-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Para</span>
                <span className="font-semibold text-foreground">
                  {recipient.nome ?? `@${recipient.username}`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Valor</span>
                <span className="text-xl font-bold tabular-nums text-foreground">{formatBRL(numericValor)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Taxa</span>
                <span className="font-medium text-green-600">Grátis</span>
              </div>
              <button onClick={() => setStep(2)} className="text-xs font-medium text-lp-orange hover:underline">
                Revisar
              </button>
            </div>

            <div>
              <label className="mb-2 block text-center text-sm font-medium text-foreground">Chave de segurança</label>
              {loading ? (
                <div className="grid place-items-center gap-3 py-8">
                  <Loader2 className="h-10 w-10 animate-spin text-lp-orange-light" />
                  <p className="text-sm font-medium text-foreground">Processando transferência…</p>
                </div>
              ) : (
                <SecurityKeypad onComplete={onPinComplete} error={error || null} />
              )}
            </div>
          </div>
        )}

        {step === 4 && recipient && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">Autenticação em duas etapas</p>
                <p className="text-xs text-muted-foreground">Código do seu aplicativo autenticador</p>
              </div>
            </div>
            <input
              autoFocus
              inputMode="numeric"
              value={totp}
              maxLength={6}
              onChange={(e) => { setTotp(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
              placeholder="000000"
              className="h-14 w-full rounded-xl border border-border bg-background text-center text-2xl tracking-[0.4em] tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
            />
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <button
              onClick={() => {
                if (totp.length < 6) { setError('Informe o código de 6 dígitos.'); return; }
                void submit(pin, totp);
              }}
              disabled={loading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-70"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar transferência'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

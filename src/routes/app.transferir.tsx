import { createFileRoute, Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { ArrowLeft, Users, CheckCircle2, Loader2, Search, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { resolveUsernameFn, criarTransferenciaInternaFn } from '@/lib/api/transferencia.functions';
import { status2faFn } from '@/lib/api/two-factor.functions';
import { SecurityKeypad } from '@/components/security/SecurityKeypad';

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

  const numericValor = Number(valor.replace(/\D/g, '')) / 100;

  const handleValor = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace('R$', '').trim() : '');
  };

  const buscarUsuario = async () => {
    if (!usernameInput.trim()) return;
    setSearching(true);
    setNotFound(false);
    setRecipient(null);
    try {
      const result = await resolveUsernameFn({ data: { username: usernameInput.trim() } });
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
              {step === 1 ? 'Sem taxa entre usuários' : step === 3 ? 'Chave de segurança' : step === 4 ? 'Autenticação em duas etapas' : `Passo ${step} de 3`}
            </p>
          </div>
        </div>

        <div className="mb-6 flex gap-1.5">
          {[1, 2, 3].map((s) => (
            <div key={s} className={cn('h-1.5 flex-1 rounded-full', s <= step ? 'bg-gradient-brand' : 'bg-muted')} />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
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
                  onClick={buscarUsuario}
                  disabled={searching || !usernameInput.trim()}
                  className="h-11 px-4 rounded-xl bg-gradient-brand text-primary-foreground disabled:opacity-50"
                >
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                </button>
              </div>
              {notFound && (
                <p role="alert" className="mt-1.5 text-sm text-destructive">
                  Usuário não encontrado ou inativo.
                </p>
              )}
            </div>
          </div>
        )}

        {step === 2 && recipient && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lp-orange/10 text-sm font-bold text-lp-orange">
                {recipient.iniciais}
              </div>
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

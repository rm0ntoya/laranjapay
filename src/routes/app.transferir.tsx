import { createFileRoute, Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowLeftRight, Users, Check, Loader2, Search, ShieldCheck } from 'lucide-react';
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
import { GlassCard } from '@/components/ui-pro/glass/GlassCard';
import { SectionLabel } from '@/components/ui-pro/glass/SectionLabel';
import { Banner } from '@/components/ui-pro/glass/Banner';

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

const PRESETS = [20, 50, 100, 200];

/** Saldo real da carteira que a transferência interna debita (onlyup — ver
 *  services/transferencia-interna.ts), exibido no card lateral "Transferindo de".
 *  Puramente informativo: leitura via saldoTransferenciaFn, nunca usado pra
 *  bloquear o envio (isso continua 100% server-side em criarTransferenciaInternaFn). */
function SaldoSidebarCard() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['saldo-transferencia'],
    queryFn: () => saldoTransferenciaFn(),
    staleTime: 30_000,
    retry: 1,
  });

  return (
    <GlassCard className="p-5">
      <SectionLabel className="mb-3">Transferindo de</SectionLabel>
      <div className="flex items-center gap-3 rounded-2xl border border-[#ff6a00]/30 bg-[#ff6a00]/[0.06] px-4 py-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
          <ArrowLeftRight className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-white/70">PIX Principal</p>
          {isLoading ? (
            <SkeletonBlock variant="line" width={96} height="1.25rem" className="mt-1" />
          ) : isError ? (
            <button onClick={() => refetch()} className="text-xs font-medium text-[#ff8a3d] hover:underline">
              Tentar novamente
            </button>
          ) : (
            <p className="truncate text-lg font-semibold tabular-nums text-white">{formatBRL(data!.onlyupReais)}</p>
          )}
        </div>
      </div>
    </GlassCard>
  );
}

function RecipientAvatar({ iniciais, className }: { iniciais: string; className?: string }) {
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-[#ff6a00]/10 text-sm font-semibold text-[#ff8a3d]',
        className ?? 'h-11 w-11',
      )}
    >
      {iniciais}
    </span>
  );
}

function RecentesSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
          <SkeletonBlock variant="circle" width={44} height={44} />
          <SkeletonBlock variant="line" width={48} height={10} />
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

  const setPreset = (v: number) => {
    setValor(formatBRL(v).replace('R$', '').trim());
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

  const trocarDestinatario = () => {
    setRecipient(null);
    setStep(1);
    setValor('');
    setError('');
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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <SectionLabel>Transferência interna</SectionLabel>
        <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-white text-balance">
          Transferir para outro LaranjaPay
        </h2>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <GlassCard className="p-6 sm:p-7">
          {done && recipient ? (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="py-6 text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-400">
                <Check className="h-7 w-7" />
              </span>
              <h3 className="mt-3 text-lg font-semibold text-white">Transferência realizada!</h3>
              <p className="mt-1 text-sm text-white/55">
                {formatBRL(numericValor)} enviados para{' '}
                <span className="font-medium text-white/85">{recipient.nome ?? `@${recipient.username}`}</span>
              </p>
              <p className="mt-0.5 text-xs text-white/40">Sem taxa — transferência interna LaranjaPay</p>
              <div className="mt-6 flex flex-col gap-2">
                <Link
                  to="/app/extrato"
                  className="flex h-11 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
                >
                  Ver no extrato
                </Link>
                <Link
                  to="/app"
                  className="flex h-11 items-center justify-center rounded-xl border border-white/[0.08] text-sm font-semibold text-white hover:bg-white/[0.04]"
                >
                  Voltar ao início
                </Link>
              </div>
            </motion.div>
          ) : step === 1 ? (
            <>
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
                  <Users className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-white">Quem vai receber?</h3>
                  <p className="text-[13px] text-white/45">Busque pelo @usuário LaranjaPay</p>
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
                <input
                  value={usernameInput}
                  onChange={(e) => { setUsernameInput(e.target.value); setNotFound(false); }}
                  onKeyDown={(e) => e.key === 'Enter' && buscarUsuario()}
                  placeholder="@usuário ou nome"
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-11 pr-24 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                />
                <button
                  onClick={() => buscarUsuario()}
                  disabled={searching || !usernameInput.trim()}
                  className="absolute right-1.5 top-1/2 flex h-8 -translate-y-1/2 items-center gap-1.5 rounded-lg bg-gradient-brand px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                >
                  {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Buscar'}
                </button>
              </div>
              {notFound && (
                <p role="alert" className="mt-2 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-400">
                  Usuário não encontrado ou inativo.
                </p>
              )}

              <p className="mb-2 mt-5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
                Contatos recentes
              </p>
              {recentesQuery.isLoading ? (
                <RecentesSkeleton />
              ) : recentesQuery.isError ? (
                <button
                  onClick={() => recentesQuery.refetch()}
                  className="text-xs font-medium text-[#ff8a3d] hover:underline"
                >
                  Não foi possível carregar os recentes. Tentar novamente.
                </button>
              ) : recentesQuery.data && recentesQuery.data.length > 0 ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {recentesQuery.data.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => selecionarRecente(r)}
                      disabled={searching}
                      className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 transition-colors hover:border-white/20 hover:bg-white/[0.04] disabled:opacity-50"
                    >
                      <RecipientAvatar iniciais={r.iniciais} />
                      <span className="max-w-full truncate text-[13px] font-medium text-white/85">
                        {(r.nome ?? r.username).split(' ')[0]}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-white/[0.06] bg-white/[0.02] py-8 text-center text-sm text-white/40">
                  Transferências pra outros usuários aparecem aqui pra reenvio rápido.
                </p>
              )}
            </>
          ) : recipient ? (
            <>
              <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="flex items-center gap-3">
                  <RecipientAvatar iniciais={recipient.iniciais} className="h-10 w-10" />
                  <div>
                    <p className="text-sm font-semibold text-white">{recipient.nome ?? `@${recipient.username}`}</p>
                    <p className="text-[12px] text-white/45">@{recipient.username} · LaranjaPay</p>
                  </div>
                </div>
                <button onClick={trocarDestinatario} className="text-xs font-medium text-white/45 hover:text-white/80">
                  Trocar
                </button>
              </div>

              {step === 2 && (
                <>
                  <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Valor</label>
                  <div className="relative">
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-semibold text-white/30">R$</span>
                    <input
                      inputMode="numeric"
                      value={valor}
                      onChange={(e) => handleValor(e.target.value)}
                      placeholder="0,00"
                      className="h-[4.5rem] w-full rounded-2xl border border-white/[0.08] bg-white/[0.03] py-4 pl-16 pr-5 text-4xl font-semibold tabular-nums tracking-tight text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {PRESETS.map((v) => (
                      <button
                        key={v}
                        onClick={() => setPreset(v)}
                        className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 font-mono text-[12px] tabular-nums text-white/60 transition-colors hover:border-white/20 hover:text-white"
                      >
                        {formatBRL(v)}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs font-medium text-emerald-400">Sem taxa — transferência interna</p>

                  <button
                    onClick={() => numericValor >= 0.01 && setStep(3)}
                    disabled={numericValor < 0.01}
                    className="mt-5 flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-40"
                  >
                    Continuar
                  </button>
                </>
              )}

              {step === 3 && (
                <>
                  <div className="mb-5 space-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-white/45">Para</span>
                      <span className="font-medium text-white/85">{recipient.nome ?? `@${recipient.username}`}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/45">Valor</span>
                      <span className="font-semibold tabular-nums text-white">{formatBRL(numericValor)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/45">Taxa</span>
                      <span className="font-medium text-emerald-400">Grátis</span>
                    </div>
                    <button onClick={() => setStep(2)} className="pt-1 text-xs font-medium text-[#ff8a3d] hover:underline">
                      Revisar valor
                    </button>
                  </div>

                  {loading ? (
                    <div className="grid place-items-center gap-3 py-10">
                      <Loader2 className="h-10 w-10 animate-spin text-[#ff8a3d]" />
                      <p className="text-sm font-medium text-white">Processando transferência…</p>
                    </div>
                  ) : (
                    <>
                      <p className="mb-4 flex items-center justify-center gap-1.5 text-center text-xs text-white/45">
                        <ShieldCheck className="h-3.5 w-3.5" /> Digite sua chave de segurança pra confirmar
                      </p>
                      <SecurityKeypad onComplete={onPinComplete} error={error || null} />
                    </>
                  )}
                </>
              )}

              {step === 4 && (
                <>
                  <div className="mb-4 flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#ff6a00]/15 text-[#ff8a3d]">
                      <ShieldCheck className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">Autenticação em duas etapas</p>
                      <p className="text-xs text-white/45">Código do seu aplicativo autenticador</p>
                    </div>
                  </div>
                  <input
                    autoFocus
                    inputMode="numeric"
                    value={totp}
                    maxLength={6}
                    onChange={(e) => { setTotp(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                    placeholder="000000"
                    className="h-14 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] text-center text-2xl tracking-[0.4em] tabular-nums text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                  />
                  {error && <p role="alert" className="mt-2 text-sm text-red-400">{error}</p>}
                  <button
                    onClick={() => {
                      if (totp.length < 6) { setError('Informe o código de 6 dígitos.'); return; }
                      void submit(pin, totp);
                    }}
                    disabled={loading}
                    className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-70"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar transferência'}
                  </button>
                </>
              )}
            </>
          ) : null}
        </GlassCard>

        <div className="lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-4">
          <SaldoSidebarCard />

          <GlassCard className="p-5">
            <p className="text-sm font-semibold text-white">Entre contas LaranjaPay</p>
            <p className="mt-2 text-[13px] leading-relaxed text-white/50">
              Transferências pra outro usuário LaranjaPay caem na hora e nunca têm taxa — diferente do
              PIX pra fora, que tem a taxa fixa de envio.
            </p>
          </GlassCard>
        </div>
      </div>

      <Banner
        src="/images/transferir-banner.png"
        alt="Pintura de um homem de boné, olhar direto, em tons de laranja"
      >
        <SectionLabel className="text-[#ff8a3d]">Rede LaranjaPay</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Fica tudo em família</h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Quanto mais gente na rede LaranjaPay, menos taxa circula — convide quem também recebe PIX.
        </p>
      </Banner>
    </div>
  );
}

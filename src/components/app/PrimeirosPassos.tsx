import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, X, Mail, ShieldCheck, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getVerificationStatusFn } from '@/lib/api/verification.functions';
import { EmailVerifyDialog } from './EmailVerifyDialog';

const DISMISS_KEY = 'lp_primeiros_passos_dismissed';

export function PrimeirosPassos() {
  const { data } = useQuery({ queryKey: ['verification-status'], queryFn: () => getVerificationStatusFn() });
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
  });

  if (!data || !data.loggedIn) return null;
  const allDone = data.emailVerified && data.kycApproved;
  if (allDone && dismissed) return null;

  const dismiss = () => {
    if (!allDone) return;
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch {}
    setDismissed(true);
  };

  const steps = [
    { done: data.emailVerified, icon: Mail, title: 'Verifique seu email', action: () => setOpen(true), href: undefined as string | undefined, cta: 'Verificar' },
    { done: data.kycApproved, icon: ShieldCheck, title: 'Verifique seus documentos', action: undefined as (() => void) | undefined, href: '/onboarding', cta: 'Verificar' },
  ];

  return (
    <div className="relative mb-6 rounded-2xl border border-border bg-card p-5">
      <button
        onClick={dismiss}
        disabled={!allDone}
        title={allDone ? 'Fechar' : 'Conclua os passos para fechar'}
        className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors enabled:hover:bg-muted disabled:opacity-40"
      >
        <X className="h-4 w-4" />
      </button>
      <h2 className="text-base font-semibold text-foreground">Primeiros passos</h2>
      <p className="mb-4 mt-0.5 text-sm text-muted-foreground">Conclua para liberar todas as funções.</p>
      <ul className="space-y-2.5">
        {steps.map((s) => (
          <li key={s.title} className={cn('flex items-center gap-3 rounded-xl border p-3', s.done ? 'border-success/30 bg-success/5' : 'border-border')}>
            <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full', s.done ? 'bg-success text-white' : 'bg-muted text-muted-foreground')}>
              {s.done ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
            </span>
            <span className={cn('flex-1 text-sm font-medium', s.done ? 'text-muted-foreground line-through' : 'text-foreground')}>{s.title}</span>
            {!s.done && (s.href
              ? <a href={s.href} className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-3 py-1.5 text-xs font-semibold text-primary-foreground">{s.cta} <ArrowRight className="h-3 w-3" /></a>
              : <button onClick={s.action} className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-3 py-1.5 text-xs font-semibold text-primary-foreground">{s.cta} <ArrowRight className="h-3 w-3" /></button>
            )}
          </li>
        ))}
      </ul>
      <EmailVerifyDialog open={open} email={data.email ?? null} onClose={() => setOpen(false)} onVerified={() => {}} />
    </div>
  );
}

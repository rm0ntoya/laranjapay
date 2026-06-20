import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { getVerificationStatusFn } from '@/lib/api/verification.functions';
import { EmailVerifyDialog } from './EmailVerifyDialog';

export function VerificationBanner() {
  const { data } = useQuery({ queryKey: ['verification-status'], queryFn: () => getVerificationStatusFn() });
  const [open, setOpen] = useState(false);
  if (!data || !data.loggedIn) return null;
  if (data.emailVerified && data.kycApproved) return null;

  const needEmail = !data.emailVerified;
  const msg = needEmail
    ? 'Verifique seu email para liberar todas as funções.'
    : 'Conclua a verificação de documentos para liberar pagamentos.';

  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-3 bg-warning/15 px-4 py-2.5 text-sm text-warning-foreground">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="font-medium">{msg}</span>
        {needEmail ? (
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-3 py-1 text-xs font-semibold text-primary-foreground">
            Verificar email <ArrowRight className="h-3 w-3" />
          </button>
        ) : (
          <a href="/onboarding" className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-3 py-1 text-xs font-semibold text-primary-foreground">
            Verificar documentos <ArrowRight className="h-3 w-3" />
          </a>
        )}
      </div>
      <EmailVerifyDialog open={open} email={data.email ?? null} onClose={() => setOpen(false)} onVerified={() => {}} />
    </>
  );
}

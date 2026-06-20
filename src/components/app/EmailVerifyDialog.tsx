import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { ButtonLoadingContent } from '@/components/ui/animated-loader';
import { requestEmailCodeFn, confirmEmailCodeFn } from '@/lib/api/verification.functions';

export function EmailVerifyDialog({ open, email, onClose, onVerified }: { open: boolean; email: string | null; onClose: () => void; onVerified: () => void }) {
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const qc = useQueryClient();

  useEffect(() => { if (!open) setCode(''); }, [open]);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = useMutation({
    mutationFn: () => requestEmailCodeFn(),
    onSuccess: () => { setCooldown(60); toast.success('Código enviado para seu email.'); },
    onError: () => toast.error('Não foi possível enviar o código.'),
  });

  // Ao abrir, dispara o envio do primeiro código.
  useEffect(() => { if (open) send.mutate(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);

  const confirm = useMutation({
    mutationFn: () => confirmEmailCodeFn({ data: { code } }),
    onSuccess: (r) => {
      if (r.ok) { toast.success('Email verificado!'); qc.invalidateQueries({ queryKey: ['verification-status'] }); onVerified(); onClose(); }
      else toast.error('Código inválido ou expirado.');
    },
  });

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-foreground/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-3xl border border-border bg-card p-6 shadow-elevated">
        <button onClick={onClose} className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
        <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-success/15 text-success"><MailCheck className="h-6 w-6" /></div>
        <h2 className="text-lg font-semibold text-foreground">Verifique seu email</h2>
        <p className="mt-1 text-sm text-muted-foreground">Enviamos um código de 6 dígitos para <span className="font-medium text-foreground">{email ?? 'seu email'}</span>.</p>
        <div className="my-5 flex justify-center">
          <InputOTP maxLength={6} value={code} onChange={setCode}>
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} />)}
            </InputOTPGroup>
          </InputOTP>
        </div>
        <button
          disabled={code.length !== 6 || confirm.isPending}
          onClick={() => confirm.mutate()}
          className="flex h-11 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {confirm.isPending ? <ButtonLoadingContent text="Verificando" /> : 'Verificar'}
        </button>
        <button
          disabled={cooldown > 0 || send.isPending}
          onClick={() => send.mutate()}
          className="mt-3 w-full text-center text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {cooldown > 0 ? `Reenviar em ${cooldown}s` : 'Reenviar código'}
        </button>
      </div>
    </div>,
    document.body,
  );
}

'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, CheckCircle2, XCircle } from 'lucide-react';

type Status = 'pending' | 'in_review' | 'approved' | 'rejected';

export default function RetornoPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('pending');

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const res = await fetch('/api/kyc/status');
      if (!alive) return;
      const j = await res.json().catch(() => ({}));
      const s: Status = j.kycStatus ?? 'pending';
      setStatus(s);
      if (s === 'approved') { router.push('/app'); return; }
      if (s !== 'rejected') setTimeout(tick, 4000); // polling enquanto pendente/em análise
    };
    tick();
    return () => { alive = false; };
  }, [router]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 p-6 text-center">
      {status === 'rejected' ? (
        <>
          <XCircle className="size-12 text-destructive" />
          <h1 className="text-2xl font-bold">Verificação não aprovada</h1>
          <p className="text-muted-foreground">Não conseguimos confirmar sua identidade. Você pode tentar novamente.</p>
          <a href="/onboarding" className="text-primary underline">Tentar de novo</a>
        </>
      ) : status === 'approved' ? (
        <><CheckCircle2 className="size-12 text-success" /><h1 className="text-2xl font-bold">Aprovado! Redirecionando…</h1></>
      ) : (
        <>
          <Clock className="size-12 text-warning" />
          <h1 className="text-2xl font-bold">Verificação em análise</h1>
          <p className="text-muted-foreground">Estamos confirmando seus dados. Isso costuma levar alguns instantes.</p>
        </>
      )}
    </main>
  );
}

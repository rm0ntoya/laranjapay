'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ShieldCheck } from 'lucide-react';

export default function OnboardingPage() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startKyc() {
    setPending(true); setError(null);
    const res = await fetch('/api/kyc/start', { method: 'POST' });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.url) { setPending(false); setError('Não foi possível iniciar a verificação.'); return; }
    window.location.href = j.url; // redireciona para a UI hospedada da Didit
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
      <ShieldCheck className="size-12 text-primary" />
      <h1 className="text-2xl font-bold">Verifique sua identidade</h1>
      <p className="text-muted-foreground">
        Para receber e enviar PIX, confirme sua identidade. Leva ~2 minutos: documento + selfie.
        O processo é seguro e feito pelo nosso parceiro de verificação.
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button onClick={startKyc} disabled={pending} className="w-full" size="lg">
        {pending ? 'Abrindo…' : 'Iniciar verificação'}
      </Button>
    </main>
  );
}

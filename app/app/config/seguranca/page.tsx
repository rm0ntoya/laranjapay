'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function SegurancaPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [key, setKey] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!/^\d{6}$/.test(key)) { setError('A chave deve ter exatamente 6 dígitos.'); return; }
    if (key !== confirm) { setError('As chaves não coincidem.'); return; }

    setPending(true);
    const res = await fetch('/api/seguranca/chave', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password, key }),
    });
    setPending(false);

    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error ?? 'erro ao definir chave'); return; }
    setSuccess(true);
    setPassword(''); setKey(''); setConfirm('');
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6">
      <h1 className="text-2xl font-bold">Chave de segurança</h1>
      <p className="text-center text-sm text-muted-foreground">
        PIN de 6 dígitos exigido para confirmar envios PIX. Diferente da sua senha de login.
      </p>
      <form onSubmit={onSubmit} className="w-full space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <div className="space-y-1.5">
          <Label htmlFor="password">Senha atual</Label>
          <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="key">Nova chave (6 dígitos)</Label>
          <Input id="key" inputMode="numeric" maxLength={6} required value={key} onChange={(e) => setKey(e.target.value.replace(/\D/g, ''))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">Confirmar chave</Label>
          <Input id="confirm" inputMode="numeric" maxLength={6} required value={confirm} onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ''))} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {success && <p className="text-sm text-success">Chave de segurança salva.</p>}
        <Button type="submit" disabled={pending} className="w-full" size="lg">
          {pending ? 'Salvando…' : 'Salvar chave'}
        </Button>
        <Button type="button" variant="outline" className="w-full" onClick={() => router.push('/app/enviar')}>
          Ir para enviar PIX
        </Button>
      </form>
    </main>
  );
}

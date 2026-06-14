'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parseBRLToCents } from '@/src/domain/money';

export default function ReceberPage() {
  const router = useRouter();
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const valorCents = parseBRLToCents(valor);
    if (valorCents <= 0) { setError('Informe um valor válido.'); return; }

    setPending(true);
    const res = await fetch('/api/cobrancas', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ valorCents, descricao: descricao || undefined }),
    });
    setPending(false);
    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error ?? 'erro ao criar cobrança'); return; }
    const j = await res.json();
    router.push(`/app/receber/${j.id}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[640px] flex-col items-center justify-center gap-6 p-4 lg:p-8">
      <h1 className="anim-up text-2xl font-bold tracking-tight text-foreground">Receber via PIX</h1>
      <form onSubmit={onSubmit} className="glass-card anim-up-1 w-full space-y-4 rounded-[20px] p-6">
        <div className="space-y-1.5">
          <Label htmlFor="valor">Valor (R$)</Label>
          <Input id="valor" inputMode="decimal" placeholder="0,00" required
                 value={valor} onChange={(e) => setValor(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="descricao">Descrição (opcional)</Label>
          <Input id="descricao" maxLength={140}
                 value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pending} className="w-full" size="lg">
          {pending ? 'Gerando…' : 'Gerar cobrança PIX'}
        </Button>
      </form>
    </main>
  );
}

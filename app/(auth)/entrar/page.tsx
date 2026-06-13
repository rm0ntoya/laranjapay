'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function EntrarPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault(); setPending(true); setError(null);
    const res = await fetch('/api/auth/entrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) });
    setPending(false);
    if (!res.ok) { setError('Credenciais inválidas'); return; }
    router.push('/app');
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-bold text-primary">UltraPay</h1>
        <p className="text-sm text-muted-foreground">Entrar</p>
        <div className="space-y-1.5"><Label htmlFor="email">E-mail</Label>
          <Input id="email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="password">Senha</Label>
          <Input id="password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pending} className="w-full">{pending ? 'Entrando…' : 'Entrar'}</Button>
        <p className="text-center text-sm text-muted-foreground">Não tem conta? <a className="text-primary" href="/cadastro">Criar conta</a></p>
      </form>
    </main>
  );
}

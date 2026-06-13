'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function CadastroPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', cpf: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true); setError(null);
    const res = await fetch('/api/auth/cadastro', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form),
    });
    setPending(false);
    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error ?? 'erro'); return; }
    router.push('/onboarding');
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <h1 className="text-xl font-bold text-primary">UltraPay</h1>
        <p className="text-sm text-muted-foreground">Crie sua conta</p>
        <div className="space-y-1.5"><Label htmlFor="email">E-mail</Label>
          <Input id="email" type="email" autoComplete="email" required
                 value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="cpf">CPF</Label>
          <Input id="cpf" inputMode="numeric" required
                 value={form.cpf} onChange={(e) => setForm({ ...form, cpf: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="password">Senha</Label>
          <Input id="password" type="password" autoComplete="new-password" required minLength={8}
                 value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pending} className="w-full">{pending ? 'Criando…' : 'Criar conta'}</Button>
        <p className="text-center text-sm text-muted-foreground">Já tem conta? <a className="text-primary" href="/entrar">Entrar</a></p>
      </form>
    </main>
  );
}

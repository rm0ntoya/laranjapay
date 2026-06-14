'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function SegurancaPage() {
  const router = useRouter();

  // --- Trocar senha ---
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmSenha, setConfirmSenha] = useState('');
  const [senhaError, setSenhaError] = useState<string | null>(null);
  const [senhaSuccess, setSenhaSuccess] = useState(false);
  const [senhaPending, setSenhaPending] = useState(false);

  async function onSubmitSenha(e: React.FormEvent) {
    e.preventDefault();
    setSenhaError(null);
    setSenhaSuccess(false);

    if (novaSenha.length < 8) { setSenhaError('A nova senha deve ter ao menos 8 caracteres.'); return; }
    if (novaSenha !== confirmSenha) { setSenhaError('As senhas não coincidem.'); return; }
    if (novaSenha === senhaAtual) { setSenhaError('A nova senha deve ser diferente da atual.'); return; }

    setSenhaPending(true);
    const res = await fetch('/api/seguranca/senha', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ senhaAtual, novaSenha }),
    });
    setSenhaPending(false);

    if (!res.ok) { const j = await res.json().catch(() => ({})); setSenhaError(j.error ?? 'erro ao trocar senha'); return; }
    setSenhaSuccess(true);
    setSenhaAtual(''); setNovaSenha(''); setConfirmSenha('');
  }

  // --- Chave de segurança ---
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
    <main className="mx-auto w-full max-w-[760px] p-4 lg:p-8">
      <div className="anim-up">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Segurança</h1>
        <p className="mt-1 text-sm text-fg-muted">
          Gerencie sua senha de acesso e a chave de segurança usada para confirmar envios.
        </p>
      </div>

      <form onSubmit={onSubmitSenha} className="anim-up-1 mt-6 w-full space-y-4 glass-card rounded-[20px] p-6">
        <h2 className="text-lg font-semibold text-foreground">Trocar senha</h2>
        <div className="space-y-1.5">
          <Label htmlFor="senha-atual">Senha atual</Label>
          <Input id="senha-atual" type="password" required value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nova-senha">Nova senha</Label>
          <Input id="nova-senha" type="password" required minLength={8} value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-senha">Confirmar nova senha</Label>
          <Input id="confirm-senha" type="password" required minLength={8} value={confirmSenha} onChange={(e) => setConfirmSenha(e.target.value)} />
        </div>
        {senhaError && <p role="alert" className="text-sm text-destructive">{senhaError}</p>}
        {senhaSuccess && <p className="text-sm text-success">Senha alterada com sucesso.</p>}
        <Button type="submit" disabled={senhaPending} className="w-full" size="lg">
          {senhaPending ? 'Salvando…' : 'Trocar senha'}
        </Button>
      </form>

      <form onSubmit={onSubmit} className="anim-up-2 mt-6 w-full space-y-4 glass-card rounded-[20px] p-6">
        <h2 className="text-lg font-semibold text-foreground">Chave de segurança</h2>
        <p className="text-sm text-fg-muted">
          PIN de 6 dígitos exigido para confirmar envios PIX. Diferente da sua senha de login.
        </p>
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

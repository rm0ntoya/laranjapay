'use client';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { maskPixKey } from '@/src/domain/pix';

function initials(nome: string): string {
  const parts = nome.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const PIX_KEY_TYPES = [
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'email', label: 'E-mail' },
  { value: 'phone', label: 'Telefone' },
  { value: 'random', label: 'Chave aleatória' },
] as const;

interface Contato {
  id: string;
  nome: string;
  pixKey: string;
  pixKeyType: string;
  banco: string | null;
}

export default function ContatosPage() {
  const [items, setItems] = useState<Contato[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [pixKey, setPixKey] = useState('');
  const [pixKeyType, setPixKeyType] = useState<typeof PIX_KEY_TYPES[number]['value']>('cpf');
  const [banco, setBanco] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/contatos');
      if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error ?? 'Erro ao carregar contatos.'); return; }
      setItems(await res.json());
    } catch {
      setError('Falha de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  function startEdit(c: Contato) {
    setEditingId(c.id);
    setNome(c.nome);
    setBanco(c.banco ?? '');
    setFormError(null);
  }

  function resetForm() {
    setEditingId(null);
    setNome(''); setPixKey(''); setPixKeyType('cpf'); setBanco('');
    setFormError(null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!nome.trim()) { setFormError('Informe o nome do contato.'); return; }

    setPending(true);
    try {
      let res: Response;
      if (editingId) {
        res = await fetch(`/api/contatos/${editingId}`, {
          method: 'PATCH', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ nome, banco: banco || null }),
        });
      } else {
        if (!pixKey.trim()) { setFormError('Informe a chave PIX.'); setPending(false); return; }
        res = await fetch('/api/contatos', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ nome, pixKey, pixKeyType, banco: banco || null }),
        });
      }
      if (!res.ok) { const j = await res.json().catch(() => ({})); setFormError(j.error ?? 'erro ao salvar contato'); return; }
      resetForm();
      await fetchItems();
    } catch {
      setFormError('Falha de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setPending(false);
    }
  }

  async function onDelete(id: string) {
    await fetch(`/api/contatos/${id}`, { method: 'DELETE' });
    if (editingId === id) resetForm();
    await fetchItems();
  }

  return (
    <main className="mx-auto w-full max-w-[1100px] p-4 lg:p-8">
      <h1 className="text-2xl font-bold tracking-tight anim-up">Contatos</h1>
      <p className="mt-1 text-sm text-fg-muted anim-up">Salve chaves PIX para transferir mais rápido.</p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4 glass-card rounded-[20px] p-6 anim-up-1">
        <h2 className="text-lg font-semibold">{editingId ? 'Editar contato' : 'Novo contato'}</h2>
        <div className="space-y-1.5">
          <Label htmlFor="nome">Nome</Label>
          <Input id="nome" required value={nome} onChange={(e) => setNome(e.target.value)} />
        </div>
        {!editingId && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="pixKeyType">Tipo de chave</Label>
              <select id="pixKeyType" value={pixKeyType}
                      onChange={(e) => setPixKeyType(e.target.value as typeof pixKeyType)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm">
                {PIX_KEY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pixKey">Chave PIX</Label>
              <Input id="pixKey" required value={pixKey} onChange={(e) => setPixKey(e.target.value)} />
            </div>
          </>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="banco">Banco (opcional)</Label>
          <Input id="banco" value={banco} onChange={(e) => setBanco(e.target.value)} />
        </div>
        {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={pending} className="flex-1">
            {pending ? 'Salvando…' : editingId ? 'Salvar alterações' : 'Adicionar contato'}
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={resetForm}>Cancelar</Button>
          )}
        </div>
      </form>

      <div className="mt-6 space-y-2">
        {loading && <p className="text-sm text-fg-muted">Carregando...</p>}

        {!loading && error && (
          <div className="glass-card rounded-[20px] p-4 text-center anim-fade">
            <p className="text-sm text-destructive">{error}</p>
            <button onClick={fetchItems} className="mt-2 text-sm text-primary underline">Tentar novamente</button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="glass-card rounded-[20px] p-10 text-center anim-pop">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-6">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M19 8v6M22 11h-6" />
              </svg>
            </div>
            <p className="font-medium text-foreground">Nenhum contato salvo ainda</p>
            <p className="mt-1 text-sm text-fg-muted">Adicione uma chave PIX no formulário acima para começar.</p>
          </div>
        )}

        {!loading && !error && items.map((c, i) => (
          <div key={c.id} className={`flex items-center justify-between gap-3 glass-inset rounded-xl lift p-4 anim-up-${Math.min(i + 1, 6)}`}>
            <div className="flex min-w-0 items-center gap-3">
              <Avatar className="size-10">
                <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">{initials(c.nome)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-medium">{c.nome}</p>
                <p className="truncate text-xs text-fg-muted tnum">{maskPixKey(c.pixKey, c.pixKeyType)}{c.banco ? ` · ${c.banco}` : ''}</p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <button onClick={() => startEdit(c)} className="text-sm text-primary underline">Editar</button>
              <button onClick={() => onDelete(c.id)} className="text-sm text-destructive underline">Excluir</button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

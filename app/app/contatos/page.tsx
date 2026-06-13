'use client';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { maskPixKey } from '@/src/domain/pix';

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
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-2xl font-bold">Contatos</h1>

      <form onSubmit={onSubmit} className="mt-4 space-y-4 rounded-lg border bg-card p-6 shadow-sm">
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

      <div className="mt-4 space-y-2">
        {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}

        {!loading && error && (
          <div className="rounded-lg border bg-card p-4 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <button onClick={fetchItems} className="mt-2 text-sm text-primary underline">Tentar novamente</button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="rounded-lg border bg-card p-4 text-center">
            <p className="text-sm text-muted-foreground">Nenhum contato salvo ainda.</p>
          </div>
        )}

        {!loading && !error && items.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-4">
            <div>
              <p className="font-medium">{c.nome}</p>
              <p className="text-xs text-muted-foreground">{maskPixKey(c.pixKey, c.pixKeyType)}{c.banco ? ` · ${c.banco}` : ''}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => startEdit(c)} className="text-sm text-primary underline">Editar</button>
              <button onClick={() => onDelete(c.id)} className="text-sm text-destructive underline">Excluir</button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatBRL, parseBRLToCents } from '@/src/domain/money';
import { cashOut } from '@/src/domain/fee/fee-engine';
import { DEFAULT_FEE_CONFIG } from '@/src/domain/fee/fee-config';

const PIX_KEY_TYPES = [
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'email', label: 'E-mail' },
  { value: 'phone', label: 'Telefone' },
  { value: 'random', label: 'Chave aleatória' },
] as const;

interface Result {
  transacaoId: string;
  amountCents: number;
  feeCents: number;
  totalDebitCents: number;
  status: string;
  bspayRef?: string;
}

interface Contato {
  id: string;
  nome: string;
  pixKey: string;
  pixKeyType: 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';
  banco: string | null;
}

export default function EnviarPage() {
  const [pixKey, setPixKey] = useState('');
  const [pixKeyType, setPixKeyType] = useState<typeof PIX_KEY_TYPES[number]['value']>('cpf');
  const [recipientName, setRecipientName] = useState('');
  const [valor, setValor] = useState('');
  const [securityKey, setSecurityKey] = useState('');
  const [saldo, setSaldo] = useState<number | null>(null);
  const [aMaxCents, setAMaxCents] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [contatos, setContatos] = useState<Contato[]>([]);
  const [salvarContato, setSalvarContato] = useState(false);

  useEffect(() => {
    fetch('/api/conta').then(async (r) => {
      if (!r.ok) return;
      const j = await r.json();
      setSaldo(j.saldoDisponivelCents);
      setAMaxCents(j.aMaxCents);
    }).catch(() => {});
    fetch('/api/contatos').then(async (r) => {
      if (!r.ok) return;
      setContatos(await r.json());
    }).catch(() => {});
  }, []);

  const amountCents = parseBRLToCents(valor);
  let preview: { feeCents: number; totalDebitCents: number } | null = null;
  if (amountCents > 0) {
    try { preview = cashOut(amountCents, DEFAULT_FEE_CONFIG.cashOut); } catch { preview = null; }
  }

  function useFullBalance() {
    if (aMaxCents != null && aMaxCents > 0) setValor(formatBRL(aMaxCents).replace(/[^\d,]/g, ''));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (amountCents <= 0) { setError('Informe um valor válido.'); return; }
    if (!pixKey.trim() || !recipientName.trim()) { setError('Informe a chave PIX e o nome do destinatário.'); return; }
    if (!/^\d{6}$/.test(securityKey)) { setError('Informe sua chave de segurança (6 dígitos).'); return; }

    setPending(true);
    let res: Response;
    try {
      res = await fetch('/api/enviar', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ amountCents, pixKey, pixKeyType, recipientName, securityKey, idempotencyKey }),
      });
    } catch {
      setPending(false);
      setError('Falha de conexão. Verifique sua internet e tente novamente.');
      return;
    }
    setPending(false);

    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      if (j.code === 'KEY_NOT_SET') { setError('Você ainda não configurou uma chave de segurança.'); }
      else if (j.code === 'SECURITY_KEY_LOCKED') { setError('Chave de segurança bloqueada temporariamente após várias tentativas erradas.'); }
      else if (j.code === 'PAYMENT_UNKNOWN_STATUS') {
        // valor pode ainda estar em processamento no provedor — não gerar nova idempotencyKey
        // para que uma nova tentativa reutilize a mesma transação em vez de debitar de novo.
        setError('Não foi possível confirmar o status do envio com o provedor de pagamento. Antes de tentar novamente, verifique seu saldo e extrato — o valor pode já ter sido debitado.');
        setSecurityKey('');
        return;
      } else { setError(j.error ?? 'erro ao enviar PIX'); }
      setSecurityKey('');
      setIdempotencyKey(crypto.randomUUID());
      return;
    }

    const j = (await res.json()) as Result;
    setResult(j);
    if (salvarContato) {
      fetch('/api/contatos', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nome: recipientName, pixKey, pixKeyType, banco: null }),
      }).catch(() => {});
    }
    setIdempotencyKey(crypto.randomUUID());
  }

  if (result) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[640px] flex-col items-center justify-center gap-4 p-4 text-center lg:p-8">
        <h1 className="anim-up text-2xl font-bold tracking-tight text-success">PIX enviado!</h1>
        <div className="glass-card anim-up-1 w-full space-y-2 rounded-[20px] p-6 text-left">
          <p><span className="text-fg-muted">Valor enviado:</span> <span className="tnum">{formatBRL(result.amountCents)}</span></p>
          <p><span className="text-fg-muted">Taxa:</span> <span className="tnum">{formatBRL(result.feeCents)}</span></p>
          <p><span className="text-fg-muted">Total debitado:</span> <span className="tnum">{formatBRL(result.totalDebitCents)}</span></p>
          {result.bspayRef && <p><span className="text-fg-muted">Referência:</span> {result.bspayRef}</p>}
        </div>
        <Button onClick={() => { setResult(null); setSalvarContato(false); }} className="w-full" size="lg">Fazer novo envio</Button>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[640px] flex-col items-center justify-center gap-6 p-4 lg:p-8">
      <h1 className="anim-up text-2xl font-bold tracking-tight text-foreground">Enviar via PIX</h1>
      <form onSubmit={onSubmit} className="glass-card anim-up-1 w-full space-y-4 rounded-[20px] p-6">
        {contatos.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="contato">Usar contato salvo</Label>
            <select id="contato" defaultValue=""
                    onChange={(e) => {
                      const c = contatos.find((x) => x.id === e.target.value);
                      if (!c) return;
                      setPixKey(c.pixKey);
                      setPixKeyType(c.pixKeyType);
                      setRecipientName(c.nome);
                    }}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm">
              <option value="">Selecione um contato (opcional)</option>
              {contatos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="pixKeyType">Tipo de chave</Label>
          <select id="pixKeyType" value={pixKeyType}
                  onChange={(e) => setPixKeyType(e.target.value as typeof pixKeyType)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm">
            {PIX_KEY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pixKey">Chave PIX do destinatário</Label>
          <Input id="pixKey" required value={pixKey} onChange={(e) => setPixKey(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="recipientName">Nome do destinatário</Label>
          <Input id="recipientName" required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} />
          <p className="text-xs text-fg-muted">Confira o nome antes de confirmar — o PIX é irreversível.</p>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="valor">Valor (R$)</Label>
            {aMaxCents != null && (
              <button type="button" onClick={useFullBalance} className="text-xs text-primary underline">
                enviar valor máximo (<span className="tnum">{formatBRL(aMaxCents)}</span>)
              </button>
            )}
          </div>
          <Input id="valor" inputMode="decimal" placeholder="0,00" required value={valor} onChange={(e) => setValor(e.target.value)} />
          {saldo != null && <p className="text-xs text-fg-muted">Saldo disponível: <span className="tnum">{formatBRL(saldo)}</span></p>}
        </div>
        {preview && (
          <div className="glass-inset rounded-xl p-3 text-sm">
            <p>Destinatário recebe: <strong className="tnum">{formatBRL(amountCents)}</strong></p>
            <p>Taxa: <span className="tnum">{formatBRL(preview.feeCents)}</span></p>
            <p>Total debitado do seu saldo: <strong className="tnum">{formatBRL(preview.totalDebitCents)}</strong></p>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="securityKey">Chave de segurança (6 dígitos)</Label>
          <Input id="securityKey" type="password" inputMode="numeric" maxLength={6} required
                 value={securityKey} onChange={(e) => setSecurityKey(e.target.value.replace(/\D/g, ''))} />
          <Link href="/app/config/seguranca" className="text-xs text-primary underline">
            ainda não tenho uma chave de segurança
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <input id="salvarContato" type="checkbox" checked={salvarContato} onChange={(e) => setSalvarContato(e.target.checked)}
                 className="h-4 w-4 rounded border-input" />
          <Label htmlFor="salvarContato" className="text-sm font-normal">Salvar como contato</Label>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <p className="text-xs text-warning">Atenção: pagamentos via PIX são irreversíveis.</p>
        <Button type="submit" disabled={pending} className="w-full" size="lg">
          {pending ? 'Enviando…' : 'Confirmar envio'}
        </Button>
      </form>
    </main>
  );
}

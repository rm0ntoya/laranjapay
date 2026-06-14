'use client';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const FAQ = [
  {
    pergunta: 'Quanto tempo demora para o PIX recebido aparecer no meu saldo?',
    resposta: 'Pagamentos via PIX são confirmados em tempo real pelo nosso provedor e o saldo é atualizado automaticamente, geralmente em poucos segundos.',
  },
  {
    pergunta: 'Esqueci minha chave de segurança, e agora?',
    resposta: 'Acesse Configurações > Segurança para trocar sua senha (com a senha atual) e, em seguida, defina uma nova chave de segurança de 6 dígitos.',
  },
  {
    pergunta: 'Por que meu envio de PIX foi recusado?',
    resposta: 'Os motivos mais comuns são saldo insuficiente, limite diário excedido ou chave de segurança incorreta/bloqueada após várias tentativas. Verifique a mensagem de erro exibida na tela de envio.',
  },
  {
    pergunta: 'Como funciona o limite diário de envio?',
    resposta: 'Cada conta tem um limite diário de envio configurado. O valor disponível para envio no dia é mostrado na tela de Enviar PIX.',
  },
  {
    pergunta: 'Não encontrei a resposta que procurava. O que fazer?',
    resposta: 'Abra um chamado abaixo descrevendo o problema com o máximo de detalhes possível (data, valor, chave PIX envolvida). Nossa equipe responderá o mais breve possível.',
  },
];

const STATUS_LABELS: Record<string, string> = {
  aberto: 'Aberto',
  em_andamento: 'Em andamento',
  resolvido: 'Resolvido',
};

const STATUS_BADGE_CLASS: Record<string, string> = {
  aberto: 'bg-warning/15 text-warning',
  em_andamento: 'bg-primary/15 text-primary',
  resolvido: 'bg-success/15 text-success',
};

interface TicketItem {
  id: string;
  assunto: string;
  descricao: string;
  status: string;
  createdAt: string;
}

export default function AjudaPage() {
  const [items, setItems] = useState<TicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [assunto, setAssunto] = useState('');
  const [descricao, setDescricao] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/suporte/tickets');
      if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error ?? 'Erro ao carregar chamados.'); return; }
      setItems(await res.json());
    } catch {
      setError('Falha de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(false);
    if (!assunto.trim() || !descricao.trim()) { setFormError('Informe o assunto e a descrição do problema.'); return; }

    setPending(true);
    try {
      const res = await fetch('/api/suporte/tickets', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ assunto, descricao }),
      });
      if (!res.ok) { const j = await res.json().catch(() => ({})); setFormError(j.error ?? 'erro ao abrir chamado'); return; }
      setAssunto(''); setDescricao('');
      setFormSuccess(true);
      await fetchItems();
    } catch {
      setFormError('Falha de conexão. Verifique sua internet e tente novamente.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-[760px] p-4 lg:p-8">
      <div className="anim-up">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Ajuda</h1>
        <p className="mt-1 text-sm text-fg-muted">
          Tire suas dúvidas nas perguntas frequentes ou abra um chamado para nossa equipe.
        </p>
      </div>

      <section className="anim-up-1 mt-6 glass-card rounded-[20px] p-6">
        <h2 className="text-lg font-semibold text-foreground">Perguntas frequentes</h2>
        <div className="mt-4 space-y-2">
          {FAQ.map((item) => (
            <details key={item.pergunta} className="glass-inset rounded-xl p-4">
              <summary className="cursor-pointer font-medium text-foreground">{item.pergunta}</summary>
              <p className="mt-2 text-sm text-fg-muted">{item.resposta}</p>
            </details>
          ))}
        </div>
      </section>

      <form onSubmit={onSubmit} className="anim-up-2 mt-6 space-y-4 glass-card rounded-[20px] p-6">
        <h2 className="text-lg font-semibold text-foreground">Abrir chamado</h2>
        <div className="space-y-1.5">
          <Label htmlFor="assunto">Assunto</Label>
          <Input id="assunto" required value={assunto} onChange={(e) => setAssunto(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="descricao">Descrição</Label>
          <textarea id="descricao" required rows={4} value={descricao} onChange={(e) => setDescricao(e.target.value)}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm" />
        </div>
        {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
        {formSuccess && <p className="text-sm text-success">Chamado aberto com sucesso. Responderemos o mais breve possível.</p>}
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? 'Enviando…' : 'Abrir chamado'}
        </Button>
      </form>

      <section className="anim-up-3 mt-6 glass-card rounded-[20px] p-6">
        <h2 className="text-lg font-semibold text-foreground">Meus chamados</h2>

        {loading && <p className="mt-4 text-sm text-fg-muted">Carregando...</p>}

        {!loading && error && (
          <div className="mt-4 glass-inset rounded-xl p-4 text-center">
            <p className="text-sm text-destructive">{error}</p>
            <button onClick={fetchItems} className="mt-2 text-sm text-primary underline">Tentar novamente</button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="mt-4 glass-inset rounded-xl p-4 text-center">
            <p className="text-sm text-fg-muted">Nenhum chamado aberto ainda.</p>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <div className="mt-4 divide-y divide-border/60">
            {items.map((t) => (
              <div key={t.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium text-foreground">{t.assunto}</p>
                  <span className={`rounded-full px-2 py-1 text-xs font-medium ${STATUS_BADGE_CLASS[t.status] ?? ''}`}>
                    {STATUS_LABELS[t.status] ?? t.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-fg-muted">{t.descricao}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

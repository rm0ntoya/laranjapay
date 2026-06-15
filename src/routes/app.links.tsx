import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Link2,
  Plus,
  X,
  Copy,
  Check,
  CheckCircle2,
  PauseCircle,
  Wallet,
  CreditCard,
  Search,
} from "lucide-react";
import { formatBRL, formatDate, paymentLinks as seed, type PaymentLink } from "@/lib/mock-data";
import { EmBreveOverlay } from "@/components/common/EmBreveOverlay";

export const Route = createFileRoute("/app/links")({
  head: () => ({ meta: [{ title: "Link de pagamento — UltraPay" }] }),
  component: LinksPage,
});

function LinksPage() {
  const [links, setLinks] = useState<PaymentLink[]>(seed);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = links.filter((l) => l.titulo.toLowerCase().includes(query.toLowerCase()));

  const stats = [
    { label: "Total de links", value: String(links.length), icon: Link2 },
    { label: "Links ativos", value: String(links.filter((l) => l.ativo).length), icon: CheckCircle2 },
    { label: "Pagamentos", value: String(links.reduce((s, l) => s + l.pagamentos, 0)), icon: CreditCard },
    { label: "Total recebido", value: formatBRL(links.reduce((s, l) => s + l.recebido, 0)), icon: Wallet },
  ];

  const copy = (l: PaymentLink) => {
    navigator.clipboard?.writeText(`https://${l.url}`);
    setCopiedId(l.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const addLink = (titulo: string, valor: number) => {
    const id = Math.random().toString(36).slice(2, 8).toUpperCase();
    setLinks((prev) => [
      {
        id,
        titulo,
        valor,
        url: `ultra.pay/p/${id}`,
        ativo: true,
        pagamentos: 0,
        recebido: 0,
        criadoEm: new Date().toISOString(),
      },
      ...prev,
    ]);
    setOpen(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">Link de pagamento</h2>
        <p className="text-sm text-muted-foreground">Crie e gerencie links para receber pagamentos.</p>
      </div>

      <EmBreveOverlay className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-ultra-mint/15 text-ultra-blue-deep">
                <s.icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-xl font-bold tabular-nums text-foreground">{s.value}</p>
          </div>
        ))}
      </div>

      {/* List card */}
      <div className="rounded-2xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-brand text-primary-foreground shadow-soft">
              <Link2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-base font-semibold text-foreground">Seus links</p>
              <p className="text-xs text-muted-foreground">Crie, edite e compartilhe links.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative hidden sm:block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Pesquisar..."
                className="h-10 w-44 rounded-xl border border-border bg-background pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ultra-mint"
              />
            </div>
            <button
              onClick={() => setOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5"
            >
              <Plus className="h-4 w-4" /> Criar link
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="grid place-items-center gap-2 px-4 py-14 text-center">
            <Link2 className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Nenhum link encontrado.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {filtered.map((l) => (
              <li key={l.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{l.titulo}</p>
                  <button
                    onClick={() => copy(l)}
                    className="mt-0.5 inline-flex max-w-full items-center gap-1.5 text-xs text-ultra-blue hover:underline"
                  >
                    <span className="truncate">{l.url}</span>
                    {copiedId === l.id ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-success" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-4 sm:gap-6">
                  <div className="text-right">
                    <p className="text-sm font-bold tabular-nums text-foreground">{formatBRL(l.valor)}</p>
                    <p className="text-[11px] text-muted-foreground">{formatDate(l.criadoEm)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums text-foreground">{l.pagamentos}</p>
                    <p className="text-[11px] text-muted-foreground">pagamentos</p>
                  </div>
                  <span
                    className={
                      l.ativo
                        ? "inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-1 text-xs font-semibold text-success"
                        : "inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground"
                    }
                  >
                    {l.ativo ? <CheckCircle2 className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                    {l.ativo ? "Ativo" : "Inativo"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      </EmBreveOverlay>

      {open && <CreateLinkModal onClose={() => setOpen(false)} onCreate={addLink} />}
    </div>
  );
}

function CreateLinkModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (titulo: string, valor: number) => void;
}) {
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [repassarTaxa, setRepassarTaxa] = useState(false);

  const valorNum = Number(valor.replace(/\./g, "").replace(",", ".")) || 0;
  const valid = titulo.trim().length > 0 && valorNum > 0;

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4">
      <div className="absolute inset-0 bg-foreground/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-elevated animate-in fade-in zoom-in-95">
        <div className="flex items-start gap-3 border-b border-border p-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-soft">
            <Link2 className="h-5 w-5" />
          </span>
          <div className="flex-1">
            <h3 className="text-lg font-bold text-foreground">Criar link de pagamento</h3>
            <p className="text-sm text-muted-foreground">Preencha os dados do novo link.</p>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-full bg-muted text-foreground/70 hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Título *</label>
            <input
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={80}
              placeholder="Ex: Pagamento de serviço"
              className="h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ultra-mint"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Descrição (opcional)</label>
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              maxLength={240}
              rows={3}
              placeholder="Descreva o propósito deste link de pagamento"
              className="w-full resize-none rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ultra-mint"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Valor (R$) *</label>
            <input
              value={valor}
              onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ""))}
              inputMode="decimal"
              placeholder="0,00"
              className="h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ultra-mint"
            />
          </div>

          <button
            type="button"
            onClick={() => setRepassarTaxa((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl border border-border bg-muted/30 p-4 text-left"
          >
            <span>
              <span className="block text-sm font-medium text-foreground">Repassar taxa</span>
              <span className="block text-xs text-muted-foreground">O cliente paga a taxa; você recebe o valor integral.</span>
            </span>
            <span
              className={
                "relative h-6 w-11 shrink-0 rounded-full transition-colors " +
                (repassarTaxa ? "bg-gradient-brand" : "bg-border")
              }
            >
              <span
                className={
                  "absolute top-0.5 h-5 w-5 rounded-full bg-card shadow transition-all " +
                  (repassarTaxa ? "left-[1.375rem]" : "left-0.5")
                }
              />
            </span>
          </button>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border p-5">
          <button onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted">
            Cancelar
          </button>
          <button
            disabled={!valid}
            onClick={() => onCreate(titulo.trim(), valorNum)}
            className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-transform enabled:hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Criar link
          </button>
        </div>
      </div>
    </div>
  );
}

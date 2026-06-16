import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2, Plus, Copy, Check, CheckCircle2, PauseCircle, PlayCircle, CreditCard, Search } from "lucide-react";
import { listarLinksFn, pausarLinkFn, ativarLinkFn } from "@/lib/api/payment-link.functions";
import { centsToReais } from "@/adapters/money";

export const Route = createFileRoute("/app/links")({
  head: () => ({ meta: [{ title: "Link de pagamento — UltraPay" }] }),
  component: LinksPage,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

function LinksPage() {
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const { data: links = [], isLoading } = useQuery({ queryKey: ["payment-links"], queryFn: () => listarLinksFn() });

  const pausar = useMutation({ mutationFn: (id: string) => pausarLinkFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["payment-links"] }) });
  const ativar = useMutation({ mutationFn: (id: string) => ativarLinkFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["payment-links"] }) });

  const filtered = links.filter((l) => l.title.toLowerCase().includes(query.toLowerCase()));
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const copy = (slug: string) => {
    navigator.clipboard?.writeText(`${origin}/pay/${slug}`);
    setCopied(slug);
    setTimeout(() => setCopied(null), 1500);
  };

  const stats = [
    { label: "Total de links", value: String(links.length), icon: Link2 },
    { label: "Ativos", value: String(links.filter((l) => l.status === "active").length), icon: CheckCircle2 },
    { label: "Pagamentos", value: String(links.reduce((s, l) => s + l.usedCount, 0)), icon: CreditCard },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Crie links PIX com checkout personalizado.</p>
        <Link to="/app/links/novo" className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft">
          <Plus className="h-4 w-4" /> Novo link
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-muted-foreground"><s.icon className="h-4 w-4" /><span className="text-xs">{s.label}</span></div>
            <p className="mt-1 text-2xl font-bold text-foreground">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar link..." className="w-full rounded-xl border border-border bg-background py-2.5 pl-10 pr-3 text-sm" />
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : filtered.length === 0 ? (
        <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
          <Link2 className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Nenhum link ainda. Crie o primeiro.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold text-foreground">{l.title}</p>
                  <span className={l.status === "active" ? "rounded-full bg-ultra-mint/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600" : "rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"}>
                    {l.status === "active" ? "Ativo" : "Pausado"}
                  </span>
                </div>
                <p className="truncate text-xs text-muted-foreground">{origin}/pay/{l.slug}</p>
                <p className="mt-1 text-xs text-muted-foreground">{l.usedCount} pagamento(s){l.amountCents ? ` · ${brl(l.amountCents)}` : ""}</p>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => copy(l.slug)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Copiar link">
                  {copied === l.slug ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                </button>
                {l.status === "active" ? (
                  <button onClick={() => pausar.mutate(l.id)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Pausar"><PauseCircle className="h-4 w-4" /></button>
                ) : (
                  <button onClick={() => ativar.mutate(l.id)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Ativar"><PlayCircle className="h-4 w-4" /></button>
                )}
                <Link to="/app/links/$linkId" params={{ linkId: l.id }} className="rounded-lg px-3 py-2 text-sm font-medium text-ultra-blue hover:bg-muted">Editar</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

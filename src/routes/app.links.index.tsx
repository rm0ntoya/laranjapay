import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2, Plus, Copy, Check, CheckCircle2, PauseCircle, PlayCircle, CreditCard, Search } from "lucide-react";
import { listarLinksFn, pausarLinkFn, ativarLinkFn } from "@/lib/api/payment-link.functions";
import { centsToReais } from "@/adapters/money";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/links/")({
  head: () => ({ meta: [{ title: "Link de pagamento — LaranjaPay" }] }),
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
        <Button asChild variant="brand">
          <Link to="/app/links/novo"><Plus className="h-4 w-4" /> Novo link</Link>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <StatCard key={s.label} label={s.label} value={s.value} icon={s.icon} />
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar link..." className="pl-10" />
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Link2} title="Nenhum link ainda" description="Crie o primeiro link de pagamento." />
      ) : (
        <ul className="space-y-2">
          {filtered.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold text-foreground">{l.title}</p>
                  <Badge variant={l.status === "active" ? "success" : "neutral"}>
                    {l.status === "active" ? "Ativo" : "Pausado"}
                  </Badge>
                </div>
                <p className="truncate text-xs text-muted-foreground">{origin}/pay/{l.slug}</p>
                <p className="mt-1 text-xs text-muted-foreground">{l.usedCount} pagamento(s){l.amountCents ? ` · ${brl(l.amountCents)}` : ""}</p>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => copy(l.slug)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Copiar link">
                  {copied === l.slug ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
                </button>
                {l.status === "active" ? (
                  <button onClick={() => pausar.mutate(l.id)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Pausar"><PauseCircle className="h-4 w-4" /></button>
                ) : (
                  <button onClick={() => ativar.mutate(l.id)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Ativar"><PlayCircle className="h-4 w-4" /></button>
                )}
                <Link to="/app/links/$linkId" params={{ linkId: l.id }} className="rounded-lg px-3 py-2 text-sm font-medium text-lp-orange hover:bg-muted">Editar</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

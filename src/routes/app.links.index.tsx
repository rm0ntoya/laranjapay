import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Link2, Plus, Copy, Check, CheckCircle2, PauseCircle, PlayCircle, CreditCard, Search, Pencil, DollarSign, TrendingUp } from "lucide-react";
import { listarLinksFn, pausarLinkFn, ativarLinkFn, resumoLinksFn } from "@/lib/api/payment-link.functions";
import { centsToReais } from "@/adapters/money";
import { GlassStat } from "@/components/ui-pro/glass/GlassStat";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Banner } from "@/components/ui-pro/glass/Banner";

export const Route = createFileRoute("/app/links/")({
  head: () => ({ meta: [{ title: "Link de pagamento — LaranjaPay" }] }),
  component: LinksPage,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

/** Preço a exibir na listagem, a partir dos `link_plans` do link (Task 2 tirou `amountCents`
 *  do link — agora vive por plano). 1 plano fixed → preço direto; 1 plano open → faixa
 *  min-max (ou "a partir de" se só min); 2+ planos → "a partir de" o menor preço definido. */
function precoResumo(planos: { amountCents: number | null; priceMode: string; minAmountCents: number | null; maxAmountCents: number | null }[]): string | null {
  if (planos.length === 0) return null;
  if (planos.length === 1) {
    const [p] = planos;
    if (p.priceMode === "fixed") return p.amountCents != null ? brl(p.amountCents) : null;
    if (p.minAmountCents != null) return `a partir de ${brl(p.minAmountCents)}`;
    return null;
  }
  const valores = planos
    .map((p) => (p.priceMode === "fixed" ? p.amountCents : p.minAmountCents))
    .filter((v): v is number => v != null);
  if (valores.length === 0) return null;
  return `a partir de ${brl(Math.min(...valores))}`;
}

function LinksPage() {
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const { data: links = [], isLoading } = useQuery({ queryKey: ["payment-links"], queryFn: () => listarLinksFn() });
  const { data: resumo } = useQuery({ queryKey: ["links-resumo"], queryFn: () => resumoLinksFn() });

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
    // Receita e conversão só aparecem quando o resumo real carrega — nunca mostramos
    // zero/placeholder fabricado enquanto a query ainda está em voo.
    ...(resumo ? [
      { label: "Receita total", value: brl(resumo.receitaTotalCents), icon: DollarSign },
      { label: "Conversão", value: `${resumo.taxaConversaoPct.toFixed(1)}%`, icon: TrendingUp },
    ] : []),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionLabel>Vendas</SectionLabel>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">Links de pagamento</h2>
          <p className="mt-1.5 text-sm text-white/50">Crie links PIX com checkout personalizado.</p>
        </div>
        <Link
          to="/app/links/novo"
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-brand px-5 text-sm font-semibold text-primary-foreground"
        >
          <Plus className="h-4 w-4" /> Novo link
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((s) => (
          <GlassStat key={s.label} label={s.label} value={s.value} icon={<s.icon className="h-4 w-4" />} />
        ))}
      </div>

      <Banner
        src="/images/links-banner.png"
        alt="Pintura de uma máscara de palhaço com losangos azuis, em tons de laranja"
      >
        <SectionLabel className="text-[#ff8a3d]">Sempre no controle</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Pause, edite ou apague quando quiser</h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Cada link é seu — sem multa de cancelamento, sem letra miúda.
        </p>
      </Banner>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar link..."
          className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-11 pr-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />
      </div>

      {isLoading ? (
        <p className="text-sm text-white/50">Carregando...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-16 text-center">
          <Link2 className="mx-auto h-8 w-8 text-white/20" />
          <p className="mt-3 text-sm font-medium text-white/60">
            {links.length === 0 ? "Nenhum link ainda" : "Nenhum link encontrado"}
          </p>
          <p className="mt-1 text-[13px] text-white/35">
            {links.length === 0 ? "Crie o primeiro link de pagamento." : "Tenta buscar por outro termo."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((l) => (
            <motion.div
              key={l.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl transition-colors hover:border-white/[0.15] sm:p-5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <p className="truncate text-[15px] font-semibold text-white">{l.title}</p>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${
                      l.status === "active" ? "bg-emerald-500/15 text-emerald-400" : "bg-white/[0.08] text-white/45"
                    }`}
                  >
                    {l.status === "active" ? "Ativo" : "Pausado"}
                  </span>
                </div>
                <p className="mt-0.5 truncate font-mono text-[12px] text-white/40">{origin}/pay/{l.slug}</p>
                <p className="mt-1.5 text-[13px] tabular-nums text-white/55">
                  {l.usedCount} pagamento{l.usedCount === 1 ? "" : "s"}{(() => {
                    const preco = precoResumo(l.planos);
                    return preco ? ` · ${preco}` : "";
                  })()}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  onClick={() => copy(l.slug)}
                  title="Copiar link"
                  className="grid h-9 w-9 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  {copied === l.slug ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                </button>
                {l.status === "active" ? (
                  <button
                    onClick={() => pausar.mutate(l.id)}
                    title="Pausar"
                    className="grid h-9 w-9 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    <PauseCircle className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    onClick={() => ativar.mutate(l.id)}
                    title="Ativar"
                    className="grid h-9 w-9 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    <PlayCircle className="h-4 w-4" />
                  </button>
                )}
                <Link
                  to="/app/links/$linkId"
                  params={{ linkId: l.id }}
                  title="Editar"
                  className="grid h-9 w-9 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  <Pencil className="h-4 w-4" />
                </Link>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

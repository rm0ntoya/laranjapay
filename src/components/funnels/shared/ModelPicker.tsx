import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Wrench } from "lucide-react";
import { listAiModelsFn } from "@/lib/api/openrouter.functions";
import { cn } from "@/lib/utils";

const RECOMMENDED_SLUG = "qwen/qwen3-coder:free";

/** "$0.10/M" style, igual ao rótulo do catálogo curado antigo. Preço vem em
 *  USD por token; multiplica por 1M e formata com casas variáveis conforme
 *  a magnitude pra não truncar valores minúsculos. */
function formatPricePerMillion(usdPerToken: number): string {
  if (usdPerToken === 0) return "grátis";
  const perMillion = usdPerToken * 1_000_000;
  const decimals = perMillion >= 1 ? 2 : perMillion >= 0.01 ? 3 : 4;
  return `$${perMillion.toFixed(decimals)}/M`;
}

export function ModelPicker({ value, onChange }: { value: string; onChange: (slug: string) => void }) {
  const { data, isLoading } = useQuery({ queryKey: ["ai-models"], queryFn: () => listAiModelsFn() });
  const authors = data?.authors ?? [];
  const catalogError = data?.error ?? null;

  const currentAuthorSlug = useMemo(
    () => authors.find((a) => a.models.some((m) => m.id === value))?.slug ?? authors[0]?.slug,
    [authors, value],
  );
  const [authorSlug, setAuthorSlug] = useState<string | undefined>(undefined);
  const [authorFilter, setAuthorFilter] = useState("");
  const [modelFilter, setModelFilter] = useState("");

  const activeAuthorSlug = authorSlug ?? currentAuthorSlug;
  const author = authors.find((a) => a.slug === activeAuthorSlug);

  const filteredAuthors = useMemo(() => {
    const q = authorFilter.trim().toLowerCase();
    if (!q) return authors;
    return authors.filter((a) => a.displayName.toLowerCase().includes(q) || a.slug.toLowerCase().includes(q));
  }, [authors, authorFilter]);

  const filteredModels = useMemo(() => {
    const models = author?.models ?? [];
    const q = modelFilter.trim().toLowerCase();
    if (!q) return models;
    return models.filter((m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q));
  }, [author, modelFilter]);

  if (isLoading) {
    return <p className="text-xs text-white/40">Carregando catálogo de modelos...</p>;
  }

  if (catalogError && authors.length === 0) {
    return <p className="text-xs text-red-400">{catalogError}</p>;
  }

  return (
    <div className="space-y-2">
      {catalogError && <p className="text-xs text-amber-400">{catalogError}</p>}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
        <input
          value={authorFilter}
          onChange={(e) => setAuthorFilter(e.target.value)}
          placeholder="Buscar família/autor..."
          className="w-full rounded-lg border border-white/[0.08] bg-transparent py-1.5 pl-8 pr-3 text-xs text-white/80 placeholder:text-white/30 focus:border-white/20 focus:outline-none"
        />
      </div>
      <div className="flex max-h-32 flex-wrap gap-2 overflow-y-auto">
        {filteredAuthors.map((a) => {
          const active = activeAuthorSlug === a.slug;
          return (
            <button
              key={a.slug}
              type="button"
              onClick={() => setAuthorSlug(a.slug)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                active ? "border-[#ff6a00] bg-[#ff6a00]/15 text-white" : "border-white/[0.08] text-white/60 hover:border-white/20",
              )}
            >
              {a.displayName}
              {a.hasFree && <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-400">grátis</span>}
            </button>
          );
        })}
        {filteredAuthors.length === 0 && <p className="text-xs text-white/30">Nenhuma família encontrada.</p>}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/30" />
        <input
          value={modelFilter}
          onChange={(e) => setModelFilter(e.target.value)}
          placeholder="Buscar modelo..."
          className="w-full rounded-lg border border-white/[0.08] bg-transparent py-1.5 pl-8 pr-3 text-xs text-white/80 placeholder:text-white/30 focus:border-white/20 focus:outline-none"
        />
      </div>
      <div className="max-h-72 space-y-1.5 overflow-y-auto">
        {filteredModels.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onChange(m.id)}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
              value === m.id ? "border-[#ff6a00] bg-[#ff6a00]/10" : "border-white/[0.08] hover:border-white/20",
            )}
          >
            <span className="flex min-w-0 flex-col">
              <span className="truncate">{m.name}</span>
              <span className="flex items-center gap-1.5 text-[11px] text-white/40">
                {formatPricePerMillion((m.promptPrice + m.completionPrice) / 2)}
                {m.supportsTools && (
                  <span className="flex items-center gap-0.5 text-white/30">
                    <Wrench className="h-2.5 w-2.5" /> chamadas de função
                  </span>
                )}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {m.id === RECOMMENDED_SLUG && value !== m.id && (
                <span className="rounded-full bg-[#ff6a00]/20 px-2 py-0.5 text-[10px] font-medium text-[#ff8a3d]">recomendado</span>
              )}
              {m.free && <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-400">Grátis</span>}
            </span>
          </button>
        ))}
        {filteredModels.length === 0 && author && <p className="text-xs text-white/30">Nenhum modelo encontrado.</p>}
      </div>
    </div>
  );
}

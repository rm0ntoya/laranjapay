import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { listAiModelsFn } from "@/lib/api/openrouter.functions";
import { cn } from "@/lib/utils";

export function ModelPicker({ value, onChange }: { value: string; onChange: (slug: string) => void }) {
  const { data: catalog = [] } = useQuery({ queryKey: ["ai-models"], queryFn: () => listAiModelsFn() });
  const currentAuthor = useMemo(
    () => catalog.find((f) => f.models.some((m) => m.slug === value))?.authorSlug ?? catalog[0]?.authorSlug,
    [catalog, value],
  );
  const [authorSlug, setAuthorSlug] = useState<string | undefined>(currentAuthor);
  const family = catalog.find((f) => f.authorSlug === (authorSlug ?? currentAuthor));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {catalog.map((f) => {
          const hasFree = f.models.some((m) => m.free);
          const active = (authorSlug ?? currentAuthor) === f.authorSlug;
          return (
            <button
              key={f.authorSlug}
              type="button"
              onClick={() => setAuthorSlug(f.authorSlug)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                active ? "border-[#ff6a00] bg-[#ff6a00]/15 text-white" : "border-white/[0.08] text-white/60 hover:border-white/20",
              )}
            >
              {f.author}
              {hasFree && <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-400">grátis</span>}
            </button>
          );
        })}
      </div>
      <div className="space-y-1.5">
        {family?.models.map((m) => (
          <button
            key={m.slug}
            type="button"
            onClick={() => onChange(m.slug)}
            className={cn(
              "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors",
              value === m.slug ? "border-[#ff6a00] bg-[#ff6a00]/10" : "border-white/[0.08] hover:border-white/20",
            )}
          >
            <span>{m.label}</span>
            {m.free && <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-400">Grátis</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

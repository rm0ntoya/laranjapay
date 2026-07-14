import * as React from "react";

import { cn } from "@/lib/utils";
import { GlassCard } from "./GlassCard";

export interface GlassStatProps {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Ícone (ex.: um componente lucide-react já instanciado ou tipo). */
  icon?: React.ReactNode;
  /** Texto auxiliar abaixo do valor (ex.: variação, subtítulo). */
  hint?: React.ReactNode;
  className?: string;
}

/**
 * Cartão de métrica no estilo glass do painel. Equivalente cinematográfico do
 * `StatCard` do host, para as telas portadas do mock (`siteclonaddo/`).
 */
export function GlassStat({ label, value, icon, hint, className }: GlassStatProps) {
  return (
    <GlassCard className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">{label}</p>
        {icon && <span className="text-[#ff8a3d]">{icon}</span>}
      </div>
      <p className="text-2xl font-semibold tabular-nums text-white">{value}</p>
      {hint && <p className="text-[12.5px] text-white/45">{hint}</p>}
    </GlassCard>
  );
}

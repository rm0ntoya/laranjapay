import * as React from "react";

import { cn } from "@/lib/utils";

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Padding interno padrão (p-5 sm:p-6). Passe `false` para controlar o padding via className. */
  padded?: boolean;
}

/**
 * Cartão "glass" do painel cinematográfico — a linguagem visual do mock
 * (`siteclonaddo/`) trazida para o app real como componente reutilizável.
 * Fundo escuro translúcido + blur + borda sutil + cantos arredondados.
 * Serve de container base para as telas portadas; para métricas use `GlassStat`.
 */
export function GlassCard({ padded = true, className, ...props }: GlassCardProps) {
  return (
    <div
      className={cn(
        "rounded-3xl border border-white/[0.08] bg-black/40 backdrop-blur-xl",
        padded && "p-5 sm:p-6",
        className,
      )}
      {...props}
    />
  );
}

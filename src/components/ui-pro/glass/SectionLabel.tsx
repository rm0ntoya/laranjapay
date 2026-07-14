import * as React from "react";

import { cn } from "@/lib/utils";

export interface SectionLabelProps extends React.HTMLAttributes<HTMLParagraphElement> {
  children: React.ReactNode;
}

/**
 * Rótulo de seção em monospace/uppercase usado em todo o painel cinematográfico
 * (ex.: "SUA AGENDA PIX", "MARCOS DE VOLUME"). Trazido do mock para o app real.
 */
export function SectionLabel({ children, className, ...props }: SectionLabelProps) {
  return (
    <p
      className={cn(
        "font-mono text-[11px] uppercase tracking-[0.14em] text-white/40",
        className,
      )}
      {...props}
    >
      {children}
    </p>
  );
}

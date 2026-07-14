import * as React from "react";

import { cn } from "@/lib/utils";

export interface BannerProps {
  src: string;
  alt: string;
  /** Horizontal (padrão): faixa larga. Vertical: banner lateral (ex.: páginas públicas). */
  orientation?: "horizontal" | "vertical";
  /** Conteúdo sobreposto (eyebrow/título/descrição), tipicamente à esquerda. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Faixa de imagem do painel cinematográfico. `horizontal` = banner de topo de
 * tela; `vertical` = banner lateral sticky (usado nas páginas públicas de texto
 * longo). Gradiente escuro garante legibilidade do conteúdo sobreposto.
 */
export function Banner({ src, alt, orientation = "horizontal", children, className }: BannerProps) {
  const isVertical = orientation === "vertical";
  return (
    <div
      className={cn(
        "relative isolate overflow-hidden rounded-3xl border border-white/[0.08]",
        className,
      )}
    >
      <img
        src={src}
        alt={alt}
        className={cn(
          "w-full object-cover",
          isVertical ? "h-[520px] object-top" : "h-[180px] object-cover sm:h-[220px]",
        )}
      />
      <div
        className={cn(
          "pointer-events-none absolute inset-0",
          isVertical
            ? "bg-gradient-to-t from-black/60 via-transparent to-transparent"
            : "bg-gradient-to-r from-[#050505] via-[#050505]/55 to-transparent",
        )}
      />
      {children && (
        <div
          className={cn(
            "absolute inset-0 flex flex-col justify-center gap-2 px-6",
            !isVertical && "sm:max-w-md sm:px-9",
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

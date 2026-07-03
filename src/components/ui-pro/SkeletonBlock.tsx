import * as React from "react";

import { cn } from "@/lib/utils";

export interface SkeletonBlockProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Forma do placeholder. Padrão: "rect". */
  variant?: "rect" | "circle" | "line";
  width?: string | number;
  height?: string | number;
}

/**
 * Bloco base de shimmer/pulse, consistente com o `animate-pulse` já usado no
 * resto do design system (`src/components/ui/skeleton.tsx`), só que com
 * variantes prontas (retângulo, círculo, linha de texto).
 */
export function SkeletonBlock({
  variant = "rect",
  width,
  height,
  className,
  style,
  ...props
}: SkeletonBlockProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse bg-muted",
        variant === "circle" && "rounded-full",
        variant === "line" && "rounded-full",
        variant === "rect" && "rounded-xl",
        className,
      )}
      style={{
        width: width ?? (variant === "line" ? "100%" : undefined),
        height: height ?? (variant === "line" ? "0.875rem" : undefined),
        ...style,
      }}
      {...props}
    />
  );
}

export interface SkeletonTextProps {
  lines?: number;
  className?: string;
  /** Largura da última linha (efeito de parágrafo natural). Padrão: "60%". */
  lastLineWidth?: string;
}

/** Placeholder para blocos de texto (parágrafos, listas). */
export function SkeletonText({ lines = 3, className, lastLineWidth = "60%" }: SkeletonTextProps) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <SkeletonBlock key={i} variant="line" width={i === lines - 1 ? lastLineWidth : "100%"} />
      ))}
    </div>
  );
}

export interface SkeletonCardProps {
  className?: string;
  /** Mostra um avatar/ícone circular no topo. */
  withAvatar?: boolean;
}

/** Placeholder para um card no estilo `rounded-3xl border-border bg-card`. */
export function SkeletonCard({ className, withAvatar = false }: SkeletonCardProps) {
  return (
    <div className={cn("rounded-3xl border border-border bg-card p-5", className)}>
      {withAvatar && <SkeletonBlock variant="circle" width={40} height={40} className="mb-4" />}
      <SkeletonBlock variant="line" width="40%" height="0.75rem" className="mb-3" />
      <SkeletonBlock variant="line" width="70%" height="1.75rem" className="mb-4" />
      <SkeletonText lines={2} />
    </div>
  );
}

export interface SkeletonTableRowsProps {
  rows?: number;
  columns?: number;
  density?: "comfortable" | "compact";
  className?: string;
}

/** Placeholder para linhas de tabela — usado pelo `DataTable` durante `isLoading`. */
export function SkeletonTableRows({
  rows = 5,
  columns = 4,
  density = "comfortable",
  className,
}: SkeletonTableRowsProps) {
  const rowPadding = density === "compact" ? "px-3 py-2" : "px-4 py-3.5";
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border", className)}>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className={cn(
            "flex items-center gap-4 border-b border-border/60 last:border-0",
            rowPadding,
          )}
        >
          {Array.from({ length: columns }).map((_, c) => (
            <SkeletonBlock
              key={c}
              variant="line"
              className="flex-1"
              width={c === 0 ? "70%" : "100%"}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

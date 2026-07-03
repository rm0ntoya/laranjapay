import * as React from "react";

import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  /** Título da página. Aceita string ou nó (ex.: título + badge). */
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Breadcrumb opcional, renderizado acima do título (use os componentes de @/components/ui/breadcrumb). */
  breadcrumb?: React.ReactNode;
  /** Slot de ações à direita (botões, menus, filtros). */
  actions?: React.ReactNode;
  /**
   * Conteúdo extra abaixo do título/ações — largura total (ex.: SegmentedControl,
   * filtros, tabs). Fica fora do flex principal para não competir com `actions`.
   */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Cabeçalho padrão de página do dashboard. Pensado para substituir os `<h1>`
 * artesanais de cada rota — API genérica via slots (title/subtitle/actions/
 * breadcrumb/children) para caber em qualquer página.
 */
export function PageHeader({
  title,
  subtitle,
  breadcrumb,
  actions,
  children,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn("space-y-4", className)}>
      {breadcrumb && <div className="text-sm">{breadcrumb}</div>}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {children && <div>{children}</div>}
    </div>
  );
}

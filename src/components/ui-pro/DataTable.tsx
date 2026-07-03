import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SkeletonTableRows } from "./SkeletonBlock";

export interface DataTableColumn<T> {
  /** Identificador único da coluna (usado no estado de ordenação). */
  id: string;
  header: React.ReactNode;
  /** Renderiza o conteúdo da célula (desktop e card mobile). */
  cell: (row: T) => React.ReactNode;
  /**
   * Valor primitivo usado para ordenar. Se omitido, a coluna não é ordenável.
   */
  sortValue?: (row: T) => string | number | Date;
  align?: "left" | "right" | "center";
  /** Atalho: alinha à direita e aplica tabular-nums (valores monetários/numéricos). */
  monetary?: boolean;
  className?: string;
  /** Rótulo usado no card mobile, se diferente do header. */
  mobileLabel?: React.ReactNode;
  /** Omite a coluna por completo no card mobile (ex.: coluna decorativa). */
  hideOnMobile?: boolean;
}

export type SortDirection = "asc" | "desc";
export interface SortState {
  columnId: string;
  direction: SortDirection;
}

export interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  keyExtractor: (row: T) => string;
  /** Número de linhas por página. Padrão: 10. `0` desliga a paginação. */
  pageSize?: number;
  density?: "comfortable" | "compact";
  isLoading?: boolean;
  /** Quantidade de linhas de skeleton exibidas durante o carregamento. */
  loadingRows?: number;
  emptyState?: React.ReactNode;
  initialSort?: SortState;
  /** Título em destaque no card mobile (padrão: valor da primeira coluna). */
  mobileTitle?: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  className?: string;
  /** Ativa o cabeçalho sticky (requer um container com scroll vertical em volta). */
  stickyHeader?: boolean;
}

/** Compara dois valores primitivos respeitando a direção de ordenação. */
function compareValues(a: string | number | Date, b: string | number | Date): number {
  if (a instanceof Date || b instanceof Date) {
    return new Date(a).getTime() - new Date(b).getTime();
  }
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "pt-BR", { numeric: true });
}

/** Ordena as linhas de acordo com o estado de sort. Pura — usada pelo componente e testável isoladamente. */
export function sortRows<T>(rows: T[], columns: DataTableColumn<T>[], sort: SortState | null): T[] {
  if (!sort) return rows;
  const column = columns.find((c) => c.id === sort.columnId);
  if (!column?.sortValue) return rows;
  const { sortValue } = column;
  const sorted = [...rows].sort((a, b) => compareValues(sortValue(a), sortValue(b)));
  return sort.direction === "desc" ? sorted.reverse() : sorted;
}

/** Fatia as linhas para a página atual. Pura — usada pelo componente e testável isoladamente. */
export function paginateRows<T>(rows: T[], page: number, pageSize: number): T[] {
  if (pageSize <= 0) return rows;
  const start = page * pageSize;
  return rows.slice(start, start + pageSize);
}

function nextSort(current: SortState | null, columnId: string): SortState | null {
  if (!current || current.columnId !== columnId) return { columnId, direction: "asc" };
  if (current.direction === "asc") return { columnId, direction: "desc" };
  return null;
}

/**
 * Tabela de dados padrão do dashboard: header sticky, hover em linhas,
 * ordenação por coluna, paginação e densidade compacta no desktop; no mobile
 * (abaixo de `sm`) renderiza cada linha como um card empilhado.
 */
export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  pageSize = 10,
  density = "comfortable",
  isLoading = false,
  loadingRows = 5,
  emptyState,
  initialSort,
  mobileTitle,
  onRowClick,
  className,
  stickyHeader = true,
}: DataTableProps<T>) {
  const [sort, setSort] = React.useState<SortState | null>(initialSort ?? null);
  const [page, setPage] = React.useState(0);

  const sorted = React.useMemo(() => sortRows(data, columns, sort), [data, columns, sort]);
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages - 1);
  const pageData = React.useMemo(
    () => paginateRows(sorted, safePage, pageSize),
    [sorted, safePage, pageSize],
  );

  React.useEffect(() => {
    // Volta pra primeira página quando os dados ou a ordenação mudam sob os pés do usuário.
    setPage(0);
  }, [data, sort]);

  const cellPadding = density === "compact" ? "px-3 py-2" : "px-4 py-3.5";
  const headerPadding = density === "compact" ? "px-3 py-2" : "px-4 py-3";

  const handleSort = (column: DataTableColumn<T>) => {
    if (!column.sortValue) return;
    setSort((current) => nextSort(current, column.id));
  };

  if (isLoading) {
    return (
      <div className={cn("space-y-2", className)}>
        <SkeletonTableRows rows={loadingRows} columns={columns.length} density={density} />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className={className}>
        {emptyState ?? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Nenhum registro encontrado.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={cn("w-full", className)}>
      {/* Desktop / tablet: tabela tradicional */}
      <div className="hidden overflow-x-auto rounded-2xl border border-border sm:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr
              className={cn(
                "border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground",
                stickyHeader && "sticky top-0 z-10 bg-card/95 backdrop-blur",
              )}
            >
              {columns.map((column) => {
                const sortable = Boolean(column.sortValue);
                const active = sort?.columnId === column.id;
                const Icon = !active
                  ? ArrowUpDown
                  : sort?.direction === "asc"
                    ? ArrowUp
                    : ArrowDown;
                return (
                  <th
                    key={column.id}
                    scope="col"
                    className={cn(
                      headerPadding,
                      "font-medium",
                      column.monetary || column.align === "right"
                        ? "text-right"
                        : column.align === "center"
                          ? "text-center"
                          : "text-left",
                      column.className,
                    )}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(column)}
                        className={cn(
                          "inline-flex items-center gap-1 transition-colors hover:text-foreground",
                          column.monetary || column.align === "right" ? "flex-row-reverse" : "",
                          active && "text-foreground",
                        )}
                      >
                        {column.header}
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {pageData.map((row) => (
              <tr
                key={keyExtractor(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  "border-b border-border/60 last:border-0 transition-colors hover:bg-muted/40",
                  onRowClick && "cursor-pointer",
                )}
              >
                {columns.map((column) => (
                  <td
                    key={column.id}
                    className={cn(
                      cellPadding,
                      "text-foreground",
                      column.monetary && "text-right tabular-nums",
                      !column.monetary && column.align === "right" && "text-right",
                      !column.monetary && column.align === "center" && "text-center",
                      column.className,
                    )}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile: cards empilhados */}
      <div className="grid gap-3 sm:hidden">
        {pageData.map((row) => {
          const visibleColumns = columns.filter((c) => !c.hideOnMobile);
          const [titleColumn, ...restColumns] = visibleColumns;
          return (
            <div
              key={keyExtractor(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn(
                "rounded-2xl border border-border bg-card p-4 shadow-soft",
                onRowClick && "cursor-pointer active:scale-[0.99]",
              )}
            >
              {titleColumn && (
                <div className="mb-2 flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {titleColumn.mobileLabel ?? titleColumn.header}
                  </span>
                  <span className="font-semibold text-foreground">
                    {mobileTitle ? mobileTitle(row) : titleColumn.cell(row)}
                  </span>
                </div>
              )}
              <dl className="space-y-1.5">
                {restColumns.map((column) => (
                  <div key={column.id} className="flex items-center justify-between gap-3 text-sm">
                    <dt className="text-muted-foreground">{column.mobileLabel ?? column.header}</dt>
                    <dd
                      className={cn(
                        "text-right text-foreground",
                        column.monetary && "tabular-nums font-medium",
                      )}
                    >
                      {column.cell(row)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        })}
      </div>

      {pageSize > 0 && totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Página {safePage + 1} de {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={safePage === 0}
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={safePage >= totalPages - 1}
            >
              Próxima
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

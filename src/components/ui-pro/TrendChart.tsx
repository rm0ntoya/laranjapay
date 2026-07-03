import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  type TooltipProps,
  XAxis,
  YAxis,
} from "recharts";

import { cn } from "@/lib/utils";

export interface TrendChartPoint {
  /** Data do ponto — string ISO ou `Date`. */
  date: string | Date;
  value: number;
}

/** Formata um valor numérico em pt-BR (padrão: número com separador de milhar). */
export function formatTrendValue(value: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(value);
}

/** Formata uma data em pt-BR curto (ex.: "03 jul"). */
export function formatTrendDate(date: string | Date): string {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return String(date);
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }).format(d);
}

export interface TrendChartProps {
  data: TrendChartPoint[];
  /** Formata o valor no eixo Y e no tooltip. Padrão: número pt-BR. */
  valueFormatter?: (value: number) => string;
  /** Formata a data no eixo X e no tooltip. Padrão: "dd mmm" pt-BR. */
  dateFormatter?: (date: string | Date) => string;
  /** Rótulo da série mostrado no tooltip (ex.: "Receita"). */
  label?: string;
  height?: number;
  className?: string;
}

function CustomTooltip({
  active,
  payload,
  valueFormatter,
  dateFormatter,
  label,
}: TooltipProps<number, string> & {
  valueFormatter: (v: number) => string;
  dateFormatter: (d: string | Date) => string;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload as TrendChartPoint | undefined;
  if (!point) return null;

  return (
    <div className="rounded-xl border border-border bg-popover px-3 py-2 text-xs shadow-elevated">
      <p className="font-medium text-muted-foreground">{dateFormatter(point.date)}</p>
      <p className="mt-0.5 font-semibold tabular-nums text-foreground">
        {label ? `${label}: ` : ""}
        {valueFormatter(point.value)}
      </p>
    </div>
  );
}

/**
 * Gráfico de área com gradiente laranja (recharts), eixos limpos e tooltip
 * customizado em pt-BR. Pensado para tendências de receita/volume ao longo
 * do tempo.
 */
export function TrendChart({
  data,
  valueFormatter = formatTrendValue,
  dateFormatter = formatTrendDate,
  label,
  height = 260,
  className,
}: TrendChartProps) {
  const gradientId = React.useId();

  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--lp-orange)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--lp-orange)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis
            dataKey="date"
            tickFormatter={(value) => dateFormatter(value)}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={(value) => valueFormatter(value)}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            width={56}
          />
          <Tooltip
            cursor={{ stroke: "var(--lp-orange)", strokeOpacity: 0.25, strokeWidth: 1 }}
            content={
              <CustomTooltip
                valueFormatter={valueFormatter}
                dateFormatter={dateFormatter}
                label={label}
              />
            }
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="var(--lp-orange)"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            activeDot={{ r: 4, fill: "var(--lp-orange)" }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

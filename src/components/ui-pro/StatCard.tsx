import * as React from "react";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { Area, AreaChart, ResponsiveContainer } from "recharts";

import { cn } from "@/lib/utils";

export interface StatCardDelta {
  /** Ex.: "12,4%" — já formatado, o componente só adiciona a seta e a cor. */
  value: string;
  direction: "up" | "down";
}

export interface StatCardProps {
  label: string;
  /** Valor grande já formatado (ex.: "R$ 12.480,00"). */
  value: string;
  /** Texto auxiliar abaixo do valor (ex.: "vs. mês anterior"). */
  sub?: string;
  delta?: StatCardDelta;
  icon?: LucideIcon;
  /** Série numérica opcional para o sparkline (mínimo 2 pontos). */
  sparkline?: number[];
  className?: string;
}

/**
 * Card de indicador (KPI) padrão do dashboard: valor grande em tabular-nums,
 * label, delta percentual com seta colorida e sparkline opcional.
 * Usa apenas tokens semânticos — funciona em light/dark automaticamente.
 */
export function StatCard({
  label,
  value,
  sub,
  delta,
  icon: Icon,
  sparkline,
  className,
}: StatCardProps) {
  const DeltaIcon = delta?.direction === "down" ? ArrowDownRight : ArrowUpRight;
  const hasSparkline = sparkline && sparkline.length > 1;
  const sparklineData = React.useMemo(
    () => sparkline?.map((v, i) => ({ i, v })) ?? [],
    [sparkline],
  );
  const gradientId = React.useId();

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={cn("rounded-3xl border border-border bg-card p-5 shadow-soft", className)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-foreground">
            {value}
          </p>
        </div>
        {Icon && (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-lp-orange/10 text-lp-orange">
            <Icon className="h-5 w-5" />
          </span>
        )}
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="space-y-1">
          {delta && (
            <p
              className={cn(
                "inline-flex items-center gap-1 text-xs font-semibold",
                delta.direction === "down" ? "text-destructive" : "text-success",
              )}
            >
              <DeltaIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {delta.value}
            </p>
          )}
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>

        {hasSparkline && (
          <div className="h-10 w-24 shrink-0" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineData} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--lp-orange)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--lp-orange)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="v"
                  stroke="var(--lp-orange)"
                  strokeWidth={1.75}
                  fill={`url(#${gradientId})`}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </motion.div>
  );
}

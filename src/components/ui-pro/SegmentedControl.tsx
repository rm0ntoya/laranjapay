import * as React from "react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export interface SegmentedControlOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  icon?: LucideIcon;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentedControlOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "default";
  className?: string;
  "aria-label"?: string;
}

/**
 * Controle segmentado (pill/tabs) — container arredondado com o segmento
 * ativo destacado por um indicador animado (framer-motion `layoutId`).
 * Navegável por teclado seguindo o padrão WAI-ARIA de tablist (setas,
 * Home/End) com roving tabindex.
 */
export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  size = "default",
  className,
  "aria-label": ariaLabel,
}: SegmentedControlProps<T>) {
  const layoutId = React.useId();
  const refs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  const enabledOptions = options.filter((o) => !o.disabled);

  const focusAndSelect = (option: SegmentedControlOption<T>) => {
    refs.current[option.value]?.focus();
    onChange(option.value);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const currentEnabledIndex = enabledOptions.findIndex((o) => o.value === options[index].value);

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      const next = enabledOptions[(currentEnabledIndex + 1) % enabledOptions.length];
      if (next) focusAndSelect(next);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      const prev =
        enabledOptions[(currentEnabledIndex - 1 + enabledOptions.length) % enabledOptions.length];
      if (prev) focusAndSelect(prev);
    } else if (event.key === "Home") {
      event.preventDefault();
      if (enabledOptions[0]) focusAndSelect(enabledOptions[0]);
    } else if (event.key === "End") {
      event.preventDefault();
      const last = enabledOptions[enabledOptions.length - 1];
      if (last) focusAndSelect(last);
    }
  };

  const padding = size === "sm" ? "p-0.5" : "p-1";
  const itemPadding = size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full border border-border bg-muted",
        padding,
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[option.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            disabled={option.disabled}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, options.indexOf(option))}
            className={cn(
              "relative z-0 inline-flex items-center gap-1.5 rounded-full font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
              itemPadding,
              option.disabled
                ? "cursor-not-allowed opacity-40"
                : selected
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
            )}
          >
            {selected && (
              <motion.span
                layoutId={`segmented-control-${layoutId}`}
                className="absolute inset-0 -z-10 rounded-full bg-card shadow-soft"
                transition={{ type: "spring", stiffness: 500, damping: 34 }}
              />
            )}
            {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

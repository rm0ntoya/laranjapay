import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function ToggleCard({
  title,
  description,
  enabled,
  onToggle,
  children,
}: {
  title: string;
  description?: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium text-white">{title}</p>
          {description && <p className="text-sm text-white/50">{description}</p>}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => onToggle(!enabled)}
          className={cn(
            "relative h-6 w-11 shrink-0 rounded-full transition-colors",
            enabled ? "bg-gradient-brand" : "bg-white/[0.06]-foreground/30",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-soft transition-transform",
              enabled ? "translate-x-[1.375rem]" : "translate-x-0.5",
            )}
          />
        </button>
      </div>
      {enabled && children && <div className="mt-4 space-y-3">{children}</div>}
    </div>
  );
}

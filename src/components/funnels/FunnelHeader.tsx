import { Workflow, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { FunnelStatusBadge } from "@/components/funnels/shared/FunnelStatusBadge";

type FunnelStatus = "draft" | "active" | "paused" | "archived";

const STATUS_OPTIONS: { value: FunnelStatus; label: string }[] = [
  { value: "draft", label: "Rascunho" },
  { value: "active", label: "Ativo" },
  { value: "paused", label: "Pausado" },
  { value: "archived", label: "Arquivado" },
];

export function FunnelHeader({
  name,
  status,
  onStatusChange,
}: {
  name: string;
  status: string;
  onStatusChange: (s: FunnelStatus) => void;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-6">
      <div
        className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-[0.12]"
        style={{ background: "var(--gradient-brand)" }}
      />
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-lp-orange/15 text-lp-orange-light">
            <Workflow className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">{name}</h1>
            <div className="mt-1.5">
              <FunnelStatusBadge status={status} />
            </div>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-10 items-center gap-2 rounded-xl border border-border bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              Alterar status
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {STATUS_OPTIONS.map((opt) => (
              <DropdownMenuItem
                key={opt.value}
                onClick={() => onStatusChange(opt.value)}
                className={cn(
                  "cursor-pointer",
                  opt.value === status && "font-semibold text-lp-orange-light",
                )}
              >
                {opt.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

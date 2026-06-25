import { cn } from "@/lib/utils";

export type FunnelStatus = "draft" | "active" | "paused" | "archived";

const STATUS_LABEL: Record<string, string> = {
  draft: "Rascunho",
  active: "Ativo",
  paused: "Pausado",
  archived: "Arquivado",
};

export function FunnelStatusBadge({ status }: { status: string }) {
  const isActive = status === "active";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
        isActive ? "bg-success/15 text-success" : "bg-muted text-muted-foreground",
      )}
    >
      <span
        className={cn("h-1.5 w-1.5 rounded-full", isActive ? "bg-success" : "bg-muted-foreground")}
      />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

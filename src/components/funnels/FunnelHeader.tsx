import { PageHeader } from "@/components/ui/page-header";
export function FunnelHeader({
  name,
  status,
  onStatusChange,
}: {
  name: string;
  status: string;
  onStatusChange: (s: "draft" | "active" | "paused" | "archived") => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <PageHeader title={name} subtitle={`Status: ${status}`} />
      <select
        className="h-10 rounded-lg border border-border bg-background px-3 text-sm"
        value={status}
        onChange={(e) =>
          onStatusChange(e.target.value as "draft" | "active" | "paused" | "archived")
        }
      >
        <option value="draft">Rascunho</option>
        <option value="active">Ativo</option>
        <option value="paused">Pausado</option>
        <option value="archived">Arquivado</option>
      </select>
    </div>
  );
}

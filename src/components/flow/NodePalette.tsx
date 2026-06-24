import { NODE_DEFS } from "./node-defs";
import type { NodeType } from "@/domain/flow/node-schema";

export function NodePalette({ onAdd }: { onAdd: (type: NodeType) => void }) {
  return (
    <div className="w-52 shrink-0 border-r border-border bg-card p-3 space-y-2 overflow-y-auto">
      <p className="text-xs font-semibold text-muted-foreground uppercase">Nós</p>
      {Object.values(NODE_DEFS).map((d) => (
        <button
          key={d.type}
          onClick={() => onAdd(d.type)}
          className={`w-full text-left rounded-lg border-l-4 ${d.color} bg-background px-3 py-2 text-sm hover:bg-muted transition`}
        >
          {d.label}
        </button>
      ))}
    </div>
  );
}

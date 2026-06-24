import { NODE_DEFS } from "./node-defs";
import type { FlowNode } from "@/domain/flow/node-schema";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export function NodeConfigPanel({
  node,
  onChange,
  onClose,
}: {
  node: FlowNode;
  onChange: (cfg: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const def = NODE_DEFS[node.type];
  const cfg = node.config;
  function set(key: string, value: unknown) {
    onChange({ ...cfg, [key]: value });
  }

  return (
    <div className="w-80 shrink-0 border-l border-border bg-card p-4 space-y-3 overflow-y-auto">
      <div className="flex items-center justify-between">
        <p className="font-medium">{def.label}</p>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Fechar
        </Button>
      </div>
      {def.fields.map((f) => (
        <div key={f.key} className="space-y-1">
          <label className="text-xs text-muted-foreground">{f.label}</label>
          {f.kind === "textarea" ? (
            <Textarea
              value={String(cfg[f.key] ?? "")}
              onChange={(e) => set(f.key, e.target.value)}
            />
          ) : f.kind === "number" ? (
            <Input
              type="number"
              value={String(cfg[f.key] ?? "")}
              onChange={(e) => set(f.key, Number(e.target.value))}
            />
          ) : f.kind === "select" ? (
            <select
              className="h-10 w-full rounded-lg border border-border bg-background px-3"
              value={String(cfg[f.key] ?? "")}
              onChange={(e) => set(f.key, e.target.value)}
            >
              {(f.options ?? []).map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ) : f.kind === "buttons" ? (
            <Textarea
              placeholder='[{"label":"Comprar","value":"buy"}]'
              value={JSON.stringify(cfg[f.key] ?? [])}
              onChange={(e) => {
                try {
                  set(f.key, JSON.parse(e.target.value));
                } catch {
                  /* ignora JSON parcial */
                }
              }}
            />
          ) : (
            <Input value={String(cfg[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)} />
          )}
        </div>
      ))}
      {def.fields.length === 0 && (
        <p className="text-sm text-muted-foreground">Sem configuração.</p>
      )}
    </div>
  );
}

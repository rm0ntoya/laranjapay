import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
export function FunnelSaveBar({
  onSave,
  saving,
  dirty,
}: {
  onSave: () => void;
  saving: boolean;
  dirty: boolean;
}) {
  return (
    <div className="sticky top-0 z-10 -mx-1 flex items-center justify-end gap-2 bg-background/80 py-2 backdrop-blur">
      {dirty && <span className="text-xs text-amber-500">Alterações não salvas</span>}
      <Button onClick={onSave} disabled={saving || !dirty}>
        <Save className="size-4 mr-1" />
        {saving ? <Loader2 className="size-4 animate-spin" /> : "Salvar Configuração"}
      </Button>
    </div>
  );
}

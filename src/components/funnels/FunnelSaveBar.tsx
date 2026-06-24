import { Loader2, Save, CheckCircle2, AlertCircle } from "lucide-react";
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
    <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-6 py-4 shadow-soft backdrop-blur">
      {dirty ? (
        <span className="flex items-center gap-2 text-xs font-semibold text-warning">
          <AlertCircle className="h-4 w-4" />
          Alterações não salvas
        </span>
      ) : (
        <span className="flex items-center gap-2 text-xs font-semibold text-success">
          <CheckCircle2 className="h-4 w-4" />
          Tudo salvo
        </span>
      )}
      <button
        type="button"
        onClick={onSave}
        disabled={saving || !dirty}
        className="flex h-11 min-w-44 items-center justify-center gap-2 rounded-xl bg-gradient-brand px-6 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.01] disabled:pointer-events-none disabled:opacity-60"
      >
        {saving ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <>
            <Save className="h-4 w-4" />
            Salvar Configuração
          </>
        )}
      </button>
    </div>
  );
}

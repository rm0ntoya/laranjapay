import { X, MessageCircle, Headset, Clock, ArrowLeftRight } from "lucide-react";
import { gerente } from "@/lib/mock-data";

export function ManagerDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;

  const waLink = `https://wa.me/${gerente.whatsapp}?text=${encodeURIComponent(
    "Olá! Preciso de ajuda com minha conta LaranjaPay.",
  )}`;

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4">
      <div className="absolute inset-0 bg-foreground/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-elevated animate-in fade-in zoom-in-95">
        <button
          onClick={onClose}
          aria-label="Fechar"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-muted text-foreground/70 transition-colors hover:bg-muted/70 hover:text-foreground"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="text-xl font-bold text-foreground">Fale com seu gerente</h2>
        <p className="mt-1 text-sm text-muted-foreground">Entre em contato com seu gerente de contas.</p>

        <div className="mt-5 flex items-center gap-4 rounded-2xl border border-border bg-muted/40 p-4">
          <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-brand text-primary-foreground shadow-glow-mint">
            <Headset className="h-7 w-7" />
            <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-card bg-success" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-foreground">{gerente.nome}</p>
            <p className="text-sm text-muted-foreground">{gerente.cargo}</p>
            <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" /> {gerente.horario}
            </p>
          </div>
        </div>

        <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Contato</p>
        <a
          href={waLink}
          target="_blank"
          rel="noreferrer"
          className="mt-2 flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-brand px-4 py-3.5 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:-translate-y-0.5"
        >
          <MessageCircle className="h-5 w-5" /> Conversar no WhatsApp
        </a>

        <button
          onClick={onClose}
          className="mx-auto mt-4 flex items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ArrowLeftRight className="h-4 w-4" /> Trocar de gerente
        </button>
      </div>
    </div>
  );
}

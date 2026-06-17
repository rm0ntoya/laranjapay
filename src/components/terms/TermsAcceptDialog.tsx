import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import TermsPlain from "@/components/terms/TermsPlain";

interface TermsAcceptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccept: () => void;
}

export default function TermsAcceptDialog({ open, onOpenChange, onAccept }: TermsAcceptDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-border px-6 py-5">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5 text-lp-orange-light" />
            Termos e Condições Gerais de Uso
          </DialogTitle>
          <DialogDescription>
            Leia atentamente antes de continuar. Você também pode consultá-los a qualquer momento na{" "}
            <Link to="/termos" className="font-medium text-lp-orange hover:underline">
              página de termos
            </Link>
            .
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          <TermsPlain />
        </div>

        <DialogFooter className="gap-2 border-t border-border px-6 py-4 sm:gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-11 rounded-xl border border-border bg-background px-5 text-sm font-semibold text-foreground/70 transition-colors hover:text-foreground"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand px-6 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.02]"
          >
            <ShieldCheck className="h-4 w-4" />
            Li e aceito os Termos
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

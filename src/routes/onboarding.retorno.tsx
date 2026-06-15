import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, Clock, AlertTriangle } from "lucide-react";
import ultrapayLogo from "@/assets/ultrapay-logo.png";
import { BrandLoader } from "@/components/ui/brand-loader";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/onboarding/retorno")({
  head: () => ({ meta: [{ title: "Status da verificação — UltraPay" }] }),
  component: Retorno,
});

type State = "pending" | "approved" | "rejected";

function Retorno() {
  const [state, setState] = useState<State>("approved");

  const config = {
    pending: {
      icon: <BrandLoader size={48} />,
      tint: "bg-warning/20 text-warning-foreground",
      title: "Estamos analisando seus documentos",
      body: "Isso pode levar alguns minutos. Você pode continuar usando o app — avisaremos quando a verificação for concluída.",
    },
    approved: {
      icon: <CheckCircle2 className="h-8 w-8" />,
      tint: "bg-success/15 text-success",
      title: "Verificação concluída!",
      body: "Sua identidade foi confirmada. Agora você pode receber e enviar PIX livremente.",
    },
    rejected: {
      icon: <AlertTriangle className="h-8 w-8" />,
      tint: "bg-destructive/15 text-destructive",
      title: "Não foi possível verificar seus dados",
      body: "A imagem do documento estava ilegível. Tente novamente ou entre em contato com o suporte.",
    },
  }[state];

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-12">
      <div className="pointer-events-none fixed inset-0" style={{ background: "var(--gradient-hero)" }} />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-6 flex justify-center">
          <img src={ultrapayLogo} alt="UltraPay" className="h-10 w-auto" />
        </Link>
        <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-elevated">
          <span className={cn("mx-auto grid h-16 w-16 place-items-center rounded-2xl", config.tint)}>{config.icon}</span>
          <h1 className="mt-5 text-2xl font-bold text-foreground">{config.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{config.body}</p>

          <div className="mt-6 flex flex-col gap-2">
            {state === "rejected" ? (
              <>
                <button onClick={() => setState("pending")} className="flex h-12 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground">
                  Tentar novamente
                </button>
                <Link to="/app/ajuda" className="flex h-12 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">
                  Falar com o suporte
                </Link>
              </>
            ) : (
              <Link to="/app" className="flex h-12 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground">
                Ir para o início
              </Link>
            )}
          </div>
        </div>

        {/* Demo state switcher */}
        <div className="mt-4 flex justify-center gap-2">
          {(["pending", "approved", "rejected"] as State[]).map((s) => (
            <button
              key={s}
              onClick={() => setState(s)}
              className={cn(
                "flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium capitalize",
                state === s ? "border-transparent bg-foreground/10 text-foreground" : "border-border text-muted-foreground",
              )}
            >
              {s === "pending" ? <Clock className="h-3 w-3" /> : s === "approved" ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
              {s === "pending" ? "Pendente" : s === "approved" ? "Aprovado" : "Rejeitado"}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}

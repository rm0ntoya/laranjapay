import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import laranjaPayLogo from "@/assets/laranajapay-logo.png";
import { BrandLoader } from "@/components/ui/brand-loader";
import { cn } from "@/lib/utils";
import { kycStatusFn } from "@/lib/api/kyc.functions";
import { track } from "@/lib/analytics/client";

export const Route = createFileRoute("/onboarding/retorno")({
  head: () => ({ meta: [{ title: "Status da verificação — LaranjaPay" }] }),
  component: Retorno,
});

type State = "pending" | "approved" | "rejected";

function Retorno() {
  const [state, setState] = useState<State>("pending");
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      try {
        const result = await kycStatusFn();
        if (cancelled) return;
        if (result.status === "approved") {
          setState("approved");
          track({ name: "kyc_aprovado", params: { user_id: result.userId } });
          navigate({ to: "/app" });
        }
      } catch {
        // mantém o estado "pending" em caso de erro transitório
      }
    };

    poll();
    const interval = setInterval(poll, 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [navigate]);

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
          <img src={laranjaPayLogo} alt="LaranjaPay" className="h-10 w-auto" />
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
      </div>
    </main>
  );
}

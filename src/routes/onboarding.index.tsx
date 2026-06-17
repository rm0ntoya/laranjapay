import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ShieldCheck, Lock, Loader2 } from "lucide-react";
import laranjaPayLogo from "@/assets/laranajapay-logo.png";
import { startKycFn } from "@/lib/api/kyc.functions";

export const Route = createFileRoute("/onboarding/")({
  head: () => ({ meta: [{ title: "Verifique sua identidade — LaranjaPay" }] }),
  component: Onboarding,
});

function Onboarding() {
  const [loading, setLoading] = useState(false);
  const navigate = async () => {
    setLoading(true);
    try {
      const result = await startKycFn();
      if (result.alreadyApproved || !result.url) {
        window.location.href = "/onboarding/retorno";
        return;
      }
      window.location.href = result.url;
    } catch {
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-12">
      <div className="pointer-events-none fixed inset-0" style={{ background: "var(--gradient-hero)" }} />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-6 flex justify-center">
          <img src={laranjaPayLogo} alt="LaranjaPay" className="h-10 w-auto" />
        </Link>
        <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-elevated">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-glow-mint">
            <ShieldCheck className="h-8 w-8" />
          </span>
          <h1 className="mt-5 text-2xl font-bold text-foreground">Verifique sua identidade</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Para receber e enviar PIX, confirme sua identidade. Leva cerca de 2 minutos: documento + selfie. O processo é seguro e feito pelo nosso parceiro de verificação.
          </p>
          <button
            onClick={navigate}
            disabled={loading}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:opacity-70"
          >
            {loading ? (<><Loader2 className="h-4 w-4 animate-spin" /> Abrindo…</>) : "Iniciar verificação"}
          </button>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5" /> Seus dados são criptografados e usados apenas para verificação.
          </p>
        </div>
      </div>
    </main>
  );
}

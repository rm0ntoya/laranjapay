import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import PrivacyContent from "@/components/terms/PrivacyContent";
import { PRIVACY_SECTIONS } from "@/lib/privacy-data";
import laranjaPayLogo from "@/assets/laranajapay-logo.png";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Política de Privacidade — LaranjaPay" },
      {
        name: "description",
        content:
          "Política de Privacidade da LaranjaPay em conformidade com a LGPD: quais dados coletamos, finalidades, bases legais, compartilhamento, segurança e direitos do titular.",
      },
      { property: "og:title", content: "Política de Privacidade — LaranjaPay" },
      {
        property: "og:description",
        content: "Como a LaranjaPay coleta, usa, compartilha e protege seus dados pessoais, em conformidade com a LGPD.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0" style={{ background: "var(--gradient-hero)" }} />
      <div className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-lp-orange-light/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-lp-orange/10 blur-3xl" />

      <div className="relative z-10 mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="mb-8 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-foreground/60 transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Link>
          <Link to="/">
            <img src={laranjaPayLogo} alt="LaranjaPay" className="h-8 w-auto" />
          </Link>
        </div>

        <header className="mb-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-lp-orange-light/30 bg-lp-orange-light/5 px-3 py-1 text-xs font-medium text-lp-orange-light">
            <ShieldCheck className="h-3.5 w-3.5" />
            Documento legal
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Política de Privacidade
          </h1>
          <p className="mt-2 text-sm text-foreground/60">LaranjaPay — Instituição e Intermediadora de Pagamentos S.A.</p>
        </header>

        {/* Índice de tópicos */}
        <nav className="mb-10 rounded-2xl border border-border bg-card/60 p-5 backdrop-blur-xl">
          <p className="mb-3 text-sm font-semibold text-foreground">Índice de tópicos</p>
          <ol className="grid gap-2 sm:grid-cols-2">
            {PRIVACY_SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="group flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm text-foreground/70 transition-colors hover:bg-muted/50 hover:text-foreground"
                >
                  <span className="font-semibold text-lp-orange-light">{section.number}.</span>
                  <span>{section.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="rounded-2xl border border-border bg-card/60 p-5 backdrop-blur-xl sm:p-8">
          <PrivacyContent />
        </article>
      </div>
    </main>
  );
}

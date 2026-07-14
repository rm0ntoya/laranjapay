import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, FileText } from "lucide-react";
import TermsContent from "@/components/terms/TermsContent";
import { TERMS_SECTIONS } from "@/lib/terms-data";
import { Banner } from "@/components/ui-pro/glass";
import laranjaPayLogo from "@/assets/laranajapay-logo.png";

export const Route = createFileRoute("/termos")({
  head: () => ({
    meta: [
      { title: "Termos e Condições Gerais de Uso — LaranjaPay" },
      {
        name: "description",
        content:
          "Leia na íntegra os Termos e Condições Gerais de Uso da LaranjaPay, organizados por tópicos: serviços, KYC, PLD/FT, antifraude, segurança, tarifas e mais.",
      },
      { property: "og:title", content: "Termos e Condições Gerais de Uso — LaranjaPay" },
      {
        property: "og:description",
        content: "Termos e Condições Gerais de Uso da LaranjaPay, organizados por tópicos.",
      },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <main className="lp-cinematic dark relative min-h-screen overflow-hidden bg-[#050505] text-white">
      <div className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-[#ff6a00]/10 blur-[120px]" />
      <div className="pointer-events-none absolute -right-32 top-1/3 h-96 w-96 rounded-full bg-[#ff8a3d]/10 blur-[120px]" />

      <div className="relative z-10 mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-white/50 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Link>
          <Link to="/">
            <img src={laranjaPayLogo} alt="LaranjaPay" className="h-8 w-auto" />
          </Link>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
          <div className="min-w-0">
            <header className="mb-8">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#ff8a3d]/25 bg-[#ff8a3d]/[0.06] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#ff8a3d]">
                <FileText className="h-3.5 w-3.5" />
                Documento legal
              </div>
              <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                Termos e Condições Gerais de Uso
              </h1>
              <p className="mt-2.5 text-[14.5px] text-white/50">
                LaranjaPay — Instituição e Intermediadora de Pagamentos S.A.
              </p>
            </header>

            {/* Índice de tópicos */}
            <nav className="mb-8 rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl sm:p-6">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
                Índice de tópicos
              </p>
              <ol className="grid gap-2 sm:grid-cols-2">
                {TERMS_SECTIONS.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="group flex items-start gap-2 rounded-lg px-2 py-1.5 text-[13.5px] text-white/65 transition-colors hover:bg-white/[0.04] hover:text-white"
                    >
                      <span className="font-mono font-semibold text-[#ff8a3d]">{section.number}.</span>
                      <span>{section.title}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <article className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl sm:p-8">
              <TermsContent />
            </article>
          </div>

          <aside className="hidden lg:block">
            <div className="sticky top-12">
              <Banner
                orientation="vertical"
                src="/images/fluxos-banner.png"
                alt="Ilustração editorial em tons de laranja da LaranjaPay"
              />
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

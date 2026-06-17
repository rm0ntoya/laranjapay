import { TERMS_SECTIONS, TERMS_INTRO, TERMS_FINAL_DECLARATION, TERMS_LAST_UPDATED } from "@/lib/terms-data";

interface TermsContentProps {
  showIntro?: boolean;
  className?: string;
}

export default function TermsContent({ showIntro = true, className }: TermsContentProps) {
  return (
    <div className={className}>
      {showIntro && (
        <div className="mb-8 space-y-3">
          <p className="text-xs font-medium uppercase tracking-wider text-lp-orange-light">
            Última atualização: {TERMS_LAST_UPDATED}
          </p>
          {TERMS_INTRO.map((p, i) => (
            <p
              key={i}
              className={
                i === 2
                  ? "rounded-xl border border-lp-orange-light/30 bg-lp-orange-light/5 p-4 text-sm font-medium text-foreground"
                  : "text-sm leading-relaxed text-foreground/70"
              }
            >
              {p}
            </p>
          ))}
        </div>
      )}

      <div className="space-y-8">
        {TERMS_SECTIONS.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-24">
            <h2 className="mb-3 flex items-start gap-2 text-base font-bold text-foreground sm:text-lg">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-brand text-sm font-bold text-primary-foreground">
                {section.number}
              </span>
              <span className="pt-0.5">{section.title}</span>
            </h2>

            {section.intro && (
              <p className="mb-4 ml-9 text-sm italic leading-relaxed text-foreground/60">
                {section.intro}
              </p>
            )}

            <div className="ml-9 space-y-4">
              {section.clauses.map((clause) => (
                <div key={clause.id}>
                  {clause.heading && (
                    <h3 className="mb-1 text-sm font-semibold text-foreground">{clause.heading}</h3>
                  )}
                  {clause.text && (
                    <p className="text-sm leading-relaxed text-foreground/70">{clause.text}</p>
                  )}
                  {clause.list && (
                    <ul className="mt-2 space-y-2">
                      {clause.list.map((item, i) => (
                        <li key={i} className="flex gap-2 text-sm leading-relaxed text-foreground/70">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lp-orange-light" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-8 rounded-xl border border-border bg-muted/40 p-4">
        <p className="text-sm font-medium leading-relaxed text-foreground/80">{TERMS_FINAL_DECLARATION}</p>
      </div>
    </div>
  );
}

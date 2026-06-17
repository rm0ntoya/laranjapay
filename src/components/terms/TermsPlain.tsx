import { TERMS_SECTIONS, TERMS_INTRO, TERMS_FINAL_DECLARATION, TERMS_LAST_UPDATED } from "@/lib/terms-data";

interface TermsPlainProps {
  className?: string;
}

/**
 * Renders the full Terms as continuous, scrollable text (no topic index,
 * no numbered badges) — just the complete document top to bottom.
 */
export default function TermsPlain({ className }: TermsPlainProps) {
  return (
    <div className={className}>
      <p className="mb-4 text-xs font-medium uppercase tracking-wider text-lp-orange-light">
        Última atualização: {TERMS_LAST_UPDATED}
      </p>

      <div className="space-y-3">
        {TERMS_INTRO.map((p, i) => (
          <p key={`intro-${i}`} className="text-sm leading-relaxed text-foreground/75">
            {p}
          </p>
        ))}

        {TERMS_SECTIONS.map((section) => (
          <div key={section.id} className="space-y-3 pt-3">
            <p className="text-sm font-bold text-foreground">
              {section.number}. {section.title}
            </p>
            {section.intro && (
              <p className="text-sm italic leading-relaxed text-foreground/65">{section.intro}</p>
            )}
            {section.clauses.map((clause) => (
              <div key={clause.id} className="space-y-1.5">
                {clause.text && (
                  <p className="text-sm leading-relaxed text-foreground/75">
                    {clause.heading ? <span className="font-semibold text-foreground">{clause.heading} </span> : null}
                    {clause.text}
                  </p>
                )}
                {clause.list && (
                  <ul className="space-y-1.5 pl-1">
                    {clause.list.map((item, i) => (
                      <li key={i} className="flex gap-2 text-sm leading-relaxed text-foreground/75">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lp-orange-light" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        ))}

        <p className="pt-3 text-sm font-medium leading-relaxed text-foreground/80">
          {TERMS_FINAL_DECLARATION}
        </p>
      </div>
    </div>
  );
}

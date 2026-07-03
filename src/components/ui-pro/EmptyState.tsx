import * as React from "react";

import { cn } from "@/lib/utils";

export type EmptyStateVariant = "default" | "search" | "inbox";

/**
 * Três ilustrações SVG originais e abstratas (não são personagens estilo
 * undraw): formas geométricas + laranja da marca em camadas translúcidas.
 * "default" = pilha de documentos vazia, "search" = lupa sobre grade pontilhada,
 * "inbox" = bandeja/tray com envelope.
 */
function DefaultIllustration() {
  return (
    <svg viewBox="0 0 160 120" className="h-28 w-36" role="presentation" aria-hidden="true">
      <ellipse cx="80" cy="102" rx="52" ry="8" fill="var(--lp-orange)" opacity="0.08" />
      <circle cx="80" cy="52" r="44" fill="var(--lp-orange)" opacity="0.06" />
      <rect
        x="40"
        y="34"
        width="60"
        height="52"
        rx="8"
        fill="var(--lp-orange-soft)"
        opacity="0.5"
        transform="rotate(-6 70 60)"
      />
      <rect
        x="52"
        y="28"
        width="60"
        height="66"
        rx="8"
        fill="var(--card)"
        stroke="var(--lp-orange)"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <line
        x1="64"
        y1="44"
        x2="100"
        y2="44"
        stroke="var(--lp-orange)"
        strokeOpacity="0.45"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <line
        x1="64"
        y1="54"
        x2="100"
        y2="54"
        stroke="var(--lp-orange)"
        strokeOpacity="0.28"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <line
        x1="64"
        y1="64"
        x2="88"
        y2="64"
        stroke="var(--lp-orange)"
        strokeOpacity="0.28"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="112" cy="78" r="14" fill="var(--lp-orange)" />
      <path
        d="M106 78l4 4 8-8"
        stroke="var(--card)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

function SearchIllustration() {
  return (
    <svg viewBox="0 0 160 120" className="h-28 w-36" role="presentation" aria-hidden="true">
      <circle cx="80" cy="58" r="46" fill="var(--lp-orange)" opacity="0.06" />
      {[0, 1, 2].map((row) =>
        [0, 1, 2].map((col) => (
          <circle
            key={`${row}-${col}`}
            cx={54 + col * 18}
            cy={40 + row * 18}
            r="2.5"
            fill="var(--lp-orange)"
            opacity={0.18 + (row + col) * 0.05}
          />
        )),
      )}
      <circle cx="76" cy="66" r="26" fill="var(--card)" stroke="var(--lp-orange)" strokeWidth="3" />
      <circle cx="76" cy="66" r="26" fill="var(--lp-orange-soft)" opacity="0.35" />
      <line
        x1="95"
        y1="85"
        x2="114"
        y2="104"
        stroke="var(--lp-orange)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <line
        x1="95"
        y1="85"
        x2="114"
        y2="104"
        stroke="var(--lp-orange-deep)"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.4"
      />
    </svg>
  );
}

function InboxIllustration() {
  return (
    <svg viewBox="0 0 160 120" className="h-28 w-36" role="presentation" aria-hidden="true">
      <ellipse cx="80" cy="100" rx="50" ry="7" fill="var(--lp-orange)" opacity="0.08" />
      <path
        d="M34 46h92l-10 40a10 10 0 01-9.7 7.6H53.7A10 10 0 0144 86l-10-40z"
        fill="var(--card)"
        stroke="var(--lp-orange)"
        strokeWidth="1.5"
        strokeOpacity="0.4"
      />
      <path d="M34 46h92l-6 22H40l-6-22z" fill="var(--lp-orange-soft)" opacity="0.55" />
      <path
        d="M60 46l6 16h28l6-16"
        stroke="var(--lp-orange)"
        strokeWidth="1.5"
        strokeOpacity="0.4"
        fill="none"
      />
      <rect
        x="58"
        y="16"
        width="44"
        height="30"
        rx="4"
        fill="var(--card)"
        stroke="var(--lp-orange)"
        strokeWidth="1.5"
        strokeOpacity="0.5"
      />
      <path
        d="M58 20l22 16 22-16"
        stroke="var(--lp-orange)"
        strokeWidth="1.5"
        strokeOpacity="0.6"
        fill="none"
        strokeLinejoin="round"
      />
      <circle cx="120" cy="30" r="7" fill="var(--lp-orange)" />
      <text x="120" y="33.5" textAnchor="middle" fontSize="9" fill="var(--card)" fontWeight="700">
        0
      </text>
    </svg>
  );
}

const ILLUSTRATIONS: Record<EmptyStateVariant, React.ComponentType> = {
  default: DefaultIllustration,
  search: SearchIllustration,
  inbox: InboxIllustration,
};

export interface EmptyStateProps {
  variant?: EmptyStateVariant;
  title: string;
  description?: string;
  /** Slot de CTA (geralmente um `<Button>`). */
  action?: React.ReactNode;
  className?: string;
}

/**
 * Estado vazio padrão do dashboard: ilustração SVG própria (3 variações na
 * laranja da marca), título, texto e CTA opcional.
 */
export function EmptyState({
  variant = "default",
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  const Illustration = ILLUSTRATIONS[variant];
  return (
    <div
      className={cn(
        "grid place-items-center gap-4 rounded-3xl border border-dashed border-border bg-card/50 px-6 py-14 text-center",
        className,
      )}
    >
      <Illustration />
      <div className="space-y-1.5">
        <p className="text-base font-semibold text-foreground">{title}</p>
        {description && (
          <p className="mx-auto max-w-sm text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

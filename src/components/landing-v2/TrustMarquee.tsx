"use client";

import { useReducedMotion } from "framer-motion";
import {
  Send, MessageCircle, Code2, Webhook, Zap, Link2, Banknote,
} from "lucide-react";

const ITEMS = [
  { icon: Send, label: "Telegram Bots" },
  { icon: MessageCircle, label: "WhatsApp" },
  { icon: Code2, label: "API REST" },
  { icon: Webhook, label: "Webhooks HMAC" },
  { icon: Zap, label: "PIX instantâneo" },
  { icon: Link2, label: "Links de pagamento" },
  { icon: Banknote, label: "Saque automático" },
];

export function TrustMarquee() {
  const reduce = useReducedMotion();
  const row = (hidden: boolean) => (
    <ul
      aria-hidden={hidden}
      className="flex shrink-0 items-center gap-10 pr-10"
    >
      {ITEMS.map(({ icon: Icon, label }) => (
        <li key={label} className="flex items-center gap-2.5 whitespace-nowrap text-sm text-[var(--lp2-text-muted)]">
          <Icon className="h-4 w-4 text-[var(--lp2-orange)]" strokeWidth={1.5} />
          {label}
        </li>
      ))}
    </ul>
  );

  return (
    <section aria-label="Capacidades da plataforma" className="border-y border-[var(--lp2-border)] bg-[var(--lp2-bg-elevated)] py-5">
      <div
        className="group mx-auto flex max-w-6xl overflow-hidden"
        style={{
          maskImage: "linear-gradient(90deg, transparent, black 12%, black 88%, transparent)",
          WebkitMaskImage: "linear-gradient(90deg, transparent, black 12%, black 88%, transparent)",
        }}
      >
        <div
          className="flex"
          style={
            reduce
              ? undefined
              : { animation: "lp2-marquee 40s linear infinite" }
          }
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.animationPlayState = "paused"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.animationPlayState = "running"; }}
        >
          {row(false)}
          {row(true)}
        </div>
      </div>
    </section>
  );
}

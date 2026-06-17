"use client";

import * as React from "react";
import { Instagram, Twitter, Github, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
}

const SOCIALS = [
  { icon: Instagram, delay: "400ms", href: "#" },
  { icon: Twitter, delay: "600ms", href: "#" },
  { icon: Github, delay: "800ms", href: "#" },
];

const CIRCLES = [
  { size: 180, delay: "0s" },
  { size: 180, delay: "0.9s" },
  { size: 180, delay: "1.8s" },
  { size: 180, delay: "2.6s" },
];


const GlassCard = React.forwardRef<HTMLDivElement, GlassCardProps>(
  (
    {
      className,
      title = "LaranjaPay",
      subtitle = "Receba, envie e escale seus pagamentos PIX com uma plataforma feita para crescer junto com você.",
      ctaLabel = "Ver mais",
      ...props
    },
    ref
  ) => {
    return (
      <div
        ref={ref}
        className={cn(
          "group relative h-[420px] w-[320px] overflow-hidden rounded-[2rem] border border-border bg-card/70 p-7 shadow-elevated backdrop-blur-xl",
          className
        )}
        {...props}
      >
        {/* Brand glow */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-lp-orange-light/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-lp-orange/15 blur-3xl" />

        <div className="relative flex h-full flex-col">
          {/* Header */}
          <div>
            <h3 className="text-2xl font-bold tracking-tight text-foreground">
              {title.split("Pay")[0]}
              <span className="text-gradient-brand">Pay</span>
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {subtitle}
            </p>
          </div>

          {/* Socials + CTA */}
          <div className="mt-6 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {SOCIALS.map(({ icon: Icon, delay, href }, i) => (
                <a
                  key={i}
                  href={href}
                  style={{ transitionDelay: delay }}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-background/60 text-muted-foreground transition-all duration-300 hover:-translate-y-1 hover:border-lp-orange-light/50 hover:text-lp-orange"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
            <button className="inline-flex items-center gap-1 text-sm font-semibold text-lp-orange transition-colors hover:text-foreground">
              {ctaLabel}
              <ChevronDown className="h-4 w-4 transition-transform group-hover:translate-y-0.5" />
            </button>
          </div>

          {/* Radar ripple rings emitting from the center logo */}
          <div className="relative mt-auto flex h-44 items-center justify-center">
            {CIRCLES.map((c, i) => (
              <div
                key={i}
                className="absolute rounded-full border-2 border-lp-orange-light/40 animate-ultra-ripple"
                style={{
                  width: `${c.size}px`,
                  height: `${c.size}px`,
                  animationDelay: c.delay,
                }}
              />
            ))}
            <div className="absolute grid h-16 w-16 animate-ultra-float place-items-center rounded-full bg-gradient-brand text-primary-foreground shadow-glow-mint">
              <span className="text-xl font-bold">U</span>
            </div>
          </div>

        </div>
      </div>
    );
  }
);

GlassCard.displayName = "GlassCard";

export default GlassCard;

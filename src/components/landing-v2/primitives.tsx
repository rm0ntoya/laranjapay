"use client";

import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Reveal } from "./Reveal";

/** Label uppercase com dot laranja — o "eyebrow" padrão das seções. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[var(--lp2-orange-vivid)]" />
      {children}
    </span>
  );
}

/** Palavra-chave laranja da headline (1 por headline, nunca 2). */
export function Accent({ children }: { children: ReactNode }) {
  return (
    <span
      className="bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] bg-clip-text text-transparent"
      style={{ WebkitBoxDecorationBreak: "clone", boxDecorationBreak: "clone" }}
    >
      {children}
    </span>
  );
}

interface SectionHeaderProps {
  eyebrow: string;
  title: ReactNode;
  sub?: string;
  align?: "left" | "center";
  id: string;
}

export function SectionHeader({ eyebrow, title, sub, align = "left", id }: SectionHeaderProps) {
  return (
    <div className={`mb-12 md:mb-16 ${align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}`}>
      <Reveal>
        <Eyebrow>{eyebrow}</Eyebrow>
      </Reveal>
      <Reveal delay={0.08}>
        <h2
          id={id}
          className="font-sora mt-4 text-3xl font-bold leading-[1.1] tracking-[-0.02em] text-[var(--lp2-text)] md:text-5xl"
          style={{ textWrap: "balance" }}
        >
          {title}
        </h2>
      </Reveal>
      {sub && (
        <Reveal delay={0.16}>
          <p className="mt-4 text-[1.0625rem] leading-relaxed text-[var(--lp2-text-muted)]" style={{ textWrap: "pretty" }}>
            {sub}
          </p>
        </Reveal>
      )}
    </div>
  );
}

export function GlassCard({
  children,
  className = "",
  accent = false,
}: {
  children: ReactNode;
  className?: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`lp2-glass rounded-2xl ${className}`}
      style={accent ? { borderColor: "var(--lp2-border-accent)" } : undefined}
    >
      {children}
    </div>
  );
}

const CTA_SIZES = { md: "px-6 py-3 text-sm", lg: "px-8 py-4 text-base" } as const;

export function CtaButton({
  to,
  href,
  children,
  size = "md",
}: {
  to?: string;
  href?: string;
  children: ReactNode;
  size?: keyof typeof CTA_SIZES;
}) {
  const cls = `lp2-focus inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#FF6A00] to-[#FF8A1F] font-semibold text-white transition-transform duration-150 hover:scale-[1.02] active:scale-[0.96] ${CTA_SIZES[size]}`;
  if (to) return <Link to={to} className={cls}>{children}</Link>;
  return <a href={href} className={cls}>{children}</a>;
}

export function GhostButton({
  to,
  href,
  children,
}: {
  to?: string;
  href?: string;
  children: ReactNode;
}) {
  const cls =
    "lp2-focus inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--lp2-border)] px-6 py-3 text-sm font-semibold text-[var(--lp2-text)] transition-[color,background-color,transform] duration-150 hover:bg-[var(--lp2-surface)] active:scale-[0.96]";
  if (to) return <Link to={to} className={cls}>{children}</Link>;
  return <a href={href} className={cls}>{children}</a>;
}

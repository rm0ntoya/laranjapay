"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

export { useReducedMotion } from "framer-motion";

export const EASE = [0.22, 1, 0.36, 1] as const;

/** Spring de crossfade de ícones (Copy→Check, sol/lua, olho aberto/fechado etc.) — duration 0.3,
 * sem bounce. Fonte única: era duplicado idêntico em 5 arquivos (landing-v2 e dashboard-v2). */
export const SPRING = { type: "spring", duration: 0.3, bounce: 0 } as const;

interface RevealProps {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "li" | "span";
}

/** Fade + rise + deblur, roda 1x quando entra no viewport. */
export function Reveal({ children, delay = 0, className, as = "div" }: RevealProps) {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  return (
    <Tag
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, filter: "blur(6px)" }}
      whileInView={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: reduce ? 0.2 : 0.6, delay, ease: EASE }}
      className={className}
    >
      {children}
    </Tag>
  );
}

/** Wrapper que aplica stagger nos filhos <RevealItem>. */
export function RevealGroup({
  children,
  stagger = 0.07,
  className,
}: {
  children: ReactNode;
  stagger?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-80px" }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: stagger } } }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function RevealItem({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      variants={{
        hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 24, filter: "blur(6px)" },
        show: reduce
          ? { opacity: 1, transition: { duration: 0.2 } }
          : { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.6, ease: EASE } },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

"use client";

import { useEffect, useRef, useState, type ReactNode, type ElementType } from "react";

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: ElementType;
}

export function Reveal({ children, className = "", delay = 0, as }: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const Tag: ElementType = as ?? "div";

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    // Sem IntersectionObserver ou com motion reduzido: mostra direto (nunca esconde conteúdo).
    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      setVisible(true);
      return;
    }

    // IntersectionObserver revela ao entrar na viewport — funciona com scroll no window
    // OU em qualquer container de scroll, e cobre o conteúdo já visível no mount.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setVisible(true);
            io.disconnect();
            break;
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.01 },
    );
    io.observe(node);

    // Rede de segurança: se por qualquer motivo o IO não disparar (timing de
    // hidratação, layout tardio), revela mesmo assim — conteúdo nunca fica preso
    // em opacity-0.
    const fallback = setTimeout(() => setVisible(true), 1500);

    return () => {
      io.disconnect();
      clearTimeout(fallback);
    };
  }, []);


  return (
    <Tag
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out ${
        visible ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"
      } ${className}`}
    >
      {children}
    </Tag>
  );
}

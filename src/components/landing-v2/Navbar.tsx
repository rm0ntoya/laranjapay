"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { Menu, Moon, Sun, X, ArrowRight } from "lucide-react";
import { useTheme } from "@/hooks/use-theme";
import { CtaButton } from "./primitives";
import { SPRING } from "./Reveal";
import logoDarkBg from "@/assets/laranajapay-logo.png";
import logoLightBg from "@/assets/laranajapay-logo-dark.png";
import logoIcon from "@/assets/laranajapay-icon.png";

const LINKS = [
  { href: "#recursos", label: "Recursos" },
  { href: "#produto", label: "Produto" },
  { href: "#api", label: "API" },
  { href: "#seguranca", label: "Segurança" },
  { href: "#faq", label: "FAQ" },
];

function ThemeToggle({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  return (
    <button
      onClick={toggle}
      aria-label="Alternar tema"
      className="lp2-focus relative grid h-11 w-11 cursor-pointer place-items-center rounded-full border border-[var(--lp2-border)] text-[var(--lp2-text-muted)] transition-[color,transform] duration-150 hover:text-[var(--lp2-text)] active:scale-[0.96]"
    >
      <motion.span
        className="absolute"
        animate={dark ? { opacity: 1, scale: 1, filter: "blur(0px)" } : { opacity: 0, scale: 0.25, filter: "blur(4px)" }}
        transition={SPRING}
      >
        <Sun className="h-5 w-5" strokeWidth={1.5} />
      </motion.span>
      <motion.span
        className="absolute"
        animate={dark ? { opacity: 0, scale: 0.25, filter: "blur(4px)" } : { opacity: 1, scale: 1, filter: "blur(0px)" }}
        transition={SPRING}
      >
        <Moon className="h-5 w-5" strokeWidth={1.5} />
      </motion.span>
    </button>
  );
}

function NavLink({ href, label, onClick }: { href: string; label: string; onClick?: () => void }) {
  return (
    <a
      href={href}
      onClick={onClick}
      className="lp2-focus group relative px-1 py-2 text-sm font-medium text-[var(--lp2-text-muted)] transition-colors duration-150 hover:text-[var(--lp2-text)]"
    >
      {label}
      <span
        aria-hidden
        className="absolute inset-x-1 bottom-0.5 h-px origin-left scale-x-0 bg-[var(--lp2-orange)] transition-transform duration-200 group-hover:scale-x-100"
      />
    </a>
  );
}

export function Navbar() {
  const { dark, toggle } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className="fixed inset-x-0 top-0 z-50"
      style={{
        backgroundColor: scrolled ? "color-mix(in srgb, var(--lp2-bg) 70%, transparent)" : "transparent",
        backdropFilter: scrolled ? "blur(16px)" : "none",
        WebkitBackdropFilter: scrolled ? "blur(16px)" : "none",
        borderBottom: `1px solid ${scrolled ? "var(--lp2-border)" : "transparent"}`,
        transitionProperty: "background-color, border-color",
        transitionDuration: "300ms",
      }}
    >
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 md:px-8">
        <a href="#top" className="lp2-focus flex items-center" aria-label="LaranjaPay — início">
          <img src={dark ? logoLightBg : logoDarkBg} alt="LaranjaPay" className="hidden h-10 w-auto md:block" loading="eager" />
          <img src={logoIcon} alt="LaranjaPay" className="h-9 w-auto md:hidden" loading="eager" />
        </a>

        <div className="hidden items-center gap-5 md:flex">
          {LINKS.map((l) => <NavLink key={l.href} {...l} />)}
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <ThemeToggle dark={dark} toggle={toggle} />
          <Link to="/auth" className="lp2-focus px-2 py-2 text-sm font-medium text-[var(--lp2-text-muted)] transition-colors duration-150 hover:text-[var(--lp2-text)]">
            Entrar
          </Link>
          <CtaButton to="/auth">Criar conta <ArrowRight className="h-4 w-4" strokeWidth={1.5} /></CtaButton>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle dark={dark} toggle={toggle} />
          <button
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Fechar menu" : "Abrir menu"}
            aria-expanded={open}
            className="lp2-focus grid h-11 w-11 cursor-pointer place-items-center rounded-xl border border-[var(--lp2-border)] text-[var(--lp2-text)] active:scale-[0.96] transition-transform duration-150"
          >
            {open ? <X className="h-5 w-5" strokeWidth={1.5} /> : <Menu className="h-5 w-5" strokeWidth={1.5} />}
          </button>
        </div>
      </nav>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="lp2-glass mx-3 rounded-2xl px-4 py-4 md:hidden"
          >
            <div className="flex flex-col">
              {LINKS.map((l, i) => (
                <motion.div
                  key={l.href}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04, duration: 0.3 }}
                >
                  <a
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="lp2-focus block rounded-xl px-3 py-3 text-sm font-medium text-[var(--lp2-text)]"
                  >
                    {l.label}
                  </a>
                </motion.div>
              ))}
              <div className="mt-3 border-t border-[var(--lp2-border)] pt-3">
                <CtaButton to="/auth" size="md">Criar conta grátis</CtaButton>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

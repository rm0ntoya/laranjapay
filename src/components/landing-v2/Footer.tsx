"use client";

import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import logoDarkBg from "@/assets/laranajapay-logo.png";
import logoLightBg from "@/assets/laranajapay-logo-dark.png";
import laranjaIcon from "@/assets/laranajapay-icon.png";

function useLiveDarkMode() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));

    const observer = new MutationObserver(() => {
      setDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    return () => observer.disconnect();
  }, []);

  return dark;
}

const COLS = [
  {
    title: "Produto",
    links: [
      { label: "Recursos", href: "#recursos" },
      { label: "API", href: "#api" },
      { label: "Taxas", href: "#taxas" },
      { label: "Segurança", href: "#seguranca" },
    ],
  },
  {
    title: "Empresa",
    links: [
      { label: "Documentação", to: "/docs" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Termos de uso", to: "/termos" },
      { label: "Privacidade", to: "/privacidade" },
    ],
  },
];

export function Footer() {
  const dark = useLiveDarkMode();
  const linkCls =
    "lp2-focus inline-flex min-h-[36px] items-center text-sm text-[var(--lp2-text-muted)] transition-colors duration-150 hover:text-[var(--lp2-text)]";

  return (
    <footer className="border-t border-[var(--lp2-border)] bg-[var(--lp2-bg)]">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-10 px-5 py-14 md:grid-cols-4 md:px-8">
        <div className="col-span-2 md:col-span-1">
          <img src={dark ? logoLightBg : logoDarkBg} alt="LaranjaPay" className="h-9 w-auto" loading="lazy" />
          <p className="mt-3 max-w-[220px] text-sm text-[var(--lp2-text-muted)]" style={{ textWrap: "pretty" }}>
            Gateway de pagamentos PIX com taxa única.
          </p>
        </div>
        {COLS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <p className="mb-3 text-xs font-medium uppercase tracking-[0.08em] text-[var(--lp2-text-faint)]">{col.title}</p>
            <ul className="flex flex-col gap-1">
              {col.links.map((l) => (
                <li key={l.label}>
                  {"to" in l && l.to
                    ? <Link to={l.to} className={linkCls}>{l.label}</Link>
                    : <a href={(l as { href: string }).href} className={linkCls}>{l.label}</a>}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-[var(--lp2-border)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 md:px-8">
          <p className="text-xs text-[var(--lp2-text-faint)]">© 2026 LaranjaPay. Todos os direitos reservados.</p>
          <img src={laranjaIcon} alt="" aria-hidden className="h-5 w-auto opacity-40" loading="lazy" />
        </div>
      </div>
    </footer>
  );
}

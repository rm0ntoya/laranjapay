"use client";

import { useEffect, useState, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { useTheme } from "@/hooks/use-theme";
import {
  ArrowRight,
  QrCode,
  Send,
  ReceiptText,
  BarChart3,
  Code2,
  ShieldCheck,
  Users,
  Lock,
  Webhook,
  KeyRound,
  Fingerprint,
  Zap,
  CheckCircle2,
  Wallet,
  Menu,
  X,
  LayoutGrid,
  Workflow,
  Sun,
  Moon,
} from "lucide-react";
import { Component as Globe } from "@/components/ui/interactive-globe";
import FeatureSections from "@/components/ui/feature-sections";
import { NavBar as TubelightNav } from "@/components/ui/tubelight-navbar";
import GlassCard from "@/components/ui/glass-card";
import { PaymentPhoneMockup } from "./PaymentPhoneMockup";
import { Reveal } from "./Reveal";
import laranjaPayLogo from "@/assets/laranajapay-logo.png";

/* ----------------------------- Navbar ----------------------------- */

function Logo() {
  return (
    <a href="#top" className="flex items-center gap-2.5">
      <img
        src={laranjaPayLogo}
        alt="LaranjaPay"
        className="h-12 w-auto"
        loading="eager"
      />
    </a>
  );
}

const NAV_LINKS = [
  { href: "#recursos", label: "Recursos" },
  { href: "#como-funciona", label: "Como funciona" },
  { href: "#api", label: "API" },
  { href: "#seguranca", label: "Segurança" },
];

const NAV_ITEMS = [
  { name: "Recursos", url: "#recursos", icon: LayoutGrid },
  { name: "Fluxo", url: "#como-funciona", icon: Workflow },
  { name: "API", url: "#api", icon: Code2 },
  { name: "Segurança", url: "#seguranca", icon: ShieldCheck },
];

function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      aria-label="Alternar tema"
      className="grid h-10 w-10 place-items-center rounded-full border border-border text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
    >
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled ? "border-b border-border/70 bg-background/80 backdrop-blur-xl" : "bg-transparent"
      }`}
    >
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
        <Logo />
        <div className="hidden md:block">
          <TubelightNav items={NAV_ITEMS} />
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <ThemeToggle />
          <Link
            to="/auth"
            className="text-sm font-medium text-foreground/80 transition-colors hover:text-foreground"
          >
            Entrar
          </Link>
          <Link
            to="/auth"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.03]"
          >
            Criar conta <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            className="grid h-10 w-10 place-items-center rounded-lg border border-border text-foreground"
            onClick={() => setOpen((v) => !v)}
            aria-label="Menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

      </nav>
      {open && (
        <div className="border-t border-border bg-background/95 px-5 py-4 backdrop-blur-xl md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
              >
                {l.label}
              </a>
            ))}
            <Link
              to="/auth"
              onClick={() => setOpen(false)}
              className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground"
            >
              Criar conta grátis
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

/* ----------------------------- Hero ----------------------------- */

function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-gradient-hero pt-32 pb-20 md:pt-40">
      <div className="pointer-events-none absolute -right-24 top-24 h-72 w-72 rounded-full bg-lp-orange-light/20 blur-3xl" />
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3.5 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-lp-orange-light" />
              Gateway de pagamentos PIX
            </span>
          </Reveal>
          <Reveal delay={80}>
            <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              Receba e envie <span className="text-gradient-brand">PIX</span> com taxa única e
              liquidação instantânea.
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              Carteira custodial, cobrança com QR Code, saques protegidos por chave de segurança e
              uma API de revenda pronta para integrar. Tudo em um painel claro e simples.
            </p>
          </Reveal>
          <Reveal delay={240}>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href="#cta"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-brand px-7 py-3.5 text-base font-semibold text-primary-foreground shadow-elevated transition-transform hover:scale-[1.03]"
              >
                Começar agora <ArrowRight className="h-5 w-5" />
              </a>
              <a
                href="#como-funciona"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card px-7 py-3.5 text-base font-semibold text-foreground transition-colors hover:bg-muted"
              >
                Ver como funciona
              </a>
            </div>
          </Reveal>
          <Reveal delay={320}>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-3 text-sm text-muted-foreground">
              {["KYC com selfie e liveness", "Sem mensalidade", "Liquidação na hora"].map((t) => (
                <span key={t} className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-lp-orange-light" /> {t}
                </span>
              ))}
            </div>
          </Reveal>
        </div>

        <div className="relative flex justify-center lg:justify-end">
          <div className="pointer-events-none absolute inset-0 -z-10 rounded-full bg-lp-orange-light/10 blur-3xl" />
          <PaymentPhoneMockup metricValue={99} metricLabel="Aprovação em %" />
        </div>


      </div>

      <Marquee />
    </section>
  );
}

function Marquee() {
  const items = [
    "Liquidação D+0",
    "QR Code dinâmico",
    "Copia e cola",
    "Webhooks",
    "Chaves de API",
    "Extrato exportável",
    "Limites diários",
    "Contatos e favoritos",
  ];
  const loop = [...items, ...items];
  return (
    <div className="relative mt-16 overflow-hidden border-y border-border/60 bg-card/40 py-4">
      <div className="flex w-max animate-marquee gap-10 px-5">
        {loop.map((item, i) => (
          <span
            key={i}
            className="flex shrink-0 items-center gap-2 text-sm font-medium text-muted-foreground"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-lp-orange-light" />
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ----------------------------- Stats ----------------------------- */

function Stats() {
  const stats = [
    { value: "99,9%", label: "Aprovação de PIX" },
    { value: "< 5s", label: "Para liquidar" },
    { value: "2% + R$0,50", label: "Taxa única transparente" },
    { value: "24/7", label: "Recebimento ininterrupto" },
  ];
  return (
    <section className="mx-auto max-w-6xl px-5 py-16">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border bg-border shadow-soft md:grid-cols-4">
        {stats.map((s, i) => (
          <Reveal key={s.label} delay={i * 80} className="bg-card p-6 text-center md:p-8">
            <p className="text-3xl font-bold text-gradient-brand md:text-4xl">{s.value}</p>
            <p className="mt-2 text-sm text-muted-foreground">{s.label}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ----------------------------- Features ----------------------------- */

const FEATURES = [
  {
    icon: QrCode,
    title: "Receber PIX",
    desc: "Cobrança com QR Code e copia-e-cola. Escolha valor de face ou líquido desejado — o gross-up é calculado para você.",
  },
  {
    icon: Send,
    title: "Enviar e sacar",
    desc: "Fluxo único de envio com chave de segurança de 6 dígitos. Sacar é enviar para a sua própria chave.",
  },
  {
    icon: ReceiptText,
    title: "Extrato completo",
    desc: "Bruto, taxa e líquido de cada transação, com filtros, comprovante e exportação em poucos cliques.",
  },
  {
    icon: BarChart3,
    title: "Relatórios visuais",
    desc: "Gráficos de volume, total de taxas pagas e evolução do saldo para acompanhar o seu negócio.",
  },
  {
    icon: Code2,
    title: "API de revenda",
    desc: "Chaves de API e webhooks para integrar pagamentos no seu próprio produto, de forma programática.",
  },
  {
    icon: Users,
    title: "Contatos e limites",
    desc: "Favoritos para envios recorrentes e limites diários ajustáveis para mais controle e segurança.",
  },
];

function Features() {
  return (
    <section id="recursos" className="mx-auto max-w-6xl px-5 py-20">
      <Reveal className="mx-auto max-w-2xl text-center">
        <span className="text-sm font-semibold uppercase tracking-wider text-lp-orange">
          Recursos
        </span>
        <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
          Tudo que você precisa para movimentar dinheiro
        </h2>
        <p className="mt-4 text-muted-foreground">
          Uma plataforma completa de PIX com a clareza de um app de banco e o poder de uma API.
        </p>
      </Reveal>

      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          <Reveal key={f.title} delay={(i % 3) * 90}>
            <article className="group h-full rounded-3xl border border-border bg-card p-7 shadow-soft transition-all duration-300 hover:-translate-y-1.5 hover:border-lp-orange-light/40 hover:shadow-elevated">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-soft transition-transform group-hover:scale-110">
                <f.icon className="h-6 w-6" />
              </span>
              <h3 className="mt-5 text-lg font-semibold text-foreground">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ----------------------------- How it works ----------------------------- */

const STEPS = [
  {
    icon: Fingerprint,
    title: "Cadastre-se com KYC",
    desc: "Crie sua conta e valide com documento, selfie e liveness. Aprovação rápida e segura.",
  },
  {
    icon: Wallet,
    title: "Receba seus PIX",
    desc: "Gere uma cobrança com QR Code. O valor líquido cai direto no seu saldo custodial.",
  },
  {
    icon: Send,
    title: "Envie quando quiser",
    desc: "Saque ou pague com a chave de segurança. Débito atômico garante saldo sempre correto.",
  },
];

function HowItWorks() {
  return (
    <section
      id="como-funciona"
      className="relative isolate overflow-hidden bg-[#111111] py-24"
    >
      {/* Background glows */}
      <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-lp-orange-light/10 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-lp-orange-light/[0.06] blur-[120px]" />

      <div className="relative mx-auto max-w-6xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <span className="inline-block rounded-full border border-lp-orange-light/20 bg-lp-orange-light/10 px-4 py-1.5 text-xs font-extrabold uppercase tracking-widest text-lp-orange-light">
            Como funciona
          </span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-white md:text-5xl">
            Em três passos você já está{" "}
            <span className="text-lp-orange-light">operando</span>
          </h2>
        </Reveal>

        <div className="relative mt-16">
          {/* Connector line */}
          <div className="absolute left-0 top-8 hidden h-px w-full -translate-y-4 bg-gradient-to-r from-transparent via-lp-orange-light/30 to-transparent md:block" />

          <div className="relative z-10 grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delay={i * 120}>
                <div className="group relative flex h-full flex-col items-center">
                  <div className="mb-6 grid h-16 w-16 place-items-center rounded-2xl bg-lp-orange text-white shadow-[0_0_30px_rgba(226,90,18,0.4)] transition-all duration-500 group-hover:-translate-y-1 group-hover:shadow-[0_0_50px_rgba(226,90,18,0.6)]">
                    <s.icon className="h-8 w-8" />
                  </div>
                  <div className="h-full w-full rounded-[2rem] border border-white/10 bg-white/5 p-8 text-center backdrop-blur-xl transition-all duration-500 hover:bg-white/[0.08]">
                    <span className="mb-4 block text-[10px] font-black uppercase tracking-[0.2em] text-lp-orange-light/60">
                      Passo {i + 1}
                    </span>
                    <h3 className="mb-3 text-xl font-bold text-white">{s.title}</h3>
                    <p className="text-sm leading-relaxed text-slate-400">{s.desc}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- Global transfers (globe) ----------------------------- */

function GlobalTransfers() {
  const highlights = [
    { value: "< 10s", label: "Para chegar do outro lado do mundo" },
    { value: "150+", label: "Países alcançados" },
    { value: "24/7", label: "Disponível dia e noite" },
  ];
  return (
    <section id="global" className="relative isolate overflow-hidden py-20">
      <div className="absolute inset-0 -z-10 bg-lp-tint" />
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-[0.95fr_1.05fr]">
        <Reveal>
          <span className="text-sm font-semibold uppercase tracking-wider text-lp-orange">
            Alcance global
          </span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            Transferências rápidas para qualquer lugar do mundo em{" "}
            <span className="text-gradient-brand">segundos</span>
          </h2>
          <p className="mt-4 max-w-xl text-muted-foreground">
            Envie e receba dinheiro sem fronteiras. A LaranjaPay conecta sua conta a uma rede global
            para liquidar pagamentos quase instantaneamente, onde quer que o destino esteja.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-4">
            {highlights.map((h) => (
              <div key={h.label} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
                <p className="text-2xl font-bold text-gradient-brand">{h.value}</p>
                <p className="mt-1 text-xs leading-snug text-muted-foreground">{h.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-8">
            <a
              href="#cta"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-brand px-7 py-3.5 text-base font-semibold text-primary-foreground shadow-elevated transition-transform hover:scale-[1.03]"
            >
              Enviar pelo mundo <ArrowRight className="h-5 w-5" />
            </a>
          </div>
        </Reveal>

        <Reveal delay={120} className="relative flex justify-center">
          <div className="pointer-events-none absolute inset-0 -z-10 rounded-full bg-lp-orange-light/10 blur-3xl" />
          <div className="relative aspect-square w-full max-w-[480px]">
            <Globe className="absolute inset-0" />
            <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-border bg-background/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
              Arraste para girar o globo
            </span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ----------------------------- API section ----------------------------- */



function ApiSection() {
  return (
    <section id="api" className="mx-auto max-w-6xl px-5 py-20">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <Reveal>
          <span className="text-sm font-semibold uppercase tracking-wider text-lp-orange">
            Para desenvolvedores
          </span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            Uma API de revenda feita para escalar
          </h2>
          <p className="mt-4 text-muted-foreground">
            Integre pagamentos PIX no seu produto com chaves de API, cobranças e webhooks
            idempotentes. A complexidade do PSP fica invisível — você só vê a sua marca.
          </p>
          <ul className="mt-7 space-y-4">
            {[
              { icon: KeyRound, t: "Chaves de API", d: "Crie e revogue credenciais com escopos." },
              { icon: Webhook, t: "Webhooks confiáveis", d: "Eventos de pagamento entregues com retries." },
              { icon: Zap, t: "Cobranças instantâneas", d: "Gere QR Codes via endpoint em milissegundos." },
            ].map((item) => (
              <li key={item.t} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-lp-orange">
                  <item.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold text-foreground">{item.t}</p>
                  <p className="text-sm text-muted-foreground">{item.d}</p>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={120}>
          <div className="overflow-hidden rounded-3xl border border-border bg-lp-surface-deep shadow-elevated">
            <div className="flex items-center gap-2 border-b border-white/10 px-5 py-3.5">
              <span className="h-3 w-3 rounded-full bg-red-400/80" />
              <span className="h-3 w-3 rounded-full bg-yellow-400/80" />
              <span className="h-3 w-3 rounded-full bg-lp-orange-light" />
              <span className="ml-3 text-xs text-lp-muted">criar-cobranca.sh</span>
            </div>
            <pre className="overflow-x-auto px-5 py-5 text-[13px] leading-relaxed">
              <code className="font-mono text-lp-foreground">
{`curl -X POST https://api.ultrapay.com/v1/charges \\
  -H "Authorization: Bearer `}<span className="text-lp-orange-light">sk_live_•••</span>{`" \\
  -H "Content-Type: application/json" \\
  -d '{
    `}<span className="text-lp-orange-light">"amount_cents"</span>{`: 100000,
    `}<span className="text-lp-orange-light">"mode"</span>{`: "net",
    `}<span className="text-lp-orange-light">"description"</span>{`: "Pedido #1042"
  }'

`}<span className="text-lp-muted">{`# 201 Created`}</span>{`
{
  `}<span className="text-lp-orange-light">"id"</span>{`: "chg_8Kd2",
  `}<span className="text-lp-orange-light">"status"</span>{`: "pending_payment",
  `}<span className="text-lp-orange-light">"qr_code"</span>{`: "00020126..."
}`}
              </code>
            </pre>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ----------------------------- Security ----------------------------- */

const SECURITY = [
  {
    icon: Lock,
    title: "Saldo sempre íntegro",
    desc: "Débito atômico com trava e constraint de não-negatividade: é impossível sacar mais do que você tem.",
  },
  {
    icon: ShieldCheck,
    title: "Sem depósito duplicado",
    desc: "Webhooks processados de forma idempotente — cada pagamento é creditado uma única vez.",
  },
  {
    icon: KeyRound,
    title: "Chave de segurança",
    desc: "Todo envio exige um PIN de 6 dígitos, separado da senha de login.",
  },
  {
    icon: Fingerprint,
    title: "Isolamento total",
    desc: "Cada conta acessa apenas os próprios dados e saldo, com autorização server-side.",
  },
];

function Security() {
  return (
    <section id="seguranca" className="relative isolate overflow-hidden py-20">
      <div className="absolute inset-0 -z-10 bg-gradient-brand opacity-[0.97]" />
      <div className="pointer-events-none absolute -left-20 bottom-0 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
      <div className="mx-auto max-w-6xl px-5">
        <Reveal className="mx-auto max-w-2xl text-center">
          <span className="text-sm font-semibold uppercase tracking-wider text-primary-foreground/70">
            Segurança financeira
          </span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-primary-foreground md:text-4xl">
            Garantias que protegem cada centavo
          </h2>
          <p className="mt-4 text-primary-foreground/80">
            Todo valor é tratado em centavos inteiros e toda decisão financeira acontece no backend.
          </p>
        </Reveal>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SECURITY.map((s, i) => (
            <Reveal key={s.title} delay={(i % 4) * 80}>
              <div className="h-full rounded-3xl border border-white/15 bg-white/10 p-6 backdrop-blur-sm">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15 text-primary-foreground">
                  <s.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-semibold text-primary-foreground">{s.title}</h3>
                <p className="mt-2 text-sm text-primary-foreground/80">{s.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────────────── Anonymity ───────────────── */

const ROTATING_NAMES = [
  "Empresa Solar Ltda",
  "JK Comercio Digital",
  "MR Payments Brasil",
  "Alfa Serviços ME",
  "Nova Era Solutions",
  "BS Tech Group",
  "Prime Commerce",
  "Delta Fintechs",
];

function AnonymousMask() {
  return (
    <svg viewBox="0 0 200 240" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      {/* Glow behind mask */}
      <ellipse cx="100" cy="120" rx="88" ry="105" fill="url(#maskGlow)" opacity="0.18" />

      {/* Face oval */}
      <ellipse cx="100" cy="118" rx="80" ry="98" fill="#f0ece4" />
      <ellipse cx="100" cy="118" rx="80" ry="98" stroke="#1a1a1a" strokeWidth="2.5" />

      {/* Left eye — diamond */}
      <path d="M58 108 L72 98 L86 108 L72 118 Z" fill="#111" />
      <path d="M61 108 L72 100.5 L83 108 L72 115.5 Z" fill="#1a1a1a" />
      <circle cx="72" cy="108" r="3.5" fill="white" opacity="0.15" />

      {/* Right eye — diamond */}
      <path d="M114 108 L128 98 L142 108 L128 118 Z" fill="#111" />
      <path d="M117 108 L128 100.5 L139 108 L128 115.5 Z" fill="#1a1a1a" />
      <circle cx="128" cy="108" r="3.5" fill="white" opacity="0.15" />

      {/* Left eyebrow — arched, dramatic */}
      <path d="M48 88 Q68 72 86 82" stroke="#111" strokeWidth="3" strokeLinecap="round" fill="none" />

      {/* Right eyebrow */}
      <path d="M114 82 Q132 72 152 88" stroke="#111" strokeWidth="3" strokeLinecap="round" fill="none" />

      {/* Rosy cheeks */}
      <ellipse cx="62" cy="142" rx="14" ry="8" fill="#e87a5a" opacity="0.3" />
      <ellipse cx="138" cy="142" rx="14" ry="8" fill="#e87a5a" opacity="0.3" />

      {/* Smile line */}
      <path d="M78 148 Q100 162 122 148" stroke="#111" strokeWidth="2" strokeLinecap="round" fill="none" />

      {/* Mustache left curl */}
      <path d="M78 158 Q88 152 100 158" stroke="#111" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      {/* Mustache right curl */}
      <path d="M100 158 Q112 152 122 158" stroke="#111" strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Chin beard — pointed */}
      <path d="M88 190 Q100 215 112 190 Q100 200 88 190 Z" fill="#111" opacity="0.85" />
      <path d="M90 188 Q100 210 110 188" stroke="#111" strokeWidth="1.5" fill="none" />

      {/* Forehead detail lines */}
      <path d="M85 88 Q100 82 115 88" stroke="#c0bab0" strokeWidth="1" strokeLinecap="round" fill="none" opacity="0.5" />

      {/* Gradient def */}
      <defs>
        <radialGradient id="maskGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E25A12" />
          <stop offset="100%" stopColor="transparent" />
        </radialGradient>
      </defs>
    </svg>
  );
}

function PixNameMockup({ name }: { name: string }) {
  return (
    <div className="relative mx-auto w-64 rounded-3xl border border-white/10 bg-[#1a1a1a] p-1 shadow-2xl">
      {/* Phone notch */}
      <div className="mx-auto mb-3 mt-2 h-1.5 w-16 rounded-full bg-white/10" />

      {/* PIX Screen */}
      <div className="rounded-2xl bg-[#0d0d0d] px-5 py-6">
        <p className="text-center text-[10px] font-medium uppercase tracking-widest text-white/30 mb-4">
          Pagamento PIX
        </p>

        {/* QR code placeholder */}
        <div className="mx-auto mb-5 h-32 w-32 rounded-xl bg-white p-2">
          <div className="h-full w-full rounded-lg bg-[#0d0d0d] grid grid-cols-6 grid-rows-6 gap-0.5 p-1">
            {Array.from({ length: 36 }).map((_, i) => (
              <div
                key={i}
                className="rounded-[1px]"
                style={{
                  backgroundColor: [0,1,2,6,7,8,12,13,14,3,9,15,5,11,17,18,24,30,19,25,31,20,26,32,21,27,33,22,28,34,23,29,35].includes(i)
                    ? '#0d0d0d'
                    : 'white',
                  opacity: Math.random() > 0.3 ? 1 : 0.6,
                }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2 text-center">
          <p className="text-xs text-white/30">Favorecido</p>
          <div className="min-h-[28px] flex items-center justify-center">
            <AnimatePresence mode="wait">
              <motion.p
                key={name}
                initial={{ opacity: 0, filter: "blur(8px)", y: 6 }}
                animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
                exit={{ opacity: 0, filter: "blur(8px)", y: -6 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className="text-sm font-semibold text-white"
              >
                {name}
              </motion.p>
            </AnimatePresence>
          </div>
          <div className="mt-3 rounded-full bg-[#E25A12]/15 border border-[#E25A12]/30 px-3 py-1">
            <span className="text-xs font-bold text-[#E25A12]">R$ 250,00</span>
          </div>
        </div>

        <button className="mt-5 w-full rounded-xl bg-[#E25A12] py-2.5 text-xs font-bold text-white">
          Pagar agora
        </button>
      </div>

      {/* Home bar */}
      <div className="mx-auto mt-2 mb-1 h-1 w-20 rounded-full bg-white/15" />
    </div>
  );
}

function AnonymitySection() {
  const [nameIndex, setNameIndex] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const t = setInterval(() => setNameIndex((i) => (i + 1) % ROTATING_NAMES.length), 2200);
    return () => clearInterval(t);
  }, []);

  // Noise grain canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    let frame = 0;
    let animId = 0;
    const S = 512;
    canvas.width = S;
    canvas.height = S;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    const draw = () => {
      const img = ctx.createImageData(S, S);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.random() * 255;
        d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 12;
      }
      ctx.putImageData(img, 0, 0);
    };
    const loop = () => { if (frame % 3 === 0) draw(); frame++; animId = requestAnimationFrame(loop); };
    loop();
    return () => cancelAnimationFrame(animId);
  }, []);

  const currentName = ROTATING_NAMES[nameIndex];

  return (
    <section className="relative overflow-hidden bg-[#080808] py-24 md:py-32">
      {/* Noise grain overlay */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{ imageRendering: "pixelated", objectFit: "cover" }}
      />

      {/* Orange radial spotlight from bottom center */}
      <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 h-[500px] w-[700px] rounded-full bg-[#E25A12] opacity-[0.07] blur-[100px]" />
      {/* Orange spotlight top-left (secondary) */}
      <div className="pointer-events-none absolute -top-32 -left-32 h-[400px] w-[400px] rounded-full bg-[#E25A12] opacity-[0.04] blur-[80px]" />

      {/* Grid lines subtle */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage: "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      <div className="relative mx-auto max-w-6xl px-5">
        {/* Top badge */}
        <div className="flex justify-center mb-12">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#E25A12]/30 bg-[#E25A12]/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-[#E25A12]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E25A12] animate-pulse" />
            Privacidade por design
          </span>
        </div>

        <div className="grid items-center gap-12 lg:grid-cols-2">
          {/* Left — text content */}
          <div>
            <h2 className="text-5xl font-black leading-[1.05] tracking-tight text-white md:text-6xl lg:text-7xl">
              Seu nome{" "}
              <span className="relative">
                <span className="text-[#E25A12]">nunca</span>
                {/* Strikethrough effect */}
                <span className="pointer-events-none absolute left-0 top-1/2 h-[3px] w-full -translate-y-1/2 bg-[#E25A12]/40 rotate-[-2deg]" />
              </span>{" "}
              aparece.
            </h2>

            <p className="mt-6 max-w-lg text-lg text-white/50 leading-relaxed">
              Quando seu cliente escaneia o QR Code, ele vê{" "}
              <span className="text-white/80 font-medium">um nome diferente</span>{" "}
              — nunca o seu. Rotacionamos automaticamente entre aliases verificados para proteger sua identidade.
            </p>

            {/* Rotating name display */}
            <div className="mt-8 rounded-2xl border border-white/8 bg-white/[0.03] p-5 backdrop-blur-sm">
              <p className="text-xs text-white/30 uppercase tracking-widest mb-3">O pagador vê →</p>
              <div className="flex items-center gap-3">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <div className="h-8 flex items-center">
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={currentName}
                      initial={{ opacity: 0, x: 12, filter: "blur(6px)" }}
                      animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                      exit={{ opacity: 0, x: -12, filter: "blur(6px)" }}
                      transition={{ duration: 0.35, ease: "easeOut" }}
                      className="text-xl font-bold text-white font-mono"
                    >
                      {currentName}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </div>
              <p className="mt-3 text-xs text-white/25">
                ≠ seu nome real na conta
              </p>
            </div>

            {/* Feature chips */}
            <div className="mt-8 flex flex-wrap gap-3">
              {[
                "Aliases rotacionados",
                "Zero rastreabilidade",
                "Nome protegido 24/7",
                "Sem exposição pessoal",
              ].map((f) => (
                <span
                  key={f}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/60"
                >
                  <span className="h-1 w-1 rounded-full bg-[#E25A12]" />
                  {f}
                </span>
              ))}
            </div>
          </div>

          {/* Right — visual */}
          <div className="flex items-center justify-center gap-8 lg:justify-end">
            {/* Mask */}
            <div className="relative hidden md:block">
              {/* Glow behind mask */}
              <div className="absolute inset-0 scale-110 rounded-full bg-[#E25A12] opacity-10 blur-3xl" />
              <div className="relative w-40 opacity-90 drop-shadow-[0_0_40px_rgba(226,90,18,0.3)]">
                <AnonymousMask />
              </div>
            </div>

            {/* Phone mockup */}
            <div className="relative">
              {/* Glow */}
              <div className="absolute -inset-4 rounded-3xl bg-[#E25A12]/10 blur-2xl" />
              <div className="relative">
                <PixNameMockup name={currentName} />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom callout bar */}
        <div className="mt-16 rounded-2xl border border-white/8 bg-white/[0.02] px-6 py-5 backdrop-blur-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 shrink-0 rounded-full bg-[#E25A12]/15 p-1.5">
              <ShieldCheck className="h-4 w-4 text-[#E25A12]" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">
                Como funciona na prática?
              </p>
              <p className="text-sm text-white/40 mt-0.5">
                Cada QR Code gerado usa um nome intermediário diferente. Seus clientes pagam normalmente — você recebe na hora, anônimo.
              </p>
            </div>
          </div>
          <Link
            to="/docs"
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white/70 transition-colors hover:border-[#E25A12]/50 hover:text-[#E25A12]"
          >
            Ver documentação <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- CTA ----------------------------- */

function CTA() {
  return (
    <section id="cta" className="mx-auto max-w-6xl px-5 py-20">
      <Reveal>
        <div className="relative overflow-hidden rounded-[2rem] border border-border bg-card px-6 py-14 shadow-elevated md:px-12 md:py-16">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-lp-orange-light/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-lp-orange/10 blur-3xl" />
          <div className="relative grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="text-center lg:text-left">
              <h2 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
                Comece a receber PIX hoje mesmo
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-muted-foreground lg:mx-0">
                Crie sua conta grátis, conclua o KYC e tenha um gateway de pagamentos completo na
                palma da mão.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
                <Link
                  to="/auth"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-brand px-8 py-3.5 text-base font-semibold text-primary-foreground shadow-elevated transition-transform hover:scale-[1.03]"
                >
                  Criar conta grátis <ArrowRight className="h-5 w-5" />
                </Link>
                <a
                  href="#api"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-background px-8 py-3.5 text-base font-semibold text-foreground transition-colors hover:bg-muted"
                >
                  Falar com vendas
                </a>
              </div>
            </div>
            <div className="flex justify-center lg:justify-end">
              <GlassCard
                title="LaranjaPay"
                subtitle="Junte-se a milhares de negócios que já movimentam dinheiro com taxa única e liquidação instantânea."
                ctaLabel="Conhecer"
              />
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}


/* ----------------------------- Footer ----------------------------- */

function Footer() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto max-w-6xl px-5 py-12">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row">
          <div className="max-w-xs">
            <Logo />
            <p className="mt-3 text-sm text-muted-foreground">
              Gateway de pagamentos PIX com taxa única, liquidação instantânea e API de revenda.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            {[
              { t: "Produto", l: [{ label: "Recursos" }, { label: "API", to: "/docs" }, { label: "Segurança" }, { label: "Preços" }] },
              { t: "Empresa", l: [{ label: "Sobre" }, { label: "Contato" }, { label: "Carreiras" }, { label: "Blog" }] },
              {
                t: "Legal",
                l: [
                  { label: "Termos", to: "/termos" },
                  { label: "Privacidade", to: "/privacidade" },
                  { label: "Compliance" },
                ],
              },
            ].map((col) => (
              <div key={col.t}>
                <p className="text-sm font-semibold text-foreground">{col.t}</p>
                <ul className="mt-3 space-y-2">
                  {col.l.map((item) => (
                    <li key={item.label}>
                      {"to" in item && item.to ? (
                        <Link
                          to={item.to}
                          className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                        >
                          {item.label}
                        </Link>
                      ) : (
                        <a href="#" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                          {item.label}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 text-sm text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} LaranjaPay. Todos os direitos reservados.</p>
          <p>Feito com PIX no Brasil 🇧🇷</p>
        </div>
      </div>
    </footer>
  );
}

/* ----------------------------- Page ----------------------------- */

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main>
        <Hero />
        <Stats />
        <Features />
        <FeatureSections />
        <HowItWorks />
        <GlobalTransfers />
        <ApiSection />
        <AnonymitySection />
        <Security />
        <CTA />
      </main>
      <Footer />
    </div>
  );
}

export default LandingPage;

# Design v2 — Parte B (Landing Page) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir a raiz `app/page.tsx` (hoje template default do Next) por uma landing page de aquisição chamativa, elegante e moderna — tema claro, glow verde na cor da logo, mockup de telefone com a dashboard, micro-animações — convertendo visitante em cadastro.

**Architecture:** Landing vive em `app/page.tsx` (rota `/`). **Não precisa de route group `(marketing)`**: o shell logado (sidebar/topbar) só existe sob `app/app/layout.tsx`, então a raiz já é "limpa". A página é um Server Component que importa Client Components de seção (`components/landing/*`). Animações com `framer-motion`, sempre respeitando `prefers-reduced-motion` via `useReducedMotion()`. Paleta = tokens de `app/globals.css` já re-tonalizados na cor da logo pela Parte A (Task A1).

**Tech Stack:** Next.js App Router, React, TypeScript, Tailwind v4 (tokens), framer-motion, lucide-react, IBM Plex Sans.

**Referência de design:** `DESingv2.md` §0 (marca) e §10–19 (Parte B). Referência visual externa: BSPay (https://www.bspay.co/) — saldo em destaque, "green lights", notificações PIX animadas.

**Pré-requisito:** Parte A Task A1 (re-tonalização da paleta) **deve** estar feita — a landing usa `--gradient-brand`, `--mint-*`, `--accent` etc. já na cor da logo. Os primitivos shadcn (Parte A Task A4) e `components/format.ts` (A5) também são reutilizados.

**Decisões técnicas:**
1. Landing em `app/page.tsx` (raiz), substituindo o template. **Sem** route group novo (YAGNI — não há shell a evitar na raiz).
2. **Sem testes unitários de componente** (repo não tem infra de teste de UI). Verificação: `npx tsc --noEmit` + `npm run build` + checagem visual no dev server (`next dev -p 3001`).
3. Conteúdo de prova social/depoimentos = **placeholders marcados** (`{/* placeholder até dado real */}`) — números/depoimentos ilustrativos, não inventados como fato.

---

## File Structure

```
app/page.tsx                              REESCREVER — compõe as seções + metadata
components/landing/glow-orbs.tsx          CRIAR — camada decorativa (orbs de blur mint)
components/landing/reveal.tsx             CRIAR — wrapper de animação on-scroll (respeita reduced-motion)
components/landing/navbar.tsx             CRIAR — nav sticky transparente→sólida + sheet mobile
components/landing/phone-mockup.tsx       CRIAR — frame de telefone + dashboard mini + cards flutuantes
components/landing/hero.tsx               CRIAR — headline + CTAs + phone-mockup
components/landing/social-proof.tsx       CRIAR — barra de números com count-up
components/landing/features-bento.tsx     CRIAR — grid bento de 6 features
components/landing/how-it-works.tsx       CRIAR — 3 passos
components/landing/pix-showcase.tsx        CRIAR — toasts de PIX em loop
components/landing/security-section.tsx   CRIAR — 4 selos de confiança
components/landing/pricing.tsx            CRIAR — 3 cards de taxa
components/landing/testimonials.tsx       CRIAR — 3 depoimentos
components/landing/cta-final.tsx          CRIAR — faixa gradiente final
components/landing/footer.tsx             CRIAR — footer 4 colunas + tema
package.json                              MODIFICAR — + framer-motion
```

> **Logo:** todos os lugares que mostram a marca usam um placeholder `[U] ultrapay` com `{/* TODO: trocar por <Image src="/logo-full.png"/> quando o PNG existir — DESingv2 §0.3 */}`. O usuário fornecerá o PNG depois.

---

## Task B0: Instalar framer-motion

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Instalar**

Run: `npm install framer-motion`
Expected: adiciona `framer-motion` às dependencies.

- [ ] **Step 2: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: adiciona framer-motion para animacoes da landing"
```

---

## Task B1: `GlowOrbs` e `Reveal`

**Files:**
- Create: `components/landing/glow-orbs.tsx`
- Create: `components/landing/reveal.tsx`

`GlowOrbs` = camada decorativa de luzes verdes desfocadas (a "green lights" da BSPay, em tom claro). `Reveal` = wrapper que faz fade+slide-up quando entra na viewport, e vira no-op se `prefers-reduced-motion`.

- [ ] **Step 1: Criar `glow-orbs.tsx`**

```tsx
// Camada decorativa de fundo: orbs de glow mint desfocados (DESingv2 §10).
// aria-hidden: puramente visual.
export default function GlowOrbs({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <div
        className="absolute -right-20 -top-24 size-[420px] rounded-full opacity-50 blur-[90px]"
        style={{ background: 'var(--mint-200)' }}
      />
      <div
        className="absolute left-[-60px] top-40 size-[300px] rounded-full opacity-40 blur-[80px]"
        style={{ background: 'var(--mint-100)' }}
      />
      <div
        className="absolute bottom-0 right-1/3 size-[340px] rounded-full opacity-30 blur-[100px]"
        style={{ background: 'var(--mint-300)' }}
      />
    </div>
  );
}
```

- [ ] **Step 2: Criar `reveal.tsx`**

```tsx
'use client';
import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

export default function Reveal({
  children,
  delay = 0,
  className = '',
}: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();

  if (reduce) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.4, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}
```

- [ ] **Step 3: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/glow-orbs.tsx components/landing/reveal.tsx
git commit -m "feat: landing GlowOrbs e Reveal (animacao on-scroll com reduced-motion)"
```

---

## Task B2: `Navbar`

**Files:**
- Create: `components/landing/navbar.tsx`

Sticky. Topo = transparente; ao rolar > 40px = `bg-card/80 backdrop-blur-md border-b shadow-sm`. Desktop: links âncora + Entrar/Criar conta. Mobile: hambúrguer → sheet.

- [ ] **Step 1: Criar `navbar.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '#recursos', label: 'Recursos' },
  { href: '#taxas', label: 'Taxas' },
  { href: '#seguranca', label: 'Segurança' },
  { href: '/app/ajuda', label: 'Ajuda' },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-all duration-200',
        scrolled ? 'border-b border-border bg-card/80 shadow-sm backdrop-blur-md' : 'border-b border-transparent',
      )}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 lg:px-8">
        <Link href="/" className="flex items-center gap-2">
          {/* TODO: <Image src="/logo-full.png" .../> quando o PNG existir (DESingv2 §0.3) */}
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">U</span>
          <span className="text-lg font-bold tracking-tight text-foreground">ultrapay</span>
        </Link>

        <div className="hidden items-center gap-7 lg:flex">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="group relative text-sm font-medium text-fg-muted transition-colors hover:text-foreground">
              {l.label}
              <span className="absolute -bottom-1 left-0 h-0.5 w-0 bg-primary transition-all duration-200 group-hover:w-full" />
            </a>
          ))}
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <Link href="/entrar" className="rounded-md px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">Entrar</Link>
          <Link href="/cadastro" className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-xs transition-all hover:bg-primary-hover hover:shadow-brand">Criar conta grátis</Link>
        </div>

        <button type="button" onClick={() => setOpen(true)} aria-label="Abrir menu" className="flex size-10 items-center justify-center rounded-md text-foreground hover:bg-accent lg:hidden">
          <Menu className="size-5" />
        </button>
      </nav>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Fechar menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/30" />
          <div className="absolute right-0 top-0 flex h-full w-72 flex-col gap-1 border-l border-border bg-card p-4 shadow-lg">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-lg font-bold text-foreground">ultrapay</span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="flex size-9 items-center justify-center rounded-md hover:bg-accent"><X className="size-5" /></button>
            </div>
            {LINKS.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-md px-3 py-2.5 text-sm font-medium text-fg-muted hover:bg-accent hover:text-foreground">{l.label}</a>
            ))}
            <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
              <Link href="/entrar" onClick={() => setOpen(false)} className="rounded-md border border-border px-4 py-2.5 text-center text-sm font-medium text-foreground hover:bg-accent">Entrar</Link>
              <Link href="/cadastro" onClick={() => setOpen(false)} className="rounded-md bg-primary px-4 py-2.5 text-center text-sm font-semibold text-primary-foreground">Criar conta grátis</Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
```

> **Verificar rotas de auth:** `ls app/'(auth)'` confirmou `entrar/` e `cadastro/`. Logo `/entrar` e `/cadastro` são válidas. Se o nome real diferir, ajustar os `href`.

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/navbar.tsx
git commit -m "feat: landing navbar (sticky transparente->solida + sheet mobile)"
```

---

## Task B3: `PhoneMockup`

**Files:**
- Create: `components/landing/phone-mockup.tsx`

Frame de telefone CSS puro com a dashboard em miniatura (header gradiente c/ saldo, 2 mini-stats, mini-gráfico de barras, 2 linhas de transação). Cards flutuantes ("+ R$ 250,00", "QR gerado ✓") com float loop via framer-motion (desligado em reduced-motion).

- [ ] **Step 1: Criar `phone-mockup.tsx`**

```tsx
'use client';
import { motion, useReducedMotion } from 'framer-motion';

const BARS = [40, 65, 50, 85, 60, 72];

export default function PhoneMockup() {
  const reduce = useReducedMotion();
  const float = reduce ? {} : { animate: { y: [0, -6, 0] }, transition: { duration: 3, repeat: Infinity, ease: 'easeInOut' as const } };

  return (
    <div className="relative mx-auto w-fit" aria-label="Prévia do app UltraPay mostrando a dashboard com saldo">
      {/* glow atrás */}
      <div aria-hidden className="absolute left-1/2 top-12 size-64 -translate-x-1/2 rounded-full opacity-50 blur-3xl" style={{ background: 'var(--mint-300)' }} />

      {/* frame */}
      <div className="relative w-[280px] rounded-[44px] p-3 shadow-[0_40px_80px_rgba(8,59,46,0.35)]" style={{ background: 'var(--mint-900)' }}>
        <div className="overflow-hidden rounded-[34px] bg-background">
          {/* header saldo */}
          <div className="bg-gradient-brand p-5 text-white">
            <div className="text-xs text-white/80">Saldo disponível</div>
            <div className="tnum text-2xl font-extrabold">R$ 12.480,32</div>
          </div>
          {/* mini stats */}
          <div className="flex gap-2 p-3">
            <div className="flex-1 rounded-xl border border-border bg-card p-2.5">
              <div className="text-[10px] text-fg-muted">Recebido</div>
              <div className="tnum text-sm font-bold text-success">+ R$ 1.230</div>
            </div>
            <div className="flex-1 rounded-xl border border-border bg-card p-2.5">
              <div className="text-[10px] text-fg-muted">Enviado</div>
              <div className="tnum text-sm font-bold text-destructive">− R$ 480</div>
            </div>
          </div>
          {/* mini chart */}
          <div className="mx-3 flex h-24 items-end gap-2 rounded-xl border border-border bg-card p-3">
            {BARS.map((h, i) => (
              <div key={i} className="flex-1 rounded-sm" style={{ height: `${h}%`, background: i === 3 ? 'var(--mint-600)' : 'var(--mint-300)' }} />
            ))}
          </div>
          {/* mini tx list */}
          <div className="space-y-2 p-3">
            {[['Recebido de Ana', '+ R$ 250,00', 'text-success'], ['Enviado p/ Loja', '− R$ 80,00', 'text-destructive']].map(([n, v, c]) => (
              <div key={n} className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2">
                <span className="text-xs text-foreground">{n}</span>
                <span className={`tnum text-xs font-semibold ${c}`}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* cards flutuantes */}
      <motion.div {...float} className="absolute -left-6 top-16 rounded-2xl border border-border bg-card px-3.5 py-2.5 shadow-lg">
        <div className="text-[10px] text-fg-subtle">PIX recebido agora</div>
        <div className="tnum text-sm font-extrabold text-success">+ R$ 250,00</div>
      </motion.div>

      <motion.div
        {...(reduce ? {} : { animate: { y: [0, 6, 0] }, transition: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' as const } })}
        className="absolute -right-5 bottom-24 rounded-2xl border border-border bg-card px-3 py-2 text-xs font-bold shadow-lg"
        style={{ color: 'var(--mint-700)' }}
      >
        QR gerado ✓
      </motion.div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/phone-mockup.tsx
git commit -m "feat: landing PhoneMockup (dashboard mini + cards flutuantes)"
```

---

## Task B4: `Hero`

**Files:**
- Create: `components/landing/hero.tsx`

2 colunas desktop (copy + PhoneMockup). Headline com última linha em gradiente. CTAs. Stagger de entrada.

- [ ] **Step 1: Criar `hero.tsx`**

```tsx
'use client';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Star } from 'lucide-react';
import GlowOrbs from './glow-orbs';
import PhoneMockup from './phone-mockup';

export default function Hero() {
  const reduce = useReducedMotion();
  const item = (i: number) =>
    reduce
      ? {}
      : { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] as const } };

  return (
    <section className="relative overflow-hidden pt-28 pb-16 lg:pt-36 lg:pb-24" style={{ background: 'radial-gradient(120% 90% at 80% -10%, var(--mint-100) 0%, var(--bg) 55%)' }}>
      <GlowOrbs />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 lg:grid-cols-[1.1fr_0.9fr] lg:px-8">
        <div className="text-center lg:text-left">
          <motion.span {...item(0)} className="inline-block rounded-full bg-accent px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-accent-foreground">
            PIX • Instantâneo • Sem complicação
          </motion.span>

          <motion.h1 {...item(1)} className="mt-4 text-4xl font-extrabold leading-[1.1] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            Seu PIX com a segurança de um banco,{' '}
            <span className="bg-gradient-brand bg-clip-text text-transparent">a leveza de um app.</span>
          </motion.h1>

          <motion.p {...item(2)} className="mx-auto mt-5 max-w-md text-base text-fg-muted lg:mx-0 lg:text-lg">
            Receba, envie e acompanhe tudo numa dashboard que parece banco. Conta grátis, taxa transparente e chave de segurança em cada envio.
          </motion.p>

          <motion.div {...item(3)} className="mt-7 flex flex-col items-center gap-3 sm:flex-row lg:justify-start">
            <Link href="/cadastro" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground shadow-brand transition-all hover:bg-primary-hover">
              Criar conta grátis <ArrowRight className="size-4" />
            </Link>
            <a href="#como-funciona" className="inline-flex h-12 items-center justify-center rounded-xl border border-border-strong bg-card px-6 text-sm font-semibold text-foreground transition-colors hover:bg-accent">
              Ver como funciona
            </a>
          </motion.div>

          <motion.div {...item(4)} className="mt-6 flex items-center justify-center gap-2 text-xs text-fg-subtle lg:justify-start">
            <span className="flex" aria-hidden>{Array.from({ length: 5 }).map((_, i) => <Star key={i} className="size-3.5 fill-warning text-warning" />)}</span>
            {/* placeholder até dado real */}
            +30 mil contas ativas · KYC verificado · LGPD
          </motion.div>
        </div>

        <motion.div {...(reduce ? {} : { initial: { opacity: 0, scale: 0.95 }, animate: { opacity: 1, scale: 1 }, transition: { duration: 0.5, delay: 0.2 } })}>
          <PhoneMockup />
        </motion.div>
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/hero.tsx
git commit -m "feat: landing Hero (headline gradiente + CTAs + phone mockup)"
```

---

## Task B5: `SocialProof`

**Files:**
- Create: `components/landing/social-proof.tsx`

Barra de 4 números com count-up ao entrar na viewport.

- [ ] **Step 1: Criar `social-proof.tsx`**

```tsx
'use client';
import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';

// placeholder até dado real
const STATS = [
  { valor: 30000, sufixo: ' mil+', divisor: 1000, label: 'contas ativas' },
  { valor: 99.9, sufixo: '%', divisor: 1, label: 'uptime', decimais: 1 },
  { valor: 2, prefixo: '~', sufixo: 's', divisor: 1, label: 'PIX confirmado' },
  { valor: 0, prefixo: 'R$ ', sufixo: '', divisor: 1, label: 'mensalidade' },
] as const;

function useCountUp(target: number, run: boolean, decimais = 0) {
  const [v, setV] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!run) return;
    if (reduce) { setV(target); return; }
    const start = performance.now();
    const dur = 1200;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setV(target * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run, target, reduce, decimais]);
  return v.toFixed(decimais);
}

function Stat({ s, run }: { s: (typeof STATS)[number]; run: boolean }) {
  const shown = useCountUp(s.valor / (('divisor' in s ? s.divisor : 1)), run, 'decimais' in s ? s.decimais : 0);
  return (
    <div className="text-center">
      <div className="tnum text-3xl font-extrabold text-primary lg:text-4xl">
        {('prefixo' in s ? s.prefixo : '') ?? ''}{shown}{s.sufixo}
      </div>
      <div className="mt-1 text-sm text-fg-muted">{s.label}</div>
    </div>
  );
}

export default function SocialProof() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });
  return (
    <section ref={ref} className="border-y border-border bg-card">
      <div className="mx-auto grid max-w-5xl grid-cols-2 gap-8 px-4 py-10 lg:grid-cols-4 lg:px-8">
        {STATS.map((s) => <Stat key={s.label} s={s} run={inView} />)}
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros. (Se o TS reclamar dos campos opcionais da union, simplificar o tipo de `STATS` para uma interface explícita com todos os campos opcionais.)

```bash
git add components/landing/social-proof.tsx
git commit -m "feat: landing SocialProof (numeros com count-up)"
```

---

## Task B6: `FeaturesBento`

**Files:**
- Create: `components/landing/features-bento.tsx`

Grid bento assimétrico, 6 features (DESingv2 §12.4). Hover lift. Reveal stagger.

- [ ] **Step 1: Criar `features-bento.tsx`**

```tsx
import { QrCode, ShieldCheck, LayoutDashboard, Receipt, BarChart3, Users, type LucideIcon } from 'lucide-react';
import Reveal from './reveal';

interface Feature { icon: LucideIcon; titulo: string; desc: string; span: string }

const FEATURES: Feature[] = [
  { icon: QrCode, titulo: 'Receba via PIX', desc: 'Gere QR code e copia-e-cola em segundos. O dinheiro cai na hora.', span: 'lg:col-span-2' },
  { icon: ShieldCheck, titulo: 'Envie com chave de segurança', desc: 'Cada envio é protegido por uma chave só sua.', span: '' },
  { icon: LayoutDashboard, titulo: 'Dashboard que parece banco', desc: 'Saldo, gráfico de fluxo e extrato em tempo real, numa tela só.', span: 'lg:row-span-2' },
  { icon: Receipt, titulo: 'Taxa transparente', desc: 'Você sabe exatamente quanto paga, sempre. Sem surpresa.', span: '' },
  { icon: BarChart3, titulo: 'Extrato e relatórios', desc: 'Entradas, saídas e saldo ao longo do tempo.', span: '' },
  { icon: Users, titulo: 'Contatos favoritos', desc: 'PIX recorrente em um toque.', span: '' },
];

export default function FeaturesBento() {
  return (
    <section id="recursos" className="mx-auto max-w-7xl px-4 py-20 lg:px-8 lg:py-28">
      <Reveal className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-extrabold tracking-tight text-foreground lg:text-4xl">Tudo pra movimentar dinheiro.</h2>
        <p className="mt-3 text-fg-muted">Receber, enviar e acompanhar — com a clareza de um banco e a leveza de um app.</p>
      </Reveal>

      <div className="mt-12 grid auto-rows-[minmax(160px,auto)] grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => {
          const Icon = f.icon;
          return (
            <Reveal key={f.titulo} delay={i * 0.05} className={f.span}>
              <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-md">
                <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-foreground">{f.titulo}</h3>
                <p className="mt-1.5 text-sm text-fg-muted">{f.desc}</p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/features-bento.tsx
git commit -m "feat: landing FeaturesBento (grid bento de 6 features)"
```

---

## Task B7: `HowItWorks`

**Files:**
- Create: `components/landing/how-it-works.tsx`

3 passos, linha conectando no desktop.

- [ ] **Step 1: Criar `how-it-works.tsx`**

```tsx
import { UserPlus, ArrowLeftRight, LineChart, type LucideIcon } from 'lucide-react';
import Reveal from './reveal';

const PASSOS: { icon: LucideIcon; titulo: string; desc: string }[] = [
  { icon: UserPlus, titulo: 'Crie sua conta', desc: 'Cadastro rápido e verificação de identidade (KYC) em minutos.' },
  { icon: ArrowLeftRight, titulo: 'Receba ou envie PIX', desc: 'Gere uma cobrança ou envie com sua chave de segurança.' },
  { icon: LineChart, titulo: 'Acompanhe tudo', desc: 'Saldo, extrato e relatórios atualizados em tempo real.' },
];

export default function HowItWorks() {
  return (
    <section id="como-funciona" className="bg-surface-inset py-20 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 lg:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-foreground lg:text-4xl">Comece em 3 passos.</h2>
        </Reveal>

        <div className="relative mt-14 grid grid-cols-1 gap-10 lg:grid-cols-3">
          {/* linha conectora (desktop) */}
          <div aria-hidden className="absolute left-0 right-0 top-7 hidden border-t-2 border-dashed border-border-strong lg:block" />
          {PASSOS.map((p, i) => {
            const Icon = p.icon;
            return (
              <Reveal key={p.titulo} delay={i * 0.1} className="relative text-center">
                <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-gradient-brand text-white shadow-brand">
                  <Icon className="size-6" />
                </div>
                <div className="mt-2 text-xs font-bold uppercase tracking-wide text-primary">Passo {i + 1}</div>
                <h3 className="mt-1 text-lg font-semibold text-foreground">{p.titulo}</h3>
                <p className="mx-auto mt-1.5 max-w-xs text-sm text-fg-muted">{p.desc}</p>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/how-it-works.tsx
git commit -m "feat: landing HowItWorks (3 passos)"
```

---

## Task B8: `PixShowcase`

**Files:**
- Create: `components/landing/pix-showcase.tsx`

Copy à esquerda + toasts de PIX recebido em loop (AnimatePresence) à direita. Reduced-motion: 3 toasts estáticos.

- [ ] **Step 1: Criar `pix-showcase.tsx`**

```tsx
'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bell, Volume2, Wallet } from 'lucide-react';
import Reveal from './reveal';

// placeholder até dado real
const TOASTS = [
  { nome: 'Ana Souza', valor: '+ R$ 250,00' },
  { nome: 'Loja do João', valor: '+ R$ 1.180,00' },
  { nome: 'Carlos M.', valor: '+ R$ 75,50' },
  { nome: 'Mariana P.', valor: '+ R$ 430,00' },
];

function Toast({ nome, valor }: { nome: string; valor: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-lg">
      <span className="flex size-10 items-center justify-center rounded-full bg-success-50 text-success"><Wallet className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-foreground">{nome} enviou um PIX</div>
        <div className="text-xs text-fg-muted">agora</div>
      </div>
      <div className="tnum text-sm font-extrabold text-success">{valor}</div>
    </div>
  );
}

export default function PixShowcase() {
  const reduce = useReducedMotion();
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % TOASTS.length), 2500);
    return () => clearInterval(id);
  }, [reduce]);

  return (
    <section className="mx-auto max-w-7xl px-4 py-20 lg:px-8 lg:py-28">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <Reveal>
          <h2 className="text-3xl font-extrabold tracking-tight text-foreground lg:text-4xl">Notificação na hora que o dinheiro cai.</h2>
          <ul className="mt-6 space-y-3">
            {[[Bell, 'Push instantâneo a cada PIX recebido'], [Volume2, 'Som de confirmação — você nem precisa olhar'], [Wallet, 'Saldo atualizado na hora, sem atraso']].map(([Ic, txt], i) => {
              const Icon = Ic as typeof Bell;
              return (
                <li key={i} className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground"><Icon className="size-4" /></span>
                  <span className="text-fg-muted">{txt as string}</span>
                </li>
              );
            })}
          </ul>
        </Reveal>

        <div className="relative min-h-[200px]">
          {reduce ? (
            <div className="space-y-3">{TOASTS.slice(0, 3).map((t) => <Toast key={t.nome} {...t} />)}</div>
          ) : (
            <AnimatePresence mode="popLayout">
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: -20, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.96 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              >
                <Toast {...TOASTS[idx]} />
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/pix-showcase.tsx
git commit -m "feat: landing PixShowcase (toasts de PIX em loop)"
```

---

## Task B9: `SecuritySection`

**Files:**
- Create: `components/landing/security-section.tsx`

4 selos de confiança (DESingv2 §12.7).

- [ ] **Step 1: Criar `security-section.tsx`**

```tsx
import { KeyRound, BadgeCheck, FileLock2, ShieldCheck, type LucideIcon } from 'lucide-react';
import Reveal from './reveal';

const SELOS: { icon: LucideIcon; titulo: string; desc: string }[] = [
  { icon: KeyRound, titulo: 'Chave de segurança', desc: 'Um PIN só seu protege cada envio.' },
  { icon: BadgeCheck, titulo: 'KYC verificado', desc: 'Identidade confirmada na abertura da conta.' },
  { icon: FileLock2, titulo: 'LGPD', desc: 'Seus dados protegidos e sob seu controle.' },
  { icon: ShieldCheck, titulo: 'Criptografia', desc: 'Operações assinadas ponta a ponta.' },
];

export default function SecuritySection() {
  return (
    <section id="seguranca" className="mx-auto max-w-7xl px-4 py-20 lg:px-8 lg:py-28">
      <Reveal>
        <div className="rounded-3xl border border-border bg-surface-inset p-8 lg:p-12">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-extrabold tracking-tight text-foreground lg:text-4xl">Seu dinheiro protegido em cada etapa.</h2>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {SELOS.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.titulo} className="text-center">
                  <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><Icon className="size-6" /></span>
                  <h3 className="mt-3 font-semibold text-foreground">{s.titulo}</h3>
                  <p className="mt-1 text-sm text-fg-muted">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </Reveal>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/security-section.tsx
git commit -m "feat: landing SecuritySection (4 selos de confianca)"
```

---

## Task B10: `Pricing`

**Files:**
- Create: `components/landing/pricing.tsx`

3 cards de taxa (DESingv2 §12.8). Card do meio destacado. Valores refletem `DEFAULT_FEE_CONFIG` (2% + R$0,50 em cada lado).

- [ ] **Step 1: Criar `pricing.tsx`**

```tsx
import Link from 'next/link';
import { Check } from 'lucide-react';
import Reveal from './reveal';

const PLANOS = [
  {
    nome: 'Conta', destaque: false, preco: 'R$ 0', sufixo: '/mês',
    bullets: ['Sem mensalidade', 'Sem anuidade', 'Dashboard completa', 'Extrato e relatórios'],
  },
  {
    nome: 'Receber PIX', destaque: true, preco: '2%', sufixo: ' + R$ 0,50',
    bullets: ['Por transação recebida', 'QR code e copia-e-cola', 'Crédito na hora', 'Taxa transparente, sempre'],
  },
  {
    nome: 'Enviar PIX', destaque: false, preco: '2%', sufixo: ' + R$ 0,50',
    bullets: ['Por transferência enviada', 'Protegido por chave de segurança', 'Contatos favoritos', 'Limite diário configurável'],
  },
];

export default function Pricing() {
  return (
    <section id="taxas" className="bg-surface-inset py-20 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 lg:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-foreground lg:text-4xl">Sem letra miúda.</h2>
          <p className="mt-3 text-fg-muted">Conta grátis. Você só paga quando movimenta.</p>
        </Reveal>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {PLANOS.map((p, i) => (
            <Reveal key={p.nome} delay={i * 0.06}>
              <div className={`relative flex h-full flex-col rounded-2xl border bg-card p-6 shadow-sm ${p.destaque ? 'border-primary lg:scale-[1.03]' : 'border-border'}`}>
                {p.destaque && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Mais usado</span>}
                <h3 className="text-sm font-semibold uppercase tracking-wide text-fg-muted">{p.nome}</h3>
                <div className="mt-2 flex items-baseline">
                  <span className="tnum text-4xl font-extrabold text-foreground">{p.preco}</span>
                  <span className="text-sm text-fg-muted">{p.sufixo}</span>
                </div>
                <ul className="mt-5 flex-1 space-y-2.5">
                  {p.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-sm text-foreground">
                      <Check className="mt-0.5 size-4 shrink-0 text-success" /> {b}
                    </li>
                  ))}
                </ul>
                <Link href="/cadastro" className={`mt-6 inline-flex h-11 items-center justify-center rounded-xl text-sm font-semibold transition-colors ${p.destaque ? 'bg-primary text-primary-foreground hover:bg-primary-hover' : 'border border-border-strong text-foreground hover:bg-accent'}`}>
                  Criar conta grátis
                </Link>
              </div>
            </Reveal>
          ))}
        </div>
        <p className="mt-6 text-center text-xs text-fg-subtle">Taxas ilustrativas baseadas na configuração padrão. Valores finais podem variar conforme negociação.</p>
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/pricing.tsx
git commit -m "feat: landing Pricing (3 cards de taxa transparente)"
```

---

## Task B11: `Testimonials`

**Files:**
- Create: `components/landing/testimonials.tsx`

3 depoimentos placeholder (marcados). Grid desktop / scroll-snap mobile.

- [ ] **Step 1: Criar `testimonials.tsx`**

```tsx
import { Star } from 'lucide-react';
import Reveal from './reveal';

// placeholder até depoimentos reais
const DEPOIMENTOS = [
  { nome: 'Júlia R.', handle: '@juliarocha', texto: 'Finalmente um app de PIX que mostra meu dinheiro de forma clara. A dashboard é linda.' },
  { nome: 'Marcos T.', handle: '@marcostech', texto: 'Recebo dos meus clientes e vejo tudo na hora. A notificação na tela é viciante.' },
  { nome: 'Beatriz L.', handle: '@bialima', texto: 'Taxa transparente e sem mensalidade. Saí do banco velho e não olhei pra trás.' },
];

function iniciais(nome: string) {
  return nome.split(/\s+/).slice(0, 2).map((p) => p[0]).join('');
}

export default function Testimonials() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 lg:px-8 lg:py-28">
      <Reveal className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-extrabold tracking-tight text-foreground lg:text-4xl">Quem usa, recomenda.</h2>
      </Reveal>

      <div className="mt-12 flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4 lg:grid lg:grid-cols-3 lg:overflow-visible lg:pb-0">
        {DEPOIMENTOS.map((d, i) => (
          <Reveal key={d.handle} delay={i * 0.06} className="min-w-[85%] snap-center sm:min-w-[60%] lg:min-w-0">
            <figure className="flex h-full flex-col rounded-2xl border border-border bg-card p-6 shadow-sm">
              <div className="flex gap-0.5" aria-hidden>{Array.from({ length: 5 }).map((_, j) => <Star key={j} className="size-4 fill-warning text-warning" />)}</div>
              <blockquote className="mt-3 flex-1 text-sm text-foreground">“{d.texto}”</blockquote>
              <figcaption className="mt-4 flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{iniciais(d.nome)}</span>
                <span>
                  <span className="block text-sm font-medium text-foreground">{d.nome}</span>
                  <span className="block text-xs text-fg-muted">{d.handle}</span>
                </span>
              </figcaption>
            </figure>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/testimonials.tsx
git commit -m "feat: landing Testimonials (3 depoimentos placeholder)"
```

---

## Task B12: `CtaFinal`

**Files:**
- Create: `components/landing/cta-final.tsx`

Faixa gradiente full-width, texto branco, botão branco.

- [ ] **Step 1: Criar `cta-final.tsx`**

```tsx
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import Reveal from './reveal';

export default function CtaFinal() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-12 lg:px-8 lg:py-16">
      <Reveal>
        <div className="relative overflow-hidden rounded-3xl bg-gradient-brand px-6 py-14 text-center shadow-brand lg:px-12 lg:py-20">
          <div aria-hidden className="absolute -right-16 -top-16 size-64 rounded-full bg-white/10 blur-3xl" />
          <div aria-hidden className="absolute -bottom-16 -left-10 size-56 rounded-full bg-white/10 blur-3xl" />
          <h2 className="relative text-3xl font-extrabold tracking-tight text-white lg:text-4xl">Pronto pra movimentar seu PIX do jeito certo?</h2>
          <p className="relative mx-auto mt-3 max-w-md text-white/85">Conta grátis em minutos. Sem mensalidade, sem letra miúda.</p>
          <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/cadastro" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-7 text-sm font-bold text-mint-700 transition-transform hover:scale-[1.02]">
              Criar conta grátis <ArrowRight className="size-4" />
            </Link>
            <Link href="/app/ajuda" className="inline-flex h-12 items-center justify-center rounded-xl border border-white/40 px-7 text-sm font-semibold text-white transition-colors hover:bg-white/10">
              Falar com suporte
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
```

> `text-mint-700` usa o util do token `--color-mint-700`. Se o util não existir no Tailwind v4 setup, trocar por `style={{ color: 'var(--mint-700)' }}`.

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/cta-final.tsx
git commit -m "feat: landing CtaFinal (faixa gradiente)"
```

---

## Task B13: `Footer`

**Files:**
- Create: `components/landing/footer.tsx`

4 colunas + linha de baixo com tema (reusa `ThemeToggle`).

- [ ] **Step 1: Criar `footer.tsx`**

```tsx
import Link from 'next/link';
import ThemeToggle from '@/components/theme-toggle';

const COLS: { titulo: string; links: { label: string; href: string }[] }[] = [
  { titulo: 'Produto', links: [{ label: 'Recursos', href: '#recursos' }, { label: 'Taxas', href: '#taxas' }, { label: 'Segurança', href: '#seguranca' }] },
  { titulo: 'Empresa', links: [{ label: 'Sobre', href: '#' }, { label: 'Blog', href: '#' }, { label: 'Contato', href: '/app/ajuda' }] },
  { titulo: 'Legal', links: [{ label: 'Termos', href: '#' }, { label: 'Privacidade', href: '#' }, { label: 'LGPD', href: '#' }] },
  { titulo: 'Conta', links: [{ label: 'Entrar', href: '/entrar' }, { label: 'Criar conta', href: '/cadastro' }] },
];

export default function Footer() {
  return (
    <footer className="border-t border-border bg-surface-2">
      <div className="mx-auto max-w-7xl px-4 py-14 lg:px-8">
        <div className="grid grid-cols-2 gap-8 lg:grid-cols-5">
          <div className="col-span-2 lg:col-span-1">
            <div className="flex items-center gap-2">
              {/* TODO: <Image src="/logo-full.png"/> quando o PNG existir (DESingv2 §0.3) */}
              <span className="flex size-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">U</span>
              <span className="text-lg font-bold text-foreground">ultrapay</span>
            </div>
            <p className="mt-3 max-w-xs text-sm text-fg-muted">PIX com a segurança de um banco, a leveza de um app.</p>
          </div>
          {COLS.map((c) => (
            <div key={c.titulo}>
              <h3 className="text-sm font-semibold text-foreground">{c.titulo}</h3>
              <ul className="mt-3 space-y-2">
                {c.links.map((l) => (
                  <li key={l.label}><Link href={l.href} className="text-sm text-fg-muted transition-colors hover:text-primary">{l.label}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 sm:flex-row">
          <p className="text-xs text-fg-subtle">© 2026 UltraPay. Todos os direitos reservados.</p>
          <ThemeToggle />
        </div>
      </div>
    </footer>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit`
Expected: sem erros.

```bash
git add components/landing/footer.tsx
git commit -m "feat: landing Footer (4 colunas + tema)"
```

---

## Task B14: Montar `app/page.tsx` + metadata

**Files:**
- Modify (rewrite): `app/page.tsx`

- [ ] **Step 1: Reescrever `app/page.tsx`**

```tsx
import type { Metadata } from 'next';
import Navbar from '@/components/landing/navbar';
import Hero from '@/components/landing/hero';
import SocialProof from '@/components/landing/social-proof';
import FeaturesBento from '@/components/landing/features-bento';
import HowItWorks from '@/components/landing/how-it-works';
import PixShowcase from '@/components/landing/pix-showcase';
import SecuritySection from '@/components/landing/security-section';
import Pricing from '@/components/landing/pricing';
import Testimonials from '@/components/landing/testimonials';
import CtaFinal from '@/components/landing/cta-final';
import Footer from '@/components/landing/footer';

export const metadata: Metadata = {
  title: 'UltraPay — PIX com segurança de banco, leveza de app',
  description: 'Receba, envie e acompanhe seu PIX numa dashboard que parece banco. Conta grátis, taxa transparente e chave de segurança em cada envio.',
  openGraph: {
    title: 'UltraPay — PIX com segurança de banco, leveza de app',
    description: 'Conta grátis, taxa transparente e dashboard em tempo real.',
    type: 'website',
    locale: 'pt_BR',
  },
};

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <SocialProof />
        <FeaturesBento />
        <HowItWorks />
        <PixShowcase />
        <SecuritySection />
        <Pricing />
        <Testimonials />
        <CtaFinal />
      </main>
      <Footer />
    </div>
  );
}
```

- [ ] **Step 2: Remover assets default não usados (opcional)**

Os SVGs `public/next.svg`, `public/vercel.svg` não são mais referenciados. Deixar como estão (não quebram nada) ou remover:
Run: `git rm public/next.svg public/vercel.svg 2>/dev/null || true`
(Opcional — só se quiser limpar.)

- [ ] **Step 3: Typecheck + build**

Run: `npx tsc --noEmit && npm run build 2>&1 | tail -20`
Expected: build OK, rota `/` compila como página estática/dinâmica sem erro.

- [ ] **Step 4: Checagem visual**

`next dev -p 3001`, abrir `/` (deslogado). Verificar do topo ao rodapé: navbar fica sólida ao rolar; hero com telefone e cards flutuando animando; números contam ao aparecer; bento; 3 passos; toasts de PIX ciclando; selos; pricing (card do meio destacado); depoimentos; CTA gradiente; footer. Testar mobile (responsive). Testar `prefers-reduced-motion` (DevTools → Rendering → Emulate CSS prefers-reduced-motion: reduce) — animações de loop devem parar, conteúdo aparece estático.

- [ ] **Step 5: Commit**

```bash
git add app/page.tsx
git commit -m "feat: landing page completa na raiz (substitui template default)"
```

---

## Task B15: Revisão final da Parte B

- [ ] **Step 1: Build de produção**

Run: `npm run build 2>&1 | tail -20`
Expected: sem erros de tipo, todas as rotas compilam. `/` é a landing.

- [ ] **Step 2: Lint (se houver script)**

Run: `npm run lint 2>&1 | tail -15` (se existir; senão pular)
Expected: sem erros novos.

- [ ] **Step 3: A11y rápida**

No DOM da landing: confirmar 1 único `<h1>` (no hero), `<h2>` nas seções, orbs/elementos decorativos com `aria-hidden`, PhoneMockup com `aria-label`, links de CTA com texto descritivo, foco visível (Tab pela página).

- [ ] **Step 4: Commit final (se sobrou algo)**

```bash
git add -A
git commit -m "chore: design v2 parte B (landing) concluida" || echo "nada a commitar"
```

---

## Self-Review (preenchido na escrita do plano)

**Cobertura do spec (DESingv2 Parte B §10–19):**
- §10 conceito visual (glow, cor logo, gradiente) → B1 (GlowOrbs) + tokens da A1 ✓
- §11 framer-motion → B0 ✓
- §12.1 navbar → B2 ✓ · §12.2 hero + phone mockup → B3/B4 ✓ · §12.3 social proof count-up → B5 ✓ · §12.4 bento → B6 ✓ · §12.5 como funciona → B7 ✓ · §12.6 showcase PIX animado → B8 ✓ · §12.7 segurança → B9 ✓ · §12.8 taxas → B10 ✓ · §12.9 depoimentos → B11 ✓ · §12.10 CTA final → B12 ✓ · §12.11 footer → B13 ✓
- §13 responsividade → grids `sm:`/`lg:`, mobile-first em todas as seções ✓ · §14 motion + reduced-motion → Reveal (B1) + `useReducedMotion()` em B3/B4/B5/B8 ✓ · §15 a11y → aria-hidden nos decorativos, aria-label no mockup, 1 h1, foco ✓ · §16 SEO/metadata → B14 (`metadata` + OpenGraph) ✓
- Mapa de arquivos §12 → File Structure ✓ (desvio: `app/page.tsx` raiz em vez de route group `(marketing)`, documentado — sem shell na raiz)

**Placeholder scan:** nenhum TBD/TODO de implementação faltante. Os `{/* placeholder até dado real */}` (números, depoimentos) e os `{/* TODO: trocar por <Image>... */}` (logo PNG) são marcações intencionais pedidas pelo usuário (PNG depois), com fallback funcional no lugar. Os 2 `> Verificar/Se...` (rotas auth, util `text-mint-700`) são checagens de integração com instrução concreta.

**Consistência de tipos:** `Reveal` props `{children, delay?, className?}` usado consistentemente em B6–B12 ✓. `PhoneMockup`/`Toast`/`Stat` são locais a cada arquivo, sem cruzamento de assinatura ✓. Imports de `ThemeToggle` (default), `cn` (`@/lib/utils`) batem com o repo ✓. Rotas `/entrar` e `/cadastro` confirmadas via `app/(auth)/` ✓.
```

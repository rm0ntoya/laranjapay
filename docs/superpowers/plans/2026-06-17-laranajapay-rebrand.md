# LaranjaPay Rebrand Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebrand UltraPay → LaranjaPay: trocar paleta azul/mint por laranja profundo (#E25A12) com dark mode premium preto (#111111), trocar logos/ícones e substituir todas as ocorrências de texto de marca em 34 arquivos.

**Architecture:** Três camadas de mudança independentes: (1) `src/styles.css` define todos os tokens de cor — reescrever com paleta laranja; (2) classes `ultra-*` em TSX viram `lp-*` via sed; (3) texto "UltraPay" vira "LaranjaPay" via sed. Assets (PNGs) copiados e imports atualizados manualmente. Sem mudança de layout, funcionalidade ou testes.

**Tech Stack:** Tailwind v4 (CSS custom properties), oklch color space, macOS `sed -i ''`, TanStack Start + Vite.

---

## Arquivos modificados

| Arquivo | O que muda |
|---------|-----------|
| `src/styles.css` | Reescrita completa: tokens `ultra-*` → `lp-*`, paleta laranja |
| `src/assets/laranajapay-logo.png` | NOVO — cópia do logo fornecido |
| `src/assets/laranajapay-icon.png` | NOVO — cópia do ícone fornecido |
| `public/favicon.ico` | NOVO — favicon gerado do ícone |
| `src/components/auth/AuthCard.tsx` | Import logo + alt |
| `src/components/app/AppShell.tsx` | Import logo+icon, alt, título |
| `src/components/app/TransferModals.tsx` | Import logo |
| `src/components/landing/LandingPage.tsx` | Import logo |
| `src/lib/comprovante-pdf.ts` | Import logo |
| `src/routes/termos.tsx` | Import logo + alt |
| `src/routes/onboarding.retorno.tsx` | Import logo + alt |
| `src/routes/onboarding.index.tsx` | Import logo + alt |
| `src/routes/privacidade.tsx` | Import logo + alt |
| 25 arquivos TSX | Classes `ultra-*` → `lp-*` (via sed) |
| 34 arquivos TSX/TS | Texto "UltraPay" → "LaranjaPay" (via sed) |
| `src/domain/username.ts` | Adicionar `'laranajapay'` aos reservados |
| `src/routes/__root.tsx` | Meta title/og/twitter |

---

## Task 1: Assets — copiar logos e atualizar imports

**Files:**
- Create: `src/assets/laranajapay-logo.png`
- Create: `src/assets/laranajapay-icon.png`
- Modify: `src/components/auth/AuthCard.tsx`
- Modify: `src/components/app/AppShell.tsx`
- Modify: `src/components/app/TransferModals.tsx`
- Modify: `src/components/landing/LandingPage.tsx`
- Modify: `src/lib/comprovante-pdf.ts`
- Modify: `src/routes/termos.tsx`
- Modify: `src/routes/onboarding.retorno.tsx`
- Modify: `src/routes/onboarding.index.tsx`
- Modify: `src/routes/privacidade.tsx`

- [ ] **Step 1: Copiar os PNGs fornecidos para src/assets**

```bash
cp "/Users/r.montoya/Downloads/2C13CFF5-9554-438E-B84B-40975CD16860-Photoroom.png" src/assets/laranajapay-logo.png
cp "/Users/r.montoya/Downloads/F49EEE07-CCA7-4F1B-9E6D-D9C953808563-Photoroom.png" src/assets/laranajapay-icon.png
ls -lh src/assets/
```

Esperado: 3 arquivos `.png` listados (os dois novos + o icon existente).

- [ ] **Step 2: Gerar favicon**

```bash
# Tenta com sharp (se disponível no projeto)
node -e "
const sharp = require('sharp');
sharp('src/assets/laranajapay-icon.png')
  .resize(32, 32)
  .toFile('public/favicon-32.png', (err) => { if(err) console.error(err); else console.log('OK'); });
" 2>/dev/null || cp src/assets/laranajapay-icon.png public/favicon.ico
```

Se sharp não disponível, o `cp` já garante um favicon funcional (browsers modernos aceitam PNG com extensão .ico).

- [ ] **Step 3: Atualizar imports e alts — sed em massa**

```bash
# Substituir todos os imports de asset e alt="UltraPay"
grep -rl "ultrapay-logo\|ultrapay-icon\|ultrapayLogo\|ultrapayIcon\|logoUrl from.*ultrapay" src/ --include="*.tsx" --include="*.ts" | xargs sed -i '' \
  -e 's|ultrapay-logo\.png|laranajapay-logo.png|g' \
  -e 's|ultrapay-icon\.png|laranajapay-icon.png|g' \
  -e 's|ultrapayLogo|laranjaPayLogo|g' \
  -e 's|ultrapayIcon|laranjaPayIcon|g'

# Verificar
grep -rn "ultrapay-logo\|ultrapay-icon\|ultrapayLogo\|ultrapayIcon" src/ --include="*.tsx" --include="*.ts"
```

Esperado: zero resultados no grep final.

- [ ] **Step 4: Commit**

```bash
git add src/assets/laranajapay-logo.png src/assets/laranajapay-icon.png public/favicon.ico
git add src/components/auth/AuthCard.tsx src/components/app/AppShell.tsx
git add src/components/app/TransferModals.tsx src/components/landing/LandingPage.tsx
git add src/lib/comprovante-pdf.ts src/routes/termos.tsx
git add src/routes/onboarding.retorno.tsx src/routes/onboarding.index.tsx src/routes/privacidade.tsx
git commit -m "feat(rebrand): logos e favicon LaranjaPay"
```

---

## Task 2: styles.css — sistema de design laranja completo

**Files:**
- Modify: `src/styles.css`

- [ ] **Step 1: Reescrever src/styles.css completamente**

Substituir o conteúdo inteiro de `src/styles.css` pelo seguinte:

```css
@import "tailwindcss" source(none);
@source "../src";
@import "tw-animate-css";

@custom-variant dark (&:is(.dark *));

/*
 * LaranjaPay design system.
 * Laranja profundo (#E25A12) + Premium Preto dark mode.
 */

@theme inline {
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
  --radius-2xl: calc(var(--radius) + 8px);
  --radius-3xl: calc(var(--radius) + 12px);
  --radius-4xl: calc(var(--radius) + 16px);
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-success: var(--success);
  --color-success-foreground: var(--success-foreground);
  --color-warning: var(--warning);
  --color-warning-foreground: var(--warning-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-ring-offset-background: var(--background);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);

  /* LaranjaPay brand tokens */
  --color-lp-orange: var(--lp-orange);
  --color-lp-orange-deep: var(--lp-orange-deep);
  --color-lp-orange-light: var(--lp-orange-light);
  --color-lp-orange-soft: var(--lp-orange-soft);
  --color-lp-surface: var(--lp-surface);
  --color-lp-surface-deep: var(--lp-surface-deep);
  --color-lp-foreground: var(--lp-foreground);
  --color-lp-muted: var(--lp-muted);
  --color-lp-tint: var(--lp-tint);

  --font-display: "Sora", ui-sans-serif, system-ui, sans-serif;
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
}

:root {
  --radius: 0.85rem;
  --background: oklch(0.995 0.003 40);
  --foreground: oklch(0.18 0.035 40);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.18 0.035 40);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.18 0.035 40);
  --primary: oklch(0.60 0.21 40);
  --primary-foreground: oklch(0.99 0.01 40);
  --secondary: oklch(0.96 0.03 42);
  --secondary-foreground: oklch(0.35 0.08 40);
  --muted: oklch(0.965 0.02 42);
  --muted-foreground: oklch(0.52 0.025 40);
  --accent: oklch(0.93 0.06 42);
  --accent-foreground: oklch(0.40 0.12 40);
  --destructive: oklch(0.577 0.245 27.325);
  --destructive-foreground: oklch(0.984 0.003 247.858);
  --success: oklch(0.62 0.15 150);
  --success-foreground: oklch(0.99 0.01 160);
  --warning: oklch(0.76 0.15 75);
  --warning-foreground: oklch(0.28 0.06 75);
  --border: oklch(0.91 0.015 42);
  --input: oklch(0.91 0.015 42);
  --ring: oklch(0.60 0.21 40);
  --chart-1: oklch(0.60 0.21 40);
  --chart-2: oklch(0.72 0.18 42);
  --chart-3: oklch(0.55 0.18 35);
  --chart-4: oklch(0.82 0.16 50);
  --chart-5: oklch(0.50 0.19 38);
  --sidebar: oklch(0.984 0.008 42);
  --sidebar-foreground: oklch(0.20 0.03 40);
  --sidebar-primary: oklch(0.60 0.21 40);
  --sidebar-primary-foreground: oklch(0.99 0.01 40);
  --sidebar-accent: oklch(0.96 0.03 42);
  --sidebar-accent-foreground: oklch(0.35 0.08 40);
  --sidebar-border: oklch(0.91 0.015 42);
  --sidebar-ring: oklch(0.60 0.21 40);

  /* Brand */
  --lp-orange: oklch(0.60 0.21 40);
  --lp-orange-deep: oklch(0.50 0.20 38);
  --lp-orange-light: oklch(0.74 0.18 42);
  --lp-orange-soft: oklch(0.90 0.08 42);
  --lp-tint: oklch(0.97 0.02 42);
  /* Dark surfaces (warm near-black) */
  --lp-surface-deep: oklch(0.10 0.01 40);
  --lp-surface: oklch(0.16 0.015 40);
  --lp-foreground: oklch(0.98 0.005 42);
  --lp-muted: oklch(0.65 0.02 42);

  /* Gradients & shadows */
  --gradient-brand: linear-gradient(135deg, var(--lp-orange-deep) 0%, oklch(0.62 0.20 40) 55%, var(--lp-orange-light) 130%);
  --gradient-hero: radial-gradient(1200px 600px at 80% -10%, color-mix(in oklab, var(--lp-orange-light) 24%, transparent), transparent 60%), radial-gradient(900px 500px at 0% 0%, color-mix(in oklab, var(--lp-orange) 16%, transparent), transparent 55%);
  --gradient-mint: linear-gradient(135deg, var(--lp-orange-light) 0%, oklch(0.70 0.18 45) 100%);
  --shadow-soft: 0 1px 2px oklch(0.5 0.1 40 / 0.05), 0 8px 24px oklch(0.5 0.1 40 / 0.08);
  --shadow-elevated: 0 20px 50px -20px oklch(0.5 0.12 40 / 0.3);
  --shadow-glow-mint: 0 18px 50px -18px color-mix(in oklab, var(--lp-orange-light) 55%, transparent);
}

.dark {
  --background: oklch(0.10 0.01 40);
  --foreground: oklch(0.98 0.005 42);
  --card: oklch(0.15 0.012 40);
  --card-foreground: oklch(0.98 0.005 42);
  --popover: oklch(0.15 0.012 40);
  --popover-foreground: oklch(0.98 0.005 42);
  --primary: oklch(0.72 0.20 41);
  --primary-foreground: oklch(0.10 0.02 40);
  --secondary: oklch(0.20 0.018 40);
  --secondary-foreground: oklch(0.98 0.005 42);
  --muted: oklch(0.20 0.018 40);
  --muted-foreground: oklch(0.65 0.02 40);
  --accent: oklch(0.20 0.018 40);
  --accent-foreground: oklch(0.98 0.005 42);
  --destructive: oklch(0.704 0.191 22.216);
  --destructive-foreground: oklch(0.984 0.003 247.858);
  --success: oklch(0.72 0.16 152);
  --success-foreground: oklch(0.12 0.02 160);
  --warning: oklch(0.82 0.15 80);
  --warning-foreground: oklch(0.2 0.04 80);
  --border: oklch(1 0 0 / 10%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.72 0.20 41);
  --sidebar: oklch(0.15 0.012 40);
  --sidebar-foreground: oklch(0.98 0.005 42);
  --sidebar-primary: oklch(0.72 0.20 41);
  --sidebar-primary-foreground: oklch(0.10 0.02 40);
  --sidebar-accent: oklch(0.20 0.018 40);
  --sidebar-accent-foreground: oklch(0.98 0.005 42);
  --sidebar-border: oklch(1 0 0 / 10%);
  --sidebar-ring: oklch(0.72 0.20 41);
  --lp-tint: oklch(0.18 0.025 40);
}

@layer base {
  * {
    border-color: var(--color-border);
  }

  body {
    background-color: var(--color-background);
    color: var(--color-foreground);
    font-family: var(--font-sans);
    -webkit-font-smoothing: antialiased;
  }

  h1, h2, h3, h4, h5 {
    font-family: var(--font-display);
  }
}

@utility text-gradient-brand {
  background-image: var(--gradient-brand);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

@utility bg-gradient-brand {
  background-image: var(--gradient-brand);
}

@utility bg-gradient-hero {
  background-image: var(--gradient-hero);
}

@utility shadow-elevated {
  box-shadow: var(--shadow-elevated);
}

@utility shadow-soft {
  box-shadow: var(--shadow-soft);
}

@utility shadow-glow-mint {
  box-shadow: var(--shadow-glow-mint);
}

@keyframes ultra-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-14px); }
}

@keyframes ultra-marquee {
  from { transform: translateX(0); }
  to { transform: translateX(-50%); }
}

@utility animate-ultra-float {
  animation: ultra-float 6s ease-in-out infinite;
}

@utility animate-marquee {
  animation: ultra-marquee 28s linear infinite;
}

@keyframes ultra-ripple {
  0% {
    transform: scale(0.4);
    opacity: 0;
  }
  20% {
    opacity: 0.9;
  }
  100% {
    transform: scale(1.15);
    opacity: 0;
  }
}

@utility animate-ultra-ripple {
  animation: ultra-ripple 3.5s ease-out infinite;
}

@keyframes ultra-pop {
  0% { transform: scale(0.3); opacity: 0; }
  60% { transform: scale(1.12); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}

@utility animate-pop {
  animation: ultra-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

@keyframes ultra-ping-slow {
  0% { transform: scale(0.9); opacity: 0.7; }
  80%, 100% { transform: scale(1.7); opacity: 0; }
}

@utility animate-ping-slow {
  animation: ultra-ping-slow 1.6s cubic-bezier(0, 0, 0.2, 1) infinite;
}
```

- [ ] **Step 2: Verificar build não quebrou**

```bash
npx vite build 2>&1 | grep -iE "error during|✓ built" | tail -3
```

Esperado: `✓ built` (duas ou três linhas).

- [ ] **Step 3: Commit**

```bash
git add src/styles.css
git commit -m "feat(rebrand): paleta laranja + dark mode premium preto"
```

---

## Task 3: Substituir texto "UltraPay" → "LaranjaPay" em toda a base

**Files:** 34 arquivos TSX/TS com ocorrências de "UltraPay"

- [ ] **Step 1: sed em massa — texto de marca**

```bash
# Substituição principal
grep -rl "UltraPay\|Ultra Pay\|ultrapay" src/ --include="*.tsx" --include="*.ts" | \
  xargs sed -i '' \
    -e 's/UltraPay/LaranjaPay/g' \
    -e 's/Ultra Pay/Laranja Pay/g'

# "ultrapay" minúsculo em strings literais (não em caminhos de import — já tratado na Task 1)
# Apenas em valores de string visíveis (src/lib/session.ts, etc.)
grep -rn '"ultrapay"' src/ --include="*.tsx" --include="*.ts"
```

Para qualquer resultado do grep acima, substituir `"ultrapay"` → `"laranajapay"` manualmente ou com sed adicional.

- [ ] **Step 2: Atualizar meta tags em __root.tsx**

```bash
sed -i '' \
  -e 's/UltraPay - Seu Geteway Simplificado/LaranjaPay - Seu Gateway Simplificado/g' \
  src/routes/__root.tsx
```

(Aproveitar para corrigir "Geteway" → "Gateway" que estava com typo.)

- [ ] **Step 3: Verificar zero ocorrências restantes**

```bash
grep -rn "UltraPay\|Ultra Pay" src/ --include="*.tsx" --include="*.ts"
```

Esperado: zero resultados.

- [ ] **Step 4: Commit**

```bash
git add -u
git commit -m "feat(rebrand): UltraPay → LaranjaPay em todos os textos"
```

---

## Task 4: Substituir classes ultra-* → lp-* em TSX

**Files:** 25 arquivos TSX com tokens de cor no className

- [ ] **Step 1: sed em massa — tokens de cor (ordem importa: específico antes de genérico)**

```bash
grep -rl "ultra-blue\|ultra-mint\|ultra-surface\|ultra-tint\|ultra-foreground\|ultra-muted" \
  src/ --include="*.tsx" --include="*.ts" | \
  xargs sed -i '' \
    -e 's/ultra-blue-deep/lp-orange-deep/g' \
    -e 's/ultra-blue/lp-orange/g' \
    -e 's/ultra-mint-soft/lp-orange-soft/g' \
    -e 's/ultra-mint/lp-orange-light/g' \
    -e 's/ultra-surface-deep/lp-surface-deep/g' \
    -e 's/ultra-surface/lp-surface/g' \
    -e 's/ultra-foreground/lp-foreground/g' \
    -e 's/ultra-muted/lp-muted/g' \
    -e 's/ultra-tint/lp-tint/g'
```

**Atenção:** A ordem dentro do `-e` é crítica. `ultra-blue-deep` ANTES de `ultra-blue`, e `ultra-mint-soft` ANTES de `ultra-mint`. Se invertido, vai gerar `lp-orange-deep` → `lp-orange-deep` correto, mas `ultra-blue` vai virar `lp-orange` antes de chegar no `-deep`.

- [ ] **Step 2: Verificar zero ocorrências de tokens antigos**

```bash
grep -rn "ultra-blue\|ultra-mint\|ultra-surface\|ultra-tint\|ultra-foreground\|ultra-muted" \
  src/ --include="*.tsx" --include="*.ts" --include="*.css"
```

Esperado: zero resultados.

- [ ] **Step 3: Commit**

```bash
git add -u
git commit -m "feat(rebrand): tokens ultra-* → lp-* em todos os componentes"
```

---

## Task 5: Username reservado + verificação final

**Files:**
- Modify: `src/domain/username.ts`

- [ ] **Step 1: Adicionar 'laranajapay' aos usernames reservados**

Em `src/domain/username.ts`, linha 2, adicionar `'laranajapay'` na lista:

```typescript
export const USERNAME_RESERVED = [
  'admin', 'suporte', 'ultrapay', 'laranajapay', 'ajuda', 'root', 'contato',
  'api', 'www', 'system', 'oficial', 'help', 'support',
] as const;
```

- [ ] **Step 2: tsc limpo**

```bash
npx tsc --noEmit 2>&1 | grep "error TS" | grep -v "vite.config"
```

Esperado: zero resultados (sem erros TypeScript).

- [ ] **Step 3: Build limpo**

```bash
npx vite build 2>&1 | grep -iE "error during|✓ built" | tail -3
```

Esperado: `✓ built` (duas ou três linhas).

- [ ] **Step 4: Grep final — zero resíduos de marca antiga**

```bash
echo "=== UltraPay text ===" && \
grep -rn "UltraPay\|Ultra Pay" src/ --include="*.tsx" --include="*.ts" && \
echo "=== ultra-* tokens ===" && \
grep -rn "ultra-blue\|ultra-mint\|ultra-surface\|ultra-tint\|ultra-foreground\|ultra-muted" \
  src/ --include="*.tsx" --include="*.ts" --include="*.css" && \
echo "=== old asset imports ===" && \
grep -rn "ultrapay-logo\|ultrapay-icon\|ultrapayLogo\|ultrapayIcon" \
  src/ --include="*.tsx" --include="*.ts" && \
echo "DONE — se chegou aqui sem output acima, rebrand completo"
```

Esperado: apenas as linhas com `===` e `DONE` — sem nenhuma linha de resultado.

- [ ] **Step 5: Commit final**

```bash
git add src/domain/username.ts
git commit -m "feat(rebrand): laranajapay reservado + verificação final completa"
```

---

## Cobertura do spec

- §2 Paleta/tokens → Task 2. §3 Assets → Task 1. §4.1 Texto → Task 3. §4.2 Classes TSX → Task 4. §4.3 Meta → Task 3 step 2. §5 Arquivos modificados → Tasks 1-4. §6 Fora de escopo (fontes, animações, loader) → não tocado. §7 Verificação → Task 5.

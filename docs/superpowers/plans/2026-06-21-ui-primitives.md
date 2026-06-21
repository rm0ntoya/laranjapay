# Kit de Primitivos de UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-skinar 6 primitivos shadcn existentes para a linguagem visual do LaranjaPay, criar 4 componentes compostos (`Field`, `EmptyState`, `PageHeader`, `StatCard`) com testes, e migrar 3 telas-vitrine (`app.links.index.tsx`, `app.index.tsx`, `app.produtos.tsx`) para consumi-los — eliminando o `<input>`/`<button>`/`<div>` cru e dando aparência consistente/profissional.

**Architecture:** Tudo em `src/components/ui/`. Re-skin é mudança de classes Tailwind dentro dos primitivos (assinatura/exports inalterados → baixo risco, ~9 consumidores atuais). Compostos são construídos sobre os primitivos re-skinados + tokens oklch existentes (`--primary`, `--success`, `--warning`, `--destructive`, `--muted-foreground`, `--border`) e utilitários (`bg-gradient-brand`, `shadow-soft`, `shadow-elevated`). Migração das telas é troca visual pura — nenhuma query/mutation/estado/rota muda.

**Tech Stack:** React, Tailwind CSS v4 (utilitários `@utility` em `src/styles.css`), `class-variance-authority` (cva — já usado em `button.tsx`/`badge.tsx`), `lucide-react` (ícones + tipo `LucideIcon`), `cn()` de `@/lib/utils` (clsx + tailwind-merge), Vitest + `@testing-library/react` + jsdom (já instalados; testes `.tsx` cobertos pelo glob de `vitest.config.ts`; ambiente jsdom via header `// @vitest-environment jsdom`).

## Global Constraints

- Nenhuma mudança em `src/styles.css` / tokens oklch — já corretos.
- Nenhuma lib nova — só `cva`, `lucide-react`, `cn` já presentes.
- Re-skin não altera assinatura/exports dos primitivos — só classes Tailwind internas.
- Nenhuma cor hardcoded (hex/oklch) nos componentes — só classes de token (`bg-primary`, `text-success`, `border-border`, `bg-destructive/12`, etc.) e utilitários (`bg-gradient-brand`, `shadow-soft`, `shadow-elevated`).
- Linguagem visual (valores exatos): input/button `rounded-xl` + `h-11`; card `rounded-2xl`; foco `focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background`; botão brand `bg-gradient-brand text-primary-foreground shadow-soft hover:shadow-elevated active:scale-[0.98]`; valor numérico `tabular-nums tracking-tight`; badge pill `rounded-full bg-{cor}/12 text-{cor}`.
- Migração das telas = troca visual; zero mudança de lógica.
- Toque ≥44px (a11y): `h-11` (44px) em controles e botões `default`.
- Testes de composto: 1 arquivo por composto, `@testing-library/react`, header `// @vitest-environment jsdom`.

---

### Task 1: Re-skin dos 6 primitivos

**Files:**
- Modify: `src/components/ui/button.tsx`
- Modify: `src/components/ui/input.tsx`
- Modify: `src/components/ui/textarea.tsx`
- Modify: `src/components/ui/badge.tsx`
- Modify: `src/components/ui/label.tsx`
- Modify: `src/components/ui/select.tsx` (só `SelectTrigger`)

**Interfaces:**
- Consumes: tokens/utilitários de `src/styles.css` (já existentes).
- Produces: `Button` com variante nova `brand` e `buttonVariants` re-skinado; `Input`/`Textarea`/`Badge` (variantes novas `success`/`warning`/`neutral`)/`Label`/`SelectTrigger` re-skinados. Assinaturas e nomes de export inalterados — consumidos pelas Tasks 2-8.

- [ ] **Step 1: Confirmar baseline de tipos**

Run: `npx tsc --noEmit 2>&1 | grep -iE "components/ui/(button|input|textarea|badge|label|select)" || echo "OK: baseline limpo nestes arquivos"`
Expected: `OK: baseline limpo nestes arquivos`

- [ ] **Step 2: Re-skinar `button.tsx`**

Substitua o conteúdo completo de `src/components/ui/button.tsx` por:

```tsx
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium cursor-pointer transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        brand: "bg-gradient-brand text-primary-foreground shadow-soft hover:shadow-elevated",
        default: "bg-primary text-primary-foreground shadow-soft hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground shadow-soft hover:bg-destructive/90",
        outline: "border border-border bg-background hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-4 py-2.5",
        sm: "h-9 rounded-lg px-3 text-xs",
        lg: "h-12 rounded-xl px-8",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
```

- [ ] **Step 3: Re-skinar `input.tsx`**

Substitua o conteúdo completo de `src/components/ui/input.tsx` por:

```tsx
import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
```

- [ ] **Step 4: Re-skinar `textarea.tsx`**

Substitua o conteúdo completo de `src/components/ui/textarea.tsx` por:

```tsx
import * as React from "react";

import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(
          "flex min-h-20 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";

export { Textarea };
```

- [ ] **Step 5: Re-skinar `badge.tsx` (variantes semânticas pill)**

Substitua o conteúdo completo de `src/components/ui/badge.tsx` por:

```tsx
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border border-transparent px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring/40 focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-secondary text-secondary-foreground",
        success: "bg-success/12 text-success",
        warning: "bg-warning/12 text-warning",
        destructive: "bg-destructive/12 text-destructive",
        neutral: "bg-muted text-muted-foreground",
        outline: "border-border text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
```

- [ ] **Step 6: Re-skinar `label.tsx`**

Substitua o conteúdo completo de `src/components/ui/label.tsx` por:

```tsx
"use client";

import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const labelVariants = cva(
  "text-sm font-medium leading-none text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
);

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & VariantProps<typeof labelVariants>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root ref={ref} className={cn(labelVariants(), className)} {...props} />
));
Label.displayName = LabelPrimitive.Root.displayName;

export { Label };
```

- [ ] **Step 7: Re-skinar só o `SelectTrigger` em `select.tsx`**

Em `src/components/ui/select.tsx`, substitua o bloco de `className` do `SelectTrigger`:
```tsx
    className={cn(
      "flex h-9 w-full items-center justify-between whitespace-nowrap rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm ring-offset-background cursor-pointer data-[placeholder]:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1",
      className,
    )}
```
por:
```tsx
    className={cn(
      "flex h-11 w-full items-center justify-between whitespace-nowrap rounded-xl border border-border bg-background px-4 py-2.5 text-sm shadow-sm ring-offset-background cursor-pointer data-[placeholder]:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1",
      className,
    )}
```

(Demais subcomponentes do Select — `SelectContent`/`SelectItem`/etc. — não mudam.)

- [ ] **Step 8: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -iE "components/ui/(button|input|textarea|badge|label|select)" || echo "OK: sem erros novos"`
Expected: `OK: sem erros novos`

- [ ] **Step 9: Rodar a suite completa (garantir zero regressão nos ~9 consumidores atuais)**

Run: `npm test`
Expected: PASS (todos — nenhum teste depende das classes internas dos primitivos).

- [ ] **Step 10: Commit**

```bash
git add src/components/ui/button.tsx src/components/ui/input.tsx src/components/ui/textarea.tsx src/components/ui/badge.tsx src/components/ui/label.tsx src/components/ui/select.tsx
git commit -m "feat(ui): re-skin primitivos (button brand/input/textarea/badge pill/label/select) p/ marca Laranja"
```

---

### Task 2: Composto `Field`

**Files:**
- Create: `src/components/ui/field.tsx`
- Test: `src/components/ui/field.test.tsx`

**Interfaces:**
- Consumes: `Label` de `@/components/ui/label` (Task 1).
- Produces: `Field` — `({ label: string; htmlFor?: string; optional?: boolean; error?: string; hint?: string; children: React.ReactNode; className?: string }) => JSX.Element`. Consumido pelas Tasks 6-8.

- [ ] **Step 1: Escrever o teste que falha**

Crie `src/components/ui/field.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Field } from './field';

afterEach(() => cleanup());

describe('Field', () => {
  it('renderiza o label e o controle filho', () => {
    render(<Field label="Nome" htmlFor="nome"><input id="nome" /></Field>);
    expect(screen.getByText('Nome')).toBeTruthy();
    expect(screen.getByLabelText('Nome')).toBeTruthy();
  });

  it('mostra "(opcional)" quando optional', () => {
    render(<Field label="Email" optional><input /></Field>);
    expect(screen.getByText('(opcional)')).toBeTruthy();
  });

  it('renderiza o erro quando presente', () => {
    render(<Field label="CPF" error="CPF inválido"><input /></Field>);
    expect(screen.getByText('CPF inválido')).toBeTruthy();
  });

  it('renderiza o hint quando presente e sem erro', () => {
    render(<Field label="Senha" hint="Mínimo 8 caracteres"><input /></Field>);
    expect(screen.getByText('Mínimo 8 caracteres')).toBeTruthy();
  });

  it('erro tem precedência sobre hint', () => {
    render(<Field label="X" error="erro" hint="dica"><input /></Field>);
    expect(screen.getByText('erro')).toBeTruthy();
    expect(screen.queryByText('dica')).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar o teste — falha**

Run: `npm test -- src/components/ui/field.test.tsx`
Expected: FAIL — `Field` não existe (erro de import).

- [ ] **Step 3: Implementar `field.tsx`**

Crie `src/components/ui/field.tsx`:

```tsx
import * as React from "react";

import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

export interface FieldProps {
  label: string;
  htmlFor?: string;
  optional?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}

export function Field({ label, htmlFor, optional, error, hint, children, className }: FieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {optional && <span className="ml-1 font-normal text-muted-foreground">(opcional)</span>}
      </Label>
      {children}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 4: Rodar o teste — passa**

Run: `npm test -- src/components/ui/field.test.tsx`
Expected: PASS (5 testes).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/field.tsx src/components/ui/field.test.tsx
git commit -m "feat(ui): composto Field (label fixa + helper/erro por campo)"
```

---

### Task 3: Composto `EmptyState`

**Files:**
- Create: `src/components/ui/empty-state.tsx`
- Test: `src/components/ui/empty-state.test.tsx`

**Interfaces:**
- Consumes: tipo `LucideIcon` de `lucide-react`.
- Produces: `EmptyState` — `({ icon: LucideIcon; title: string; description?: string; action?: React.ReactNode; className?: string }) => JSX.Element`. Consumido pelas Tasks 6, 8.

- [ ] **Step 1: Escrever o teste que falha**

Crie `src/components/ui/empty-state.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Package } from 'lucide-react';
import { EmptyState } from './empty-state';

afterEach(() => cleanup());

describe('EmptyState', () => {
  it('renderiza title e description', () => {
    render(<EmptyState icon={Package} title="Nada aqui" description="Crie o primeiro." />);
    expect(screen.getByText('Nada aqui')).toBeTruthy();
    expect(screen.getByText('Crie o primeiro.')).toBeTruthy();
  });

  it('renderiza a action quando presente', () => {
    render(<EmptyState icon={Package} title="Vazio" action={<button>Criar</button>} />);
    expect(screen.getByText('Criar')).toBeTruthy();
  });

  it('não renderiza description quando ausente', () => {
    render(<EmptyState icon={Package} title="Só título" />);
    expect(screen.getByText('Só título')).toBeTruthy();
    expect(screen.queryByText('Crie o primeiro.')).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar o teste — falha**

Run: `npm test -- src/components/ui/empty-state.test.tsx`
Expected: FAIL — `EmptyState` não existe.

- [ ] **Step 3: Implementar `empty-state.tsx`**

Crie `src/components/ui/empty-state.tsx`:

```tsx
import * as React from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("grid place-items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center", className)}>
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
        <Icon className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {description && <p className="mx-auto max-w-sm text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
```

- [ ] **Step 4: Rodar o teste — passa**

Run: `npm test -- src/components/ui/empty-state.test.tsx`
Expected: PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/empty-state.tsx src/components/ui/empty-state.test.tsx
git commit -m "feat(ui): composto EmptyState (ícone + título + descrição + ação)"
```

---

### Task 4: Composto `PageHeader`

**Files:**
- Create: `src/components/ui/page-header.tsx`
- Test: `src/components/ui/page-header.test.tsx`

**Interfaces:**
- Produces: `PageHeader` — `({ title: string; subtitle?: string; actions?: React.ReactNode; className?: string }) => JSX.Element`. Consumido pelas Tasks 7, 8.

- [ ] **Step 1: Escrever o teste que falha**

Crie `src/components/ui/page-header.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { PageHeader } from './page-header';

afterEach(() => cleanup());

describe('PageHeader', () => {
  it('renderiza title e subtitle', () => {
    render(<PageHeader title="Produtos" subtitle="Gerencie seus produtos" />);
    expect(screen.getByText('Produtos')).toBeTruthy();
    expect(screen.getByText('Gerencie seus produtos')).toBeTruthy();
  });

  it('renderiza actions quando presente', () => {
    render(<PageHeader title="X" actions={<button>Novo</button>} />);
    expect(screen.getByText('Novo')).toBeTruthy();
  });

  it('não renderiza subtitle quando ausente', () => {
    render(<PageHeader title="Só título" />);
    expect(screen.getByText('Só título')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Rodar o teste — falha**

Run: `npm test -- src/components/ui/page-header.test.tsx`
Expected: FAIL — `PageHeader` não existe.

- [ ] **Step 3: Implementar `page-header.tsx`**

Crie `src/components/ui/page-header.tsx`:

```tsx
import * as React from "react";

import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-4", className)}>
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </div>
  );
}
```

- [ ] **Step 4: Rodar o teste — passa**

Run: `npm test -- src/components/ui/page-header.test.tsx`
Expected: PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/page-header.tsx src/components/ui/page-header.test.tsx
git commit -m "feat(ui): composto PageHeader (título Sora + subtítulo + slot de ações)"
```

---

### Task 5: Composto `StatCard`

**Files:**
- Create: `src/components/ui/stat-card.tsx`
- Test: `src/components/ui/stat-card.test.tsx`

**Interfaces:**
- Consumes: tipo `LucideIcon` de `lucide-react`; ícones `ArrowUpRight`/`ArrowDownRight` de `lucide-react`.
- Produces: `StatCard` — `({ label: string; value: string; sub?: string; delta?: { value: string; direction: 'up' | 'down' }; icon?: LucideIcon; className?: string }) => JSX.Element`. Consumido pelas Tasks 6, 7.

(`sub` é texto auxiliar neutro — usado pelo dashboard, cujo dado é `{ label, valor, sub, icon }`. `delta` é o trend colorido opcional. Ambos opcionais e independentes.)

- [ ] **Step 1: Escrever o teste que falha**

Crie `src/components/ui/stat-card.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Wallet } from 'lucide-react';
import { StatCard } from './stat-card';

afterEach(() => cleanup());

describe('StatCard', () => {
  it('renderiza label e value', () => {
    render(<StatCard label="Saldo" value="R$ 1.000" />);
    expect(screen.getByText('Saldo')).toBeTruthy();
    expect(screen.getByText('R$ 1.000')).toBeTruthy();
  });

  it('renderiza sub quando presente', () => {
    render(<StatCard label="X" value="10" sub="No período" />);
    expect(screen.getByText('No período')).toBeTruthy();
  });

  it('renderiza delta up com texto', () => {
    render(<StatCard label="X" value="10" delta={{ value: "+12%", direction: "up" }} />);
    expect(screen.getByText('+12%')).toBeTruthy();
  });

  it('renderiza delta down com texto', () => {
    render(<StatCard label="X" value="10" delta={{ value: "-5%", direction: "down" }} />);
    expect(screen.getByText('-5%')).toBeTruthy();
  });

  it('renderiza ícone quando presente', () => {
    const { container } = render(<StatCard label="X" value="10" icon={Wallet} />);
    expect(container.querySelector('svg')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Rodar o teste — falha**

Run: `npm test -- src/components/ui/stat-card.test.tsx`
Expected: FAIL — `StatCard` não existe.

- [ ] **Step 3: Implementar `stat-card.tsx`**

Crie `src/components/ui/stat-card.tsx`:

```tsx
import * as React from "react";
import { ArrowUpRight, ArrowDownRight, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export interface StatCardProps {
  label: string;
  value: string;
  sub?: string;
  delta?: { value: string; direction: "up" | "down" };
  icon?: LucideIcon;
  className?: string;
}

export function StatCard({ label, value, sub, delta, icon: Icon, className }: StatCardProps) {
  const DeltaIcon = delta?.direction === "down" ? ArrowDownRight : ArrowUpRight;
  return (
    <div className={cn("rounded-2xl border border-border bg-card p-5 shadow-soft", className)}>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        {Icon && (
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-lp-orange-light/15 text-lp-orange-deep">
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-foreground">{value}</p>
      {delta && (
        <p className={cn("mt-1 inline-flex items-center gap-1 text-xs font-medium", delta.direction === "down" ? "text-destructive" : "text-success")}>
          <DeltaIcon className="h-3.5 w-3.5" /> {delta.value}
        </p>
      )}
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
```

- [ ] **Step 4: Rodar o teste — passa**

Run: `npm test -- src/components/ui/stat-card.test.tsx`
Expected: PASS (5 testes).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/stat-card.tsx src/components/ui/stat-card.test.tsx
git commit -m "feat(ui): composto StatCard (valor tabular-nums + sub/delta + ícone)"
```

---

### Task 6: Migrar `app.links.index.tsx`

**Files:**
- Modify: `src/routes/app.links.index.tsx`

**Interfaces:**
- Consumes: `Button` (variante `brand`, `asChild`) de `@/components/ui/button` (Task 1); `Badge` (variantes `success`/`neutral`) de `@/components/ui/badge` (Task 1); `Input` de `@/components/ui/input` (Task 1); `StatCard` de `@/components/ui/stat-card` (Task 5); `EmptyState` de `@/components/ui/empty-state` (Task 3).

- [ ] **Step 1: Substituir o conteúdo completo do arquivo**

Substitua `src/routes/app.links.index.tsx` por:

```tsx
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2, Plus, Copy, Check, CheckCircle2, PauseCircle, PlayCircle, CreditCard, Search } from "lucide-react";
import { listarLinksFn, pausarLinkFn, ativarLinkFn } from "@/lib/api/payment-link.functions";
import { centsToReais } from "@/adapters/money";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/links/")({
  head: () => ({ meta: [{ title: "Link de pagamento — LaranjaPay" }] }),
  component: LinksPage,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

function LinksPage() {
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const { data: links = [], isLoading } = useQuery({ queryKey: ["payment-links"], queryFn: () => listarLinksFn() });

  const pausar = useMutation({ mutationFn: (id: string) => pausarLinkFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["payment-links"] }) });
  const ativar = useMutation({ mutationFn: (id: string) => ativarLinkFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["payment-links"] }) });

  const filtered = links.filter((l) => l.title.toLowerCase().includes(query.toLowerCase()));
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const copy = (slug: string) => {
    navigator.clipboard?.writeText(`${origin}/pay/${slug}`);
    setCopied(slug);
    setTimeout(() => setCopied(null), 1500);
  };

  const stats = [
    { label: "Total de links", value: String(links.length), icon: Link2 },
    { label: "Ativos", value: String(links.filter((l) => l.status === "active").length), icon: CheckCircle2 },
    { label: "Pagamentos", value: String(links.reduce((s, l) => s + l.usedCount, 0)), icon: CreditCard },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Crie links PIX com checkout personalizado.</p>
        <Button asChild variant="brand">
          <Link to="/app/links/novo"><Plus className="h-4 w-4" /> Novo link</Link>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <StatCard key={s.label} label={s.label} value={s.value} icon={s.icon} />
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar link..." className="pl-10" />
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Link2} title="Nenhum link ainda" description="Crie o primeiro link de pagamento." />
      ) : (
        <ul className="space-y-2">
          {filtered.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold text-foreground">{l.title}</p>
                  <Badge variant={l.status === "active" ? "success" : "neutral"}>
                    {l.status === "active" ? "Ativo" : "Pausado"}
                  </Badge>
                </div>
                <p className="truncate text-xs text-muted-foreground">{origin}/pay/{l.slug}</p>
                <p className="mt-1 text-xs text-muted-foreground">{l.usedCount} pagamento(s){l.amountCents ? ` · ${brl(l.amountCents)}` : ""}</p>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => copy(l.slug)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Copiar link">
                  {copied === l.slug ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
                </button>
                {l.status === "active" ? (
                  <button onClick={() => pausar.mutate(l.id)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Pausar"><PauseCircle className="h-4 w-4" /></button>
                ) : (
                  <button onClick={() => ativar.mutate(l.id)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Ativar"><PlayCircle className="h-4 w-4" /></button>
                )}
                <Link to="/app/links/$linkId" params={{ linkId: l.id }} className="rounded-lg px-3 py-2 text-sm font-medium text-lp-orange hover:bg-muted">Editar</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

(Mudanças: `StatCard` substitui os 3 cards de métrica crus; `Button asChild variant="brand"` substitui o `<Link>` estilizado à mão; `Input` com `pl-10` substitui o `<input>` cru de busca — ícone de busca ganha `z-10` para ficar sobre o input; `Badge` substitui os spans de status com cor de token `success`/`neutral`; `EmptyState` substitui o bloco vazio cru; `text-emerald-600` do check de cópia → `text-success`. Lógica/queries/mutations/rotas intactas.)

- [ ] **Step 2: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -i "app.links.index" || echo "OK: sem erros"`
Expected: `OK: sem erros`

- [ ] **Step 3: Rodar a suite completa**

Run: `npm test`
Expected: PASS (nenhum teste cobre esta rota diretamente; confirma que nada quebrou).

- [ ] **Step 4: Verificação manual**

Run: `npm run dev`

No browser (ou Playwright MCP), em `/app/links`:
- Sem links: `EmptyState` com ícone, título "Nenhum link ainda", descrição.
- Com links: 3 `StatCard`s no grid; `Badge` verde "Ativo" / cinza "Pausado"; botão "Novo link" com gradiente laranja + sombra elevada no hover; busca filtra.
- Pausar/ativar um link alterna o badge.

Pare o dev server.

- [ ] **Step 5: Commit**

```bash
git add src/routes/app.links.index.tsx
git commit -m "feat(ui): migra app.links para StatCard/Button brand/Badge/Input/EmptyState"
```

---

### Task 7: Migrar `app.index.tsx` (dashboard — cards de métrica + cabeçalho)

**Files:**
- Modify: `src/routes/app.index.tsx`

**Interfaces:**
- Consumes: `StatCard` de `@/components/ui/stat-card` (Task 5). Usa o shape de `dashboardStats`: `{ label: string; valor: string; sub: string; icon: 'receivable'|'ticket'|'daily'|'count' }` mapeado via `statIcons`.

- [ ] **Step 1: Adicionar o import de `StatCard`**

Em `src/routes/app.index.tsx`, após a linha:
```tsx
import { getDashboardFn } from "@/lib/api/dashboard.functions";
```
adicione:
```tsx
import { StatCard } from "@/components/ui/stat-card";
```

- [ ] **Step 2: Substituir o grid de cards de métrica por `StatCard`**

Substitua o bloco:
```tsx
      {/* Metric cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dashboardStats.map((s) => {
          const Icon = statIcons[s.icon];
          return (
            <div key={s.label} className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-lp-orange-light/15 text-lp-orange-deep">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-foreground">{s.valor}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{s.sub}</p>
            </div>
          );
        })}
      </div>
```
por:
```tsx
      {/* Metric cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dashboardStats.map((s) => (
          <StatCard key={s.label} label={s.label} value={s.valor} sub={s.sub} icon={statIcons[s.icon]} />
        ))}
      </div>
```

- [ ] **Step 3: Trocar o cabeçalho cru por hierarquia consistente**

Substitua o bloco:
```tsx
      <div>
        <p className="text-xl font-bold text-foreground">Olá, {user.primeiroNome}</p>
        <p className="text-sm text-muted-foreground">{hoje}</p>
      </div>
```
por:
```tsx
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">Olá, {user.primeiroNome}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{hoje}</p>
      </div>
```

(O cartão de saldo, quick actions, fluxo diário, saldos por moeda e atividade recente ficam como estão — são layouts ricos específicos, não primitivos genéricos; fora do escopo desta migração que foca em cards de métrica + cabeçalho. Não use `PageHeader` aqui porque o dashboard não tem ação no topo e o `<h1>` simples basta — `PageHeader` é para telas com slot de ações como produtos.)

- [ ] **Step 4: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -i "app.index" || echo "OK: sem erros"`
Expected: `OK: sem erros`

- [ ] **Step 5: Rodar a suite completa**

Run: `npm test`
Expected: PASS.

- [ ] **Step 6: Verificação manual**

Run: `npm run dev`

No browser (ou Playwright MCP), em `/app`:
- 4 `StatCard`s no grid (`label`, `valor` em `tabular-nums` grande, `sub` em muted, ícone em pill laranja).
- Cabeçalho "Olá, {nome}" em Sora `text-2xl`.
- Restante do dashboard (saldo, quick actions, gráfico) inalterado.

Pare o dev server.

- [ ] **Step 7: Commit**

```bash
git add src/routes/app.index.tsx
git commit -m "feat(ui): migra cards de métrica do dashboard para StatCard + cabeçalho Sora"
```

---

### Task 8: Migrar `app.produtos.tsx`

**Files:**
- Modify: `src/routes/app.produtos.tsx`

**Interfaces:**
- Consumes: `PageHeader` (Task 4), `Field` (Task 2), `Input`/`Textarea`/`Button` brand (Task 1), `EmptyState` (Task 3).

> **Nota de arquitetura:** o plano `2026-06-21-product-offer-architecture.md` (pendente) reescreve este arquivo por completo (remove o campo de preço, adiciona navegação por produto). Quando aquele plano executar, suas tasks de UI (4 e 5) devem ser **re-authoradas consumindo estes mesmos primitivos** (`Field`/`EmptyState`/`PageHeader`/`Button brand`) — a versão migrada aqui é a base. Esta task entrega valor imediato (a tela atual fica polida já) e serve de terceira vitrine do padrão.

- [ ] **Step 1: Substituir o conteúdo completo do arquivo**

Substitua `src/routes/app.produtos.tsx` por:

```tsx
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { listarProdutosFn, criarProdutoFn, arquivarProdutoFn } from "@/lib/api/product.functions";
import { centsToReais } from "@/adapters/money";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/produtos")({
  head: () => ({ meta: [{ title: "Produtos — LaranjaPay" }] }),
  component: ProdutosPage,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

function ProdutosPage() {
  const qc = useQueryClient();
  const { data: produtos = [], isLoading } = useQuery({ queryKey: ["produtos"], queryFn: () => listarProdutosFn() });
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");

  const criar = useMutation({
    mutationFn: () => criarProdutoFn({ data: { name, description: description || undefined, priceCents: Math.round(parseFloat(price.replace(",", ".")) * 100) } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["produtos"] }); setName(""); setPrice(""); setDescription(""); toast.success("Produto criado"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar"),
  });
  const arquivar = useMutation({ mutationFn: (id: string) => arquivarProdutoFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["produtos"] }) });

  return (
    <div className="space-y-6">
      <PageHeader title="Produtos" subtitle="Crie produtos para vincular aos seus links de pagamento." />

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_160px_auto] sm:items-end">
          <Field label="Nome do produto" htmlFor="produto-nome">
            <Input id="produto-nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Curso de Marketing" />
          </Field>
          <Field label="Preço (R$)" htmlFor="produto-preco">
            <Input id="produto-preco" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0,00" className="tabular-nums" />
          </Field>
          <Button variant="brand" onClick={() => criar.mutate()} disabled={!name || !price || criar.isPending}>
            {criar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Adicionar
          </Button>
        </div>
        <Field label="Descrição" optional htmlFor="produto-descricao" className="mt-4">
          <Textarea id="produto-descricao" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </Field>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : produtos.length === 0 ? (
        <EmptyState icon={Package} title="Nenhum produto ainda" description="Crie seu primeiro produto acima." />
      ) : (
        <ul className="space-y-2">
          {produtos.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
              <div><p className="font-semibold text-foreground">{p.name}</p>{p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}</div>
              <div className="flex items-center gap-3">
                <span className="font-semibold tabular-nums text-foreground">{brl(p.priceCents)}</span>
                <button onClick={() => arquivar.mutate(p.id)} className="grid h-9 w-9 place-items-center rounded-lg text-destructive hover:bg-muted" title="Excluir"><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

(Mudanças: `PageHeader` no topo; `Field`+`Input`/`Textarea` com labels fixas substituem os inputs placeholder-only; `Button variant="brand"` substitui o botão cru; `EmptyState` substitui o bloco vazio; preço na lista ganha `tabular-nums`. `priceCents` continua no payload — esta é a versão pré-Product/Offer; lógica/mutations intactas.)

- [ ] **Step 2: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -i "app.produtos" || echo "OK: sem erros"`
Expected: `OK: sem erros`

- [ ] **Step 3: Rodar a suite completa**

Run: `npm test`
Expected: PASS.

- [ ] **Step 4: Verificação manual**

Run: `npm run dev`

No browser (ou Playwright MCP), em `/app/produtos`:
- `PageHeader` "Produtos" em Sora com subtítulo.
- Form com labels fixas ("Nome do produto", "Preço (R$)", "Descrição (opcional)") acima de cada input — não placeholder-only.
- Sem produtos: `EmptyState`.
- Criar um produto: aparece na lista com preço em `tabular-nums`.

Pare o dev server.

- [ ] **Step 5: Commit**

```bash
git add src/routes/app.produtos.tsx
git commit -m "feat(ui): migra app.produtos para PageHeader/Field/Input/Textarea/Button brand/EmptyState"
```

---

## Self-Review

**Spec coverage:**
- Re-skin dos 6 primitivos com valores exatos da linguagem visual ✅ (Task 1)
- Variante `brand` no Button, badges semânticos pill, foco reforçado, `h-11`/`rounded-xl` ✅ (Task 1)
- 4 compostos (`Field`, `EmptyState`, `PageHeader`, `StatCard`) com props/render do spec ✅ (Tasks 2-5)
- Testes leves 1/composto, `@testing-library/react` + jsdom header ✅ (Tasks 2-5)
- Migração das 3 telas-vitrine ✅ (Tasks 6-8)
- Integração Product/Offer documentada (re-author tasks 4/5 daquele plano sobre primitivos) ✅ (nota na Task 8)
- Fora de escopo respeitado: nenhuma das ~19 outras telas tocada; `styles.css`/tokens intactos; sem lib nova; checkout não tocado ✅
- Sem cor hardcoded — `text-emerald-600` legado trocado por `text-success` na Task 6 ✅

**Placeholder scan:** nenhum "TBD"/"implementar depois" — todo código completo e literal.

**Type consistency:** `LucideIcon` importado de `lucide-react` em `EmptyState`/`StatCard` (Tasks 3,5) e passado como `s.icon`/`statIcons[s.icon]` nas migrações (Tasks 6,7). `StatCard` props `{ label, value, sub?, delta?, icon? }` — Task 6 usa `label/value/icon`, Task 7 usa `label/value/sub/icon` (refinamento `sub` ancorado no shape real de `dashboardStats`, declarado na interface da Task 5). `Field` props `{ label, htmlFor?, optional?, error?, hint?, children, className? }` (Task 2) usados identicamente na Task 8. `Button variant="brand"` definido na Task 1, consumido com `asChild` (Task 6) e direto (Tasks 6,8). `Badge variant="success"|"neutral"` definido na Task 1, usado na Task 6.

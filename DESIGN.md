# UltraPay — DESIGN.md (Sistema de Design)

> Fonte de verdade visual e de interação do produto. Toda tela, componente e token segue este documento. Stack: **Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui**. Ícones: **Lucide**. Animação: **Framer Motion** (opcional, com `prefers-reduced-motion`).
>
> Direção travada no brainstorming: **Clean Light** — branco, azul confiança `#0b3d91`, espaçoso, bancário. Estilo de base: **Minimalism & Swiss** (grid, alto contraste, função > ornamento; WCAG AAA onde viável).
>
> Referências de componente foram exploradas via 21st.dev (balance card, transaction list, InputOTP, financial dashboard) e adaptadas ao domínio PIX/BRL.

---

## 0. Sumário

1. Princípios
2. Marca e identidade
3. Cor — tokens, semântica, contraste, dark mode
4. Tipografia
5. Espaçamento, grid e layout
6. Raio, borda, sombra e elevação
7. Iconografia
8. Movimento e animação
9. Tokens técnicos (CSS vars + Tailwind + shadcn)
10. Biblioteca de componentes (anatomia, variantes, estados, código)
11. Shells de tela (sidebar/bottom-nav, app shell, onboarding shell)
12. Padrões de dados financeiros (moeda, taxa, números tabulares)
13. Acessibilidade
14. Anti-patterns proibidos
15. Dark mode (roadmap)
16. Checklist de qualidade pré-entrega

---

## 1. Princípios de design

1. **Confiança acima de tudo.** É dinheiro. Cada tela transmite solidez: contraste alto, espaçamento generoso, zero ruído decorativo. Nada "divertido" ou neon.
2. **Clareza de dinheiro.** Valor, taxa e líquido **sempre** explícitos. Nunca esconder custo. "Unclear fees" é anti-pattern proibido (§14).
3. **Uma ação primária por tela.** Um único CTA dominante; ações secundárias subordinadas visualmente.
4. **Função > ornamento (Swiss).** Grid rígido, hierarquia por tamanho/peso/espaço, não por cor sozinha.
5. **Feedback imediato.** Toda ação assíncrona tem os 4 estados: loading (skeleton), vazio (com CTA), erro (com retry), sucesso.
6. **Irreversibilidade sinalizada.** PIX não volta. Toda confirmação de envio avisa e exige a chave de segurança.
7. **Mobile-first, escala pra desktop.** Componentes pensados a partir de 375px; sidebar surge ≥1024px.
8. **Acessível por padrão.** Contraste AA mínimo, foco visível, navegável por teclado, leitor de tela, `prefers-reduced-motion`.

---

## 2. Marca e identidade

- **Nome:** UltraPay. Wordmark em peso **700**, `letter-spacing: -0.02em`, cor primária `#0b3d91`.
- **Símbolo (placeholder até logo final):** monograma "U" ou bolt/seta dentro de quadrado arredondado (raio 8px) com gradiente `#0b3d91 → #1857c4`. **Não** usar emoji jamais.
- **Voz:** direta, sóbria, sem gírias. Mensagens curtas. Em erros: causa + como resolver (nunca "Erro inválido").
- **Tom visual:** "banco digital sério, porém moderno". Branco dominante, azul como âncora de confiança, verde só para entradas/sucesso, vermelho só para saídas/erro.
- **Clear space do logo:** mínimo = altura do "U" em todos os lados.

---

## 3. Cor

### 3.1 Filosofia

Paleta **funcional e semântica**, não decorativa. Azul = marca/ação. Cinzas (escala slate) = estrutura e texto. Verde = entrada/sucesso. Vermelho = saída/erro/destrutivo. Âmbar = pendência/atenção (KYC, aguardando). **Nunca** roxo/rosa gradiente "de IA".

### 3.2 Tokens base (hex = fonte de verdade)

| Token | Hex | Uso |
|---|---|---|
| `brand/900` | `#082c6b` | Azul mais escuro (pressed, texto sobre claro) |
| `brand/700` (**primary**) | `#0b3d91` | Cor primária: CTAs, links, ativo, logo |
| `brand/600` | `#1857c4` | Hover de gradiente, info |
| `brand/500` | `#2f6fe0` | Acentos claros |
| `brand/100` | `#eaf1fd` | Fundo de item ativo, chips |
| `brand/50` | `#f3f7fe` | Hover sutil |
| `bg` (background) | `#f5f8fc` | Fundo da aplicação |
| `surface` (card) | `#ffffff` | Cards, superfícies elevadas |
| `surface-2` (muted) | `#eef2f7` | Fundos sutis, inputs desabilitados |
| `fg` (foreground) | `#0f172a` | Texto principal (slate-900) |
| `fg-muted` | `#64748b` | Texto secundário (slate-500) — AA em ≥14px |
| `fg-subtle` | `#94a3b8` | Texto terciário/placeholder (slate-400) — só ≥16px ou não-essencial |
| `border` | `#e6ebf2` | Bordas, divisores |
| `border-strong` | `#cdd9ee` | Bordas de input em foco/realce |
| `success/700` | `#047857` | **Texto** de entrada/sucesso (AA: ~4.7:1) |
| `success/600` | `#059669` | Ícones/acentos de sucesso |
| `success/50` | `#ecfdf5` | Fundo de badge de sucesso |
| `danger/700` | `#b91c1c` | **Texto** de erro (AA: ~5.9:1) |
| `danger/600` | `#dc2626` | Ícones/acentos destrutivos, botão de perigo |
| `danger/50` | `#fef2f2` | Fundo de badge/alerta de erro |
| `warning/700` | `#b45309` | **Texto** de pendência/atenção |
| `warning/600` | `#d97706` | Ícone de pendência (KYC, aguardando) |
| `warning/50` | `#fffbeb` | Fundo de banner de pendência |
| `ring` | `#0b3d91` | Anel de foco (com offset branco 2px) |

### 3.3 Regras de uso de cor

- **Saldo (card destaque):** gradiente `linear-gradient(135deg, #0b3d91, #1857c4)`, texto branco. É o **único** uso de gradiente permitido.
- **Entradas** (PIX recebido, crédito): texto `success/700`, prefixo `+`, ícone seta-entrando `success/600`.
- **Saídas** (envio, taxa): texto `fg` (neutro) ou `danger/700` quando enfatizar débito; prefixo `−`. Taxa nunca em verde.
- **Status badges:** ver §10.7 (mapa estado→cor).
- **Cor nunca é o único sinal.** Sempre acompanha ícone e/ou texto (daltônicos).
- **Sem hex cru em componentes.** Usar tokens semânticos (`text-success`, `bg-card`, `border-border`).

### 3.4 Pares de contraste verificados (WCAG)

| Primeiro plano | Fundo | Ratio | Nível |
|---|---|---|---|
| `#0f172a` | `#ffffff` | ~16:1 | AAA |
| `#0f172a` | `#f5f8fc` | ~15:1 | AAA |
| `#64748b` | `#ffffff` | ~4.6:1 | AA (texto normal) |
| `#ffffff` | `#0b3d91` | ~10:1 | AAA |
| `#047857` | `#ffffff` | ~4.7:1 | AA |
| `#b91c1c` | `#ffffff` | ~5.9:1 | AA |
| `#b45309` | `#fffbeb` | ~5.2:1 | AA |

`fg-subtle` `#94a3b8` (~2.8:1) é **proibido** para texto essencial; só placeholder/ornamento ≥16px.

---

## 4. Tipografia

### 4.1 Fontes

- **UI e títulos:** **IBM Plex Sans** (300/400/500/600/700). Mood financeiro/bancário/sério. Variable preferível.
- **Números financeiros (valores, extrato, gráficos, timers):** **IBM Plex Mono** ou IBM Plex Sans com `font-variant-numeric: tabular-nums`. **Sempre tabular** para alinhar colunas e evitar layout shift.
- Carregamento: `next/font/google` com `display: 'swap'`, subset `latin`, preload só dos pesos críticos (400/600).

```ts
// app/fonts.ts
import { IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google';
export const sans = IBM_Plex_Sans({ subsets: ['latin'], weight: ['300','400','500','600','700'], display: 'swap', variable: '--font-sans' });
export const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400','500','600'], display: 'swap', variable: '--font-mono' });
```

### 4.2 Escala tipográfica (rem, base 16px)

| Token | Tamanho | Line-height | Peso | Uso |
|---|---|---|---|---|
| `display` | 2.25rem / 36px | 1.1 | 700 | Saldo no card (até 40px no desktop) |
| `h1` | 1.75rem / 28px | 1.2 | 700 | Título de página |
| `h2` | 1.375rem / 22px | 1.25 | 600 | Seção |
| `h3` | 1.125rem / 18px | 1.3 | 600 | Subseção, título de card |
| `body` | 1rem / 16px | 1.5 | 400 | Texto padrão (mínimo no mobile — evita zoom iOS) |
| `body-sm` | 0.875rem / 14px | 1.5 | 400 | Texto secundário, linhas de extrato |
| `label` | 0.75rem / 12px | 1.4 | 500 | Labels uppercase, captions (`letter-spacing: .04em`) |
| `mono-amount` | herda | 1.2 | 500-600 | Valores monetários (tabular) |

### 4.3 Regras

- **Corpo mínimo 16px no mobile.** Nunca <12px para texto.
- **Medida (largura de linha):** 60–75 caracteres no desktop, 35–60 no mobile.
- **Hierarquia por peso:** títulos 600–700, corpo 400, labels 500.
- **Truncar é último recurso:** preferir wrap; ao truncar, `…` + tooltip/expand.
- **Números sempre tabulares** em colunas, preços e timers.

---

## 5. Espaçamento, grid e layout

### 5.1 Escala de espaçamento (base 4px / ritmo 8px)

`0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64` (px). Tailwind: `0, 0.5, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16`.

Tiers de espaçamento vertical por hierarquia: **16** (dentro de card), **24** (entre cards), **32** (entre seções), **48** (entre blocos de página).

### 5.2 Breakpoints

| Nome | Largura | Layout |
|---|---|---|
| `sm` | 375px (base) | Mobile, bottom-nav, 1 coluna |
| `md` | 768px | Tablet, 2 colunas em grids |
| `lg` | 1024px | **Sidebar aparece**, conteúdo 2–3 colunas |
| `xl` | 1440px | Container máx, mais respiro |

### 5.3 Container e gutters

- Conteúdo principal: `max-w-6xl` (~1152px) centralizado no desktop; gutters `16px` mobile → `24px` md → `32px` lg+.
- Sidebar fixa: `width: 240px` (desktop). Bottom-nav: `height: 64px` + safe-area inferior.
- **Sem scroll horizontal** em mobile. `min-h-dvh` em vez de `100vh`.
- Conteúdo scrollável reserva padding pra não ficar atrás de header fixo (`56px`) e bottom-nav (`64px`).

### 5.4 Z-index (escala definida)

`0` base · `10` sticky header · `20` dropdown/alertas · `30` sidebar mobile · `40` sheet/drawer · `50` modal · `60` toast.

---

## 6. Raio, borda, sombra e elevação

### 6.1 Raio (radius)

| Token | Valor | Uso |
|---|---|---|
| `radius-sm` | 8px | Inputs, chips, badges |
| `radius-md` | 12px | Botões, slots OTP |
| `radius-lg` | 16px | Cards, sheets |
| `radius-xl` | 20px | Card de saldo, modais |
| `radius-full` | 9999px | Avatares, pílulas |

shadcn `--radius: 0.75rem` (12px) como base.

### 6.2 Borda

- Padrão `1px solid var(--border)` (`#e6ebf2`).
- Realce/foco de input: `1px solid var(--border-strong)` + ring.

### 6.3 Sombra / elevação (Swiss = sombras discretas e nítidas)

| Token | Valor | Uso |
|---|---|---|
| `shadow-xs` | `0 1px 2px rgba(15,23,42,.04)` | Cards de superfície |
| `shadow-sm` | `0 1px 3px rgba(15,23,42,.06), 0 1px 2px rgba(15,23,42,.04)` | Cards interativos hover |
| `shadow-md` | `0 4px 12px rgba(15,23,42,.08)` | Dropdowns, popovers |
| `shadow-lg` | `0 12px 32px rgba(15,23,42,.12)` | Modais, sheets |
| `shadow-brand` | `0 8px 24px rgba(11,61,145,.18)` | Card de saldo (azul) |

Escala de elevação **consistente** — proibido valor de sombra ad-hoc.

---

## 7. Iconografia

- **Biblioteca única: Lucide** (`lucide-react`). Nunca emoji como ícone estrutural. Nunca PNG raster.
- **Stroke uniforme:** `1.75px` (ou `2px`) em toda a UI. Não misturar espessuras.
- **Tamanhos (tokens):** `icon-sm 16px`, `icon-md 20px`, `icon-lg 24px`. Não usar valores aleatórios.
- **Disciplina filled/outline:** Lucide é outline; manter um estilo por nível de hierarquia.
- **Área de toque:** ícone clicável tem alvo ≥44×44px (usar padding/hit area mesmo com ícone 20px).
- **Alinhamento:** alinhar à baseline do texto, padding consistente.
- **Contraste:** ícone ≥3:1 (glifos grandes), ≥4.5:1 (pequenos/essenciais).

**Mapa de ícones do domínio:**

| Conceito | Lucide |
|---|---|
| Início | `Home` |
| Receber | `ArrowDownLeft` / `QrCode` |
| Enviar | `ArrowUpRight` / `Send` |
| Extrato | `ReceiptText` / `List` |
| Relatórios | `BarChart3` |
| Configurações | `Settings` |
| Entrada (crédito) | `ArrowDownLeft` (success) |
| Saída (débito) | `ArrowUpRight` (neutro/danger) |
| Pendente/análise | `Clock` (warning) |
| Sucesso | `CheckCircle2` (success) |
| Erro | `XCircle` / `AlertCircle` (danger) |
| Segurança/chave | `ShieldCheck`, `KeyRound`, `Lock` |
| Copiar | `Copy` | 
| Alertas | `Bell` |
| API | `Code2`, `Webhook` |

---

## 8. Movimento e animação

### 8.1 Tokens

| Token | Valor | Uso |
|---|---|---|
| `motion-fast` | 150ms | Hover, press, toggle |
| `motion-base` | 200–250ms | Transições de estado, fade |
| `motion-slow` | 300–400ms | Entrada de sheet/modal, transição de tela |
| Easing entrada | `cubic-bezier(0.16, 1, 0.3, 1)` (ease-out) | Aparecer |
| Easing saída | `cubic-bezier(0.4, 0, 1, 1)` (ease-in) | Sumir (60–70% da duração de entrada) |

### 8.2 Regras

- Animar **só** `transform` e `opacity` (nunca width/height/top/left → evita reflow/CLS).
- **1–2 elementos** animados por view, no máximo.
- Stagger de listas: 30–50ms por item (entrada de extrato/atividade).
- Press em cards/botões: `scale(0.98)` no toque, restaura ao soltar.
- Sheet/modal anima a partir da origem (escala+fade ou slide).
- **`prefers-reduced-motion`: reduzir/desligar** — dados legíveis imediatamente sem animação.
- Animação nunca bloqueia input; é interrompível.

---

## 9. Tokens técnicos

### 9.1 CSS variables (shadcn `:root`) — formato HSL

> Hex da §3 é a fonte de verdade; estes HSL são a tradução para o tema shadcn. Manter sincronizados.

```css
/* app/globals.css */
:root {
  --background: 210 50% 98%;        /* #f5f8fc */
  --foreground: 222 47% 11%;        /* #0f172a */
  --card: 0 0% 100%;                /* #ffffff */
  --card-foreground: 222 47% 11%;
  --popover: 0 0% 100%;
  --popover-foreground: 222 47% 11%;
  --primary: 218 86% 31%;           /* #0b3d91 */
  --primary-foreground: 0 0% 100%;
  --secondary: 213 33% 95%;         /* #eef2f7 */
  --secondary-foreground: 222 47% 11%;
  --muted: 213 33% 95%;
  --muted-foreground: 215 16% 47%;  /* #64748b */
  --accent: 214 92% 95%;            /* #eaf1fd */
  --accent-foreground: 218 86% 31%;
  --destructive: 0 72% 45%;         /* #b91c1c (texto)/ usar 600 p/ fill */
  --destructive-foreground: 0 0% 100%;
  --success: 162 94% 24%;           /* #047857 */
  --success-foreground: 0 0% 100%;
  --warning: 32 94% 36%;            /* #b45309 */
  --border: 214 32% 91%;            /* #e6ebf2 */
  --input: 214 32% 91%;
  --ring: 218 86% 31%;              /* #0b3d91 */
  --radius: 0.75rem;
}
```

### 9.2 Tailwind config (extensão)

```ts
// tailwind.config.ts (trecho)
import type { Config } from 'tailwindcss';
export default {
  theme: {
    extend: {
      colors: {
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        success: { DEFAULT: 'hsl(var(--success))', foreground: 'hsl(var(--success-foreground))' },
        warning: 'hsl(var(--warning))',
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      borderRadius: { lg: 'var(--radius)', md: 'calc(var(--radius) - 4px)', sm: 'calc(var(--radius) - 6px)' },
      boxShadow: {
        xs: '0 1px 2px rgba(15,23,42,.04)',
        sm: '0 1px 3px rgba(15,23,42,.06), 0 1px 2px rgba(15,23,42,.04)',
        md: '0 4px 12px rgba(15,23,42,.08)',
        lg: '0 12px 32px rgba(15,23,42,.12)',
        brand: '0 8px 24px rgba(11,61,145,.18)',
      },
    },
  },
} satisfies Config;
```

### 9.3 shadcn/ui — componentes a instalar

`button card input label badge dialog sheet drawer dropdown-menu tabs table skeleton sonner(toast) tooltip avatar separator input-otp form select scroll-area alert progress`.

```bash
npx shadcn@latest init        # tema: escolher base "neutral", depois sobrescrever com tokens acima
npx shadcn@latest add button card input label badge dialog sheet input-otp table skeleton sonner tooltip tabs form select alert avatar separator dropdown-menu progress scroll-area
```

---

## 10. Biblioteca de componentes

Cada componente: **anatomia · variantes · estados · acessibilidade · código de referência** (adaptado dos achados do 21st.dev ao Clean Light/BRL).

### 10.1 Botão (`Button`)

- **Variantes:** `primary` (azul sólido, CTA único), `secondary` (`bg-muted`, texto azul), `outline`, `ghost`, `destructive` (vermelho `danger/600`), `link`.
- **Tamanhos:** `sm h-9`, `default h-10`, `lg h-11`; alvo ≥44px no mobile (usar `lg` em CTAs de toque).
- **Estados:** hover (escurece 8–10%), active (`scale .98`), focus-visible (ring 2px + offset), disabled (opacity .5 + `cursor-not-allowed`), **loading** (spinner + desabilita, largura estável).
- Sempre `cursor-pointer`. Transição `motion-fast`.

```tsx
// Loading state — largura não muda
<Button disabled={pending} className="min-w-[140px]">
  {pending ? <Loader2 className="size-4 animate-spin" /> : 'Confirmar e enviar'}
</Button>
```

### 10.2 Campo de valor monetário (`MoneyInput`)

- Máscara BRL, alinhado à direita, fonte **mono tabular**, prefixo "R$".
- `inputMode="numeric"`. Armazena **centavos (int)**; exibe formatado.
- Label visível acima (nunca placeholder-only). Helper text persistente.
- Erro abaixo do campo, `role="alert"`, foco automático no primeiro inválido.

```tsx
<div className="space-y-1.5">
  <Label htmlFor="valor">Valor</Label>
  <div className="relative">
    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">R$</span>
    <Input id="valor" inputMode="numeric" className="pl-9 text-right font-mono tabular-nums"
           value={display} onChange={onMaskedChange} aria-describedby="valor-help" />
  </div>
  <p id="valor-help" className="text-xs text-muted-foreground">Mínimo R$ 1,00.</p>
</div>
```

### 10.3 Campo de chave PIX (`PixKeyInput`)

- Detecta tipo (CPF/CNPJ/email/telefone/aleatória) e formata. Botão "colar". Botão "escolher de Contatos".
- Abaixo: campo **Nome do recebedor** (digitado — bspay não consulta DICT). Aviso: *"Confira os dados. PIX é irreversível."*
- Validação no blur (não a cada tecla).

### 10.4 Chave de segurança — `SecurityKeyInput` (6 dígitos)

Baseado no **shadcn `InputOTP`** (lib `input-otp`), grupos 3+3, `REGEXP_ONLY_DIGITS`, dígitos **mascarados** (●), slots animados, anel de foco azul. Usado em todo cash-out e ao criar/alterar a chave.

```tsx
'use client';
import { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator } from '@/components/ui/input-otp';
import { REGEXP_ONLY_DIGITS } from 'input-otp';

export function SecurityKeyInput({ value, onChange, onComplete }: {
  value: string; onChange: (v: string) => void; onComplete: (v: string) => void;
}) {
  return (
    <InputOTP maxLength={6} pattern={REGEXP_ONLY_DIGITS} value={value}
      onChange={onChange} onComplete={onComplete} aria-label="Chave de segurança de 6 dígitos">
      <InputOTPGroup>
        {[0,1,2].map(i => <InputOTPSlot key={i} index={i} className="h-12 w-11 text-lg font-mono" />)}
      </InputOTPGroup>
      <InputOTPSeparator />
      <InputOTPGroup>
        {[3,4,5].map(i => <InputOTPSlot key={i} index={i} className="h-12 w-11 text-lg font-mono" />)}
      </InputOTPGroup>
    </InputOTP>
  );
}
```

- **Mascarar:** renderizar `●` no slot quando preenchido (CSS `-webkit-text-security` ou substituição de char).
- **Segurança UI:** sem autofill, `autocomplete="off"`, sem log. Backend faz rate-limit/lockout (ver spec §11.3). Após N erros, UI mostra cooldown.

### 10.5 Card de saldo — `BalanceCard`

Hero do dashboard. Adaptado do padrão "balance card" do 21st.dev. Gradiente azul (único gradiente permitido), valor `display` mono tabular, "a liberar" secundário, botão ocultar valor (privacidade), duas ações primárias (Receber/Enviar).

```tsx
export function BalanceCard({ disponivelCents, aLiberarCents, hidden, onToggleHidden }: BalanceCardProps) {
  return (
    <section className="rounded-xl p-6 text-white shadow-brand
                        bg-[linear-gradient(135deg,#0b3d91,#1857c4)]">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide/relaxed opacity-80">Saldo disponível</span>
        <button onClick={onToggleHidden} aria-label={hidden ? 'Mostrar saldo' : 'Ocultar saldo'}
                className="rounded-full p-1.5 hover:bg-white/10">
          {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      <p className="mt-1 font-mono tabular-nums text-4xl font-bold tracking-tight">
        {hidden ? '••••••' : formatBRL(disponivelCents)}
      </p>
      {aLiberarCents > 0 && (
        <p className="mt-1 text-sm opacity-85">{formatBRL(aLiberarCents)} a liberar</p>
      )}
      <div className="mt-4 flex gap-3">
        <Button asChild className="flex-1 bg-white text-primary hover:bg-white/90">
          <Link href="/app/receber"><ArrowDownLeft className="size-4" /> Receber</Link>
        </Button>
        <Button asChild variant="secondary" className="flex-1 bg-white/15 text-white hover:bg-white/25">
          <Link href="/app/enviar"><ArrowUpRight className="size-4" /> Enviar</Link>
        </Button>
      </div>
    </section>
  );
}
```

### 10.6 Lista de transações — `TransactionList` / `TransactionRow`

Adaptado do "transaction list" do 21st.dev (detalhe expansível com `layoutId`). Cada linha: ícone direcional (entrada=verde / saída=neutro), contraparte + sub (data·hora), e à direita **valor líquido** mono tabular com sinal e cor. Detalhe abre `bruto · taxa · líquido` + IDs + comprovante.

```tsx
export function TransactionRow({ tx }: { tx: Transaction }) {
  const isIn = tx.direcao === 'cash_in';
  return (
    <Link href={`/app/extrato/${tx.id}`}
      className="flex items-center justify-between rounded-lg px-2 py-3 hover:bg-accent transition-colors">
      <div className="flex items-center gap-3">
        <span className={cn('flex size-9 items-center justify-center rounded-full',
                            isIn ? 'bg-success/10 text-success' : 'bg-muted text-foreground')}>
          {isIn ? <ArrowDownLeft className="size-5" /> : <ArrowUpRight className="size-5" />}
        </span>
        <div>
          <p className="text-sm font-medium text-foreground">{tx.contraparte}</p>
          <p className="text-xs text-muted-foreground">{formatDateTime(tx.createdAt)}</p>
        </div>
      </div>
      <div className="text-right">
        <p className={cn('font-mono tabular-nums text-sm font-semibold',
                         isIn ? 'text-success' : 'text-foreground')}>
          {isIn ? '+' : '−'} {formatBRL(tx.liquidoCents)}
        </p>
        <StatusBadge status={tx.estado} />
      </div>
    </Link>
  );
}
```

No **detalhe**, exibir explicitamente:
```
Bruto      R$ 1.000,00
Taxa       − R$ 20,50
Líquido    R$ 979,50
```

### 10.7 Badge de status — `StatusBadge`

Pílula `radius-full`, `label` 12px, cor por estado (cor + ícone, nunca cor só):

| Estado | Cor | Texto | Ícone |
|---|---|---|---|
| `PENDING_PAYMENT` / `PROCESSING` | warning | "Aguardando" / "Processando" | `Clock` |
| `COMPLETED` | success | "Concluído" | `CheckCircle2` |
| `FAILED` / `REJECTED` | danger | "Falhou" / "Recusado" | `XCircle` |
| `EXPIRED` | muted | "Expirado" | `Ban` |

### 10.8 Navegação — `Sidebar` (desktop) e `BottomNav` (mobile)

- **Sidebar** (`≥lg`): largura 240px, logo no topo, 6 itens com ícone+label, item ativo `bg-accent text-primary font-semibold` + barra/indicador. Rodapé: avatar + menu (perfil, sair — **"sair" separado** visualmente de itens normais).
- **BottomNav** (`<lg`): 5 itens máx (Início, Receber, Enviar, Extrato, Mais→Config); ícone+label; ativo destacado; safe-area inferior; `height 64px`.
- Estado ativo **sempre** destacado. Navegação **não muda de lugar** entre páginas. Nunca misturar tab+sidebar+bottom no mesmo nível.

### 10.9 Banner de pendência — `AlertBanner`

Faixa `warning/50` (KYC, chave não criada) ou `danger/50` (suspensão), ícone + texto curto + ação ("Verificar agora"). Persistente até resolver. `role="status"` ou `role="alert"` conforme severidade.

### 10.10 Modal / Sheet

- **Desktop:** `Dialog` centralizado, scrim 40–60% preto (`bg-black/50`), `shadow-lg`, anima escala+fade da origem.
- **Mobile:** `Sheet`/`Drawer` de baixo, swipe-down pra fechar, alça visível, safe-area.
- Confirmar antes de descartar com dados não salvos. Fechar sempre acessível (X + Esc + clique no scrim). Foco preso dentro (focus trap).

### 10.11 Toast (`sonner`)

Auto-dismiss 3–5s, `aria-live="polite"` (não rouba foco). Sucesso (verde, check), erro (vermelho, com retry/ação), info. Não usar para erro de formulário (esse vai abaixo do campo).

### 10.12 Estados de dado: Skeleton / Empty / Error

- **Skeleton:** shimmer reservando o espaço exato (evita CLS). Para qualquer carregamento >300ms.
- **Empty:** ilustração simples + texto + CTA ("Gere sua primeira cobrança"). Nunca tela em branco.
- **Error:** mensagem com causa + botão "Tentar de novo".

### 10.13 Gráficos (Relatórios)

- Lib: **Recharts** (ou visx) com tema dos tokens. Cores acessíveis (não depender de vermelho/verde só — adicionar padrão/legenda).
- Tipos: **linha** (saldo no tempo, entradas×saídas), **barra** (volume por período), **donut** só se ≤5 categorias.
- Sempre: legenda visível, tooltip no hover/tap (alvo ≥44px), eixos rotulados com unidade, formatação `pt-BR`, skeleton no load, empty state ("Sem dados no período"), resumo textual `aria-label` pra leitor de tela, alternativa em tabela.

---

## 11. Shells de tela

### 11.1 App shell (autenticado)

```
┌───────────────────────────────────────────────┐
│ Header (56px): [logo mobile] ........ [Bell][avatar] │  z-10 sticky
├──────────┬────────────────────────────────────┤
│ Sidebar  │  <main> max-w-6xl, padding responsivo │
│ 240px    │   conteúdo da rota                    │
│ (≥lg)    │                                       │
└──────────┴────────────────────────────────────┘
   (mobile: sidebar vira BottomNav fixa embaixo)
```

### 11.2 Onboarding shell (KYC)

Sem sidebar/bottom-nav. Topo: logo + **stepper** (progresso dos passos §spec 12.1). Conteúdo centralizado `max-w-md`. Botão voltar entre passos. Foco gerenciado a cada passo.

### 11.3 Auth shell (login/cadastro/recuperação)

Centralizado, card branco `shadow-sm`, logo acima, `max-w-sm`. Fundo `bg`. Link de alternância (entrar/criar conta).

---

## 12. Padrões de dados financeiros

- **Moeda:** sempre `Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL' })`. Função única `formatBRL(cents)`.
- **Centavos inteiros** internamente; formatação só na borda.
- **Tabular nums** em todo valor (`font-mono tabular-nums` ou `tabular-nums`).
- **Sinais e cor:** entrada `+` verde (`success/700`), saída `−` neutro/`danger`. Taxa nunca verde.
- **Datas:** `America/Sao_Paulo`, formato `dd/MM/yyyy HH:mm`.
- **Breakdown obrigatório** em qualquer confirmação: Valor · Taxa · Total/Líquido (ver spec §4 e telas Receber/Enviar).
- **Prévia de taxa** em tempo real, recalculada/confirmada pelo backend antes de efetivar.

---

## 13. Acessibilidade (obrigatório)

- Contraste **AA** (4.5:1 texto normal, 3:1 grande/UI). Pares verificados §3.4.
- **Foco visível** sempre (ring 2px + offset). Nunca remover outline sem substituto.
- **Teclado:** ordem de tab = ordem visual; tudo operável sem mouse; modais com focus trap e Esc.
- **Leitor de tela:** labels descritivas, `aria-label` em ícones-botão, `role="alert"`/`aria-live` em erros e toasts, foco move pro `<main>` na troca de rota.
- **Cor nunca sozinha:** sempre ícone/texto junto.
- **`prefers-reduced-motion`** respeitado.
- **Dynamic type / zoom:** layout não quebra ao ampliar texto; `viewport` sem `maximum-scale`.
- **Alvos de toque** ≥44×44px com 8px de espaçamento.
- **Inputs semânticos:** `type=email/tel`, `inputmode=numeric`, `autocomplete` adequado (exceto chave de segurança = off).

---

## 14. Anti-patterns proibidos

1. **Taxa escondida / ambígua.** Sempre mostrar valor·taxa·líquido. (crítico para confiança)
2. **Gradiente roxo/rosa "de IA".** Único gradiente permitido = azul do card de saldo.
3. **Emoji como ícone.** Só Lucide/SVG.
4. **Design "divertido"/lúdico.** Mantém sóbrio/bancário.
5. **Cor como único sinal** de estado.
6. **Texto cinza-sobre-cinza** abaixo de AA; `fg-subtle` para texto essencial.
7. **Placeholder como label.** Label sempre visível.
8. **Animar width/height/top/left.** Só transform/opacity.
9. **Hex cru em componente.** Só tokens semânticos.
10. **Remover foco** sem substituto. **Desabilitar zoom.** **Scroll horizontal** no mobile.
11. **Valores em fonte proporcional** (desalinha colunas) — usar tabular.
12. **Modal para fluxo de navegação primária.**

---

## 15. Dark mode (roadmap, não-MVP)

Projetar light/dark **juntos** quando chegar. Não inverter cores: usar tons dessaturados/claros sobre superfícies escuras, testar contraste à parte. Estrutura de tokens já preparada (CSS vars trocam no `.dark`). Sugestão futura: `background #0b1220`, `card #131b2e`, `primary` clareia para `#3b82f6`, bordas `#1e293b`. Manter paridade de estados (hover/press/disabled) e divisores visíveis nos dois temas.

---

## 16. Checklist de qualidade pré-entrega

**Visual**
- [ ] Sem emoji como ícone (só Lucide); família/stroke consistentes
- [ ] Tokens semânticos, zero hex cru em componente
- [ ] Press não causa layout shift; sombras da escala definida
- [ ] Gradiente só no card de saldo

**Dinheiro**
- [ ] Todo valor em mono tabular, `formatBRL`
- [ ] Breakdown valor·taxa·líquido visível em toda confirmação
- [ ] Taxa nunca em verde; entrada `+`/verde, saída `−`/neutro

**Interação**
- [ ] CTA único por tela; loading desabilita e mantém largura
- [ ] Alvos ≥44px, espaçamento ≥8px
- [ ] Micro-interações 150–300ms, easing nativo, interrompíveis

**Acessibilidade**
- [ ] Contraste AA (pares §3.4); foco visível
- [ ] Teclado completo; modais com trap+Esc
- [ ] `aria-live`/`role=alert` em erros e toasts; labels em ícones
- [ ] `prefers-reduced-motion` e zoom de texto sem quebra
- [ ] Cor nunca é o único sinal

**Responsivo**
- [ ] 375 / 768 / 1024 / 1440 testados; sem scroll horizontal
- [ ] Sidebar↔bottom-nav troca em `lg`; safe-areas respeitadas
- [ ] `min-h-dvh`, conteúdo não atrás de header/bottom-nav

**Estados**
- [ ] Loading (skeleton), vazio (CTA), erro (retry), sucesso — em todo dado assíncrono
- [ ] Gráficos: legenda, tooltip, eixos rotulados, empty/skeleton, resumo SR
```

# UltraPay — Full Product Design Brief (for Claude Design)

## 0. Role & Output Rules

You are acting as a senior product designer and UI engineer. Your task is to produce a **complete, production-ready visual design** (screens, components, design tokens, and interaction specs) for **UltraPay**, a Brazilian PIX-based digital banking application built with Next.js (App Router), TailwindCSS, shadcn/ui-style components, and Recharts.

**CRITICAL LANGUAGE RULE:**
- All instructions in this brief are written in **English** for precision.
- However, **every single piece of UI text, label, button, heading, placeholder, error message, empty state, tooltip, and microcopy you design MUST be written in Brazilian Portuguese (pt-BR)**. Do not produce any English-language UI copy. Currency must be formatted as Brazilian Real (`R$ 1.234,56`), dates as `dd/mm/aaaa`, and times in 24h format.
- Code comments, design-token names, and component/file names may remain in English (standard dev convention), but anything a real end-user reads on screen must be Portuguese.

**Scope:** Design the entire product — public marketing/landing page, authentication, onboarding/KYC, and the full authenticated app (dashboard, PIX receive/send, statement, reports, contacts, security settings, help/support, and notifications). The product already has a working backend (Next.js + Postgres + Drizzle, PIX provider integration via BSPay), so this brief focuses purely on **visual design, UX flows, layout, and interaction patterns** — not backend logic.

**Target platforms:** Mobile-first responsive web app. Must look excellent on a 375px-wide phone screen and scale gracefully up to a 1440px desktop. Many users will access this exclusively from their phone browser (no native app).

---

## 1. Brand Personality & Visual Direction

UltraPay is a **serious, trustworthy, no-nonsense PIX banking tool** — closer to a traditional bank/fintech (Nubank, Inter, C6) than a playful consumer app. Tone: calm, precise, secure, efficient. The user is often checking their balance, sending money, or verifying a transaction — clarity and speed matter more than decoration.

**Style keywords:** minimal, trustworthy, high-contrast, data-dense but uncluttered, calm, professional, banking-grade security feel, accessible (WCAG AA minimum, AAA where feasible for text contrast).

**Avoid:** playful illustrations, gradients reminiscent of "AI/crypto hype" products, emoji as icons, excessive animation, cluttered dashboards, low-contrast gray-on-gray text.

---

## 2. Design System / Design Tokens

### 2.1 Color Palette — Light Mode (primary/default theme)

Use a **"Trust Navy + Premium Gold"** palette — navy conveys security and banking heritage, gold/amber accents convey value and premium status without feeling gaudy.

| Token | Hex | Usage |
|---|---|---|
| `--color-primary` | `#0F172A` (deep navy) | Primary buttons, active nav states, headings emphasis |
| `--color-on-primary` | `#FFFFFF` | Text/icons on primary surfaces |
| `--color-secondary` | `#1E3A8A` (royal blue) | Secondary actions, links, info highlights |
| `--color-on-secondary` | `#FFFFFF` | Text on secondary surfaces |
| `--color-accent` | `#A16207` (amber/gold) | Premium highlights, balance emphasis, badges, "saldo disponível" emphasis |
| `--color-on-accent` | `#FFFFFF` | Text on accent surfaces |
| `--color-background` | `#F8FAFC` | App background |
| `--color-foreground` | `#020617` | Primary text |
| `--color-card` | `#FFFFFF` | Cards, panels, modals |
| `--color-card-foreground` | `#020617` | Text on cards |
| `--color-muted` | `#E8ECF1` | Subtle backgrounds, disabled fields, skeletons |
| `--color-muted-foreground` | `#64748B` | Secondary/help text |
| `--color-border` | `#E2E8F0` | Dividers, input borders |
| `--color-success` | `#16A34A` | PIX received, success states, positive balance change |
| `--color-on-success` | `#FFFFFF` | Text on success surfaces |
| `--color-destructive` | `#DC2626` | Errors, PIX sent/outflow, destructive actions |
| `--color-on-destructive` | `#FFFFFF` | Text on destructive surfaces |
| `--color-ring` | `#0F172A` | Focus rings (3-4px, visible, never removed) |

### 2.2 Color Palette — Dark Mode

Dark mode must be designed **together** with light mode (not an inverted afterthought). Use desaturated, lighter tonal variants — never pure black/white inversion.

| Token | Hex | Usage |
|---|---|---|
| `--color-background` | `#0B1220` | App background |
| `--color-foreground` | `#F1F5F9` | Primary text |
| `--color-card` | `#151E2E` | Cards, panels, modals |
| `--color-card-foreground` | `#F1F5F9` | Text on cards |
| `--color-primary` | `#3B82F6` | Primary buttons/active states (brighter blue for visibility on dark) |
| `--color-on-primary` | `#0B1220` | Text on primary |
| `--color-secondary` | `#60A5FA` | Secondary accents |
| `--color-accent` | `#F0B429` | Gold accent, brightened for dark backgrounds |
| `--color-on-accent` | `#0B1220` | Text on accent |
| `--color-muted` | `#1E293B` | Subtle backgrounds |
| `--color-muted-foreground` | `#94A3B8` | Secondary text |
| `--color-border` | `#243043` | Dividers |
| `--color-success` | `#22C55E` | Success states |
| `--color-destructive` | `#F87171` | Error states |
| `--color-ring` | `#3B82F6` | Focus rings |

**Requirement:** verify all text/background pairs meet **4.5:1 contrast (AA)** in both modes independently — do not assume light-mode values transfer. Provide a light/dark toggle accessible from the app shell (top bar, both desktop and mobile).

### 2.3 Typography

Use the **"Financial Trust"** pairing: **IBM Plex Sans** for both headings and body. IBM Plex Sans was designed for data-heavy financial interfaces and has excellent tabular figures.

```css
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&display=swap');
```

- **Type scale:** 12 / 14 / 16 / 18 / 20 / 24 / 32 / 40 px
- **Base body size:** 16px minimum on mobile (prevents iOS auto-zoom on inputs)
- **Line height:** 1.5 for body text, 1.2–1.3 for headings
- **Weight hierarchy:** Headings 600–700, body 400, labels/buttons 500
- **Numbers/currency:** ALWAYS use `font-feature-settings: "tnum"` (tabular figures) for any monetary value, balance, or table column — this is critical so amounts don't visually shift/jiggle when values update in real time (e.g., balance after a PIX is received)
- **Letter-spacing:** default platform tracking; do not apply tight tracking to body text

### 2.4 Spacing, Radius & Elevation

- **Spacing scale:** 4px base unit (4, 8, 12, 16, 24, 32, 48, 64)
- **Border radius:** `--radius: 0.625rem` (10px) for cards/buttons/inputs — soft but not overly rounded (avoid "playful" feel)
- **Elevation scale:** define exactly 3 shadow levels — `shadow-sm` (cards on background), `shadow-md` (dropdowns, popovers, notification panel), `shadow-lg` (modals, bottom sheets). Never use ad-hoc shadow values.
- **Container widths:** mobile = full width with 16px gutters; tablet = 24px gutters; desktop content max-width = `max-w-2xl` (672px) for single-column flows (forms, statements) and `max-w-6xl` for dashboard/report grids.

### 2.5 Iconography

- Use **Lucide icons** exclusively (already in use in the codebase) — consistent 1.5px–2px stroke weight, 20px/24px sizes via design tokens (`icon-sm` = 20px, `icon-md` = 24px, `icon-lg` = 32px).
- Never use emoji as functional icons.
- Icon-only buttons (e.g., notification bell, back button, theme toggle) must have `aria-label` and a minimum 44×44px tap target (icon itself can be smaller, padding extends the hit area).
- Semantic color icons (success/destructive) must always be paired with text — never convey "money in vs. money out" via color alone (pair green/red with `ArrowDownLeft`/`ArrowUpRight` icons AND explicit text like "Recebido"/"Enviado").

---

## 3. Global App Shell & Navigation

UltraPay has two distinct shells:

### 3.1 Public Shell (unauthenticated)
Used for: Landing page (`/`), Login (`/entrar`), Cadastro (`/cadastro`).
- Simple top bar: UltraPay logo/wordmark (left), and on the landing page, "Entrar" (secondary button) + "Abrir conta" (primary button) on the right.
- No bottom navigation.
- Centered, focused single-column layouts for auth forms (`max-w-md`).

### 3.2 Authenticated App Shell (`/app/*`, `/onboarding/*`)
- **Mobile (< 1024px):** Top bar with: page title (left), notification bell icon with unread badge (right), and a theme toggle. Bottom navigation bar (`fixed`, max 5 items, with safe-area padding for iOS home indicator):
  1. Início (Home icon) → `/app`
  2. Receber (ArrowDownLeft icon) → `/app/receber`
  3. Enviar (ArrowUpRight icon, visually emphasized as primary FAB-style center button) → `/app/enviar`
  4. Extrato (Receipt icon) → `/app/extrato`
  5. Mais (Menu/MoreHorizontal icon) → opens a sheet with: Relatórios, Contatos, Configurações/Segurança, Ajuda
- **Desktop (≥ 1024px):** Persistent left sidebar (240px wide) replacing bottom nav, containing all primary destinations as labeled icon+text rows: Início, Receber, Enviar, Extrato, Relatórios, Contatos, Segurança, Ajuda. Active route highlighted with a filled background + left accent bar in `--color-primary`. Top bar becomes a slim header containing breadcrumb-style page title, notification bell, theme toggle, and account/profile menu (avatar + name, dropdown with "Configurações" and "Sair").
- **Navigation consistency:** the active item must always be visually distinguishable (background fill + icon weight change, not color alone). Navigation placement does not change between pages.
- **Notification bell:** persistent in top bar on both layouts. Shows a small destructive-colored badge with unread count (max display "9+"). Clicking opens a dropdown/panel (desktop: anchored popover max-width 320px; mobile: full-width sheet from top) listing notifications with title, message, relative timestamp, and unread visual state (subtle tinted background + bold title). Each item is tappable to mark as read. Empty state: centered icon + "Nenhuma notificação ainda."

---

## 4. Page-by-Page Specifications

For every page below, design: layout/wireframe, all UI states (loading/empty/error/success), responsive behavior (mobile vs desktop), and exact Portuguese copy for all visible text.

### 4.1 Landing Page (`/`)

Public marketing homepage. Currently a placeholder — needs full design.

**Sections (top to bottom):**
1. **Header:** Logo "UltraPay", nav links ("Como funciona", "Segurança", "Ajuda"), and two CTAs: "Entrar" (ghost/secondary button) and "Abrir conta gratuita" (primary button).
2. **Hero:** Large headline emphasizing instant, free, secure PIX (e.g., "Receba e envie PIX em segundos, com total segurança."), subheadline explaining the value proposition (instant transfers, transparent fees, bank-grade security/KYC), primary CTA "Criar minha conta" and secondary CTA "Já tenho conta". Include a visual mock of the mobile dashboard (device frame showing balance + recent PIX transactions) to the side (desktop) or below (mobile).
3. **Trust/Security strip:** Row of 3-4 badges/icons with short labels: "Verificação de identidade", "Criptografia de ponta a ponta", "Chave de segurança para transferências", "Conformidade com o Banco Central (PIX)".
4. **Features grid (3-4 cards):** Receber via PIX (QR code instantâneo), Enviar via PIX (com confirmação por chave de segurança), Extrato detalhado e exportável, Relatórios financeiros com gráficos.
5. **How it works (numbered steps, 3 steps):** 1. Crie sua conta, 2. Verifique sua identidade, 3. Receba e envie PIX.
6. **Final CTA band:** Centered, contrasting background (primary navy), "Pronto para começar?" + "Abrir conta gratuita" button.
7. **Footer:** Logo, short tagline, links (Ajuda, Termos de Uso, Privacidade, Segurança), copyright line "© 2026 UltraPay. Todos os direitos reservados."

**Visual treatment:** generous whitespace, large type for hero headline (40px+ on desktop, 28-32px mobile), subtle use of the gold accent color for highlighted words/numbers in the hero and feature icons. No stock photography of people — use abstract geometric shapes, device mockups, or icon-based illustrations consistent with the navy/gold palette.

### 4.2 Authentication — Login (`/entrar`)

**Layout:** Centered card (`max-w-md`), vertically centered on the viewport, light background.

**Content:**
- UltraPay logo at top, centered.
- Heading: "Entrar na sua conta"
- Form fields: "E-mail" (type=email, autocomplete=email), "Senha" (type=password with show/hide toggle icon, autocomplete=current-password)
- Inline validation on blur: e.g., "Informe um e-mail válido."
- Primary button: "Entrar" (full width, shows spinner + disables while submitting)
- Error state: if credentials invalid, show a dismissible alert banner above the form: "E-mail ou senha incorretos. Tente novamente." with `role="alert"`.
- Link below form: "Ainda não tem conta? Criar conta" → `/cadastro`
- (Optional) "Esqueci minha senha" link below password field.

### 4.3 Authentication — Cadastro (`/cadastro`)

Same centered-card layout as login.

**Content:**
- Heading: "Criar sua conta"
- Fields: "Nome completo", "CPF" (type=text with input mask `000.000.000-00`, inputmode=numeric), "E-mail", "Telefone" (mask `(00) 00000-0000`), "Senha" (with show/hide toggle and a password-strength helper text below: "Mínimo de 8 caracteres, com letras e números."), "Confirmar senha"
- Required-field indicators (asterisk) on all fields, with helper text "* Campos obrigatórios" below the form.
- Checkbox: "Li e aceito os Termos de Uso e a Política de Privacidade" (required, with inline links opening in new tab)
- Primary button: "Criar conta" (full width, loading state)
- Link: "Já tem conta? Entrar" → `/entrar`
- On submit success, redirect to `/onboarding` (KYC).

### 4.4 Onboarding / KYC Start (`/onboarding`)

**Layout:** Centered card (`max-w-md`), single focused action — this is a "gate" screen the user cannot skip.

**Content (current implementation to preserve and visually enhance):**
- Large `ShieldCheck` icon (primary color, 48px) centered at top
- Heading: "Verifique sua identidade"
- Body text: "Para receber e enviar PIX, confirme sua identidade. Leva cerca de 2 minutos: documento + selfie. O processo é seguro e feito pelo nosso parceiro de verificação."
- Primary button (full width, large size): "Iniciar verificação" → loading label "Abrindo…"
- Error alert (if API fails): "Não foi possível iniciar a verificação." with retry affordance.
- Add a small reassurance row below the button with a Lock icon + text: "Seus dados são criptografados e usados apenas para verificação."

### 4.5 Onboarding Return (`/onboarding/retorno`)

This is the screen the user lands on after returning from the external KYC provider (Didit). Design three possible states (the design must clearly handle all three, as the verification result may not be instant):

1. **Pending/Processing:** Icon (Clock/Loader, animated spin respecting `prefers-reduced-motion`), heading "Estamos analisando seus documentos", body "Isso pode levar alguns minutos. Você pode continuar usando o app — avisaremos quando a verificação for concluída." Primary button: "Ir para o início" → `/app`.
2. **Approved:** Success icon (CheckCircle, success color), heading "Verificação concluída!", body "Sua identidade foi confirmada. Agora você pode receber e enviar PIX livremente." Primary button: "Ir para o início" → `/app`.
3. **Rejected/Needs Action:** Warning icon (AlertTriangle, destructive color), heading "Não foi possível verificar seus dados", body explaining the reason if available + "Tente novamente ou entre em contato com o suporte." Two buttons: primary "Tentar novamente" (restarts KYC flow) and secondary "Falar com o suporte" → `/app/ajuda`.

### 4.6 Dashboard / Home (`/app`)

This is the most important screen — the user's daily landing point. Currently a bare list of links; needs a complete redesign as a real banking dashboard.

**Mobile layout (top to bottom):**
1. **Greeting header:** "Olá, [Nome]" + current date, small and muted.
2. **Balance card (hero element):** Large card in primary navy with white text. Label "Saldo disponível" (small, muted-on-primary), large balance value in tabular figures (e.g., "R$ 2.847,30", 32-40px bold), with an eye/eye-off icon to toggle balance visibility (privacy — hide balance in public). Below the balance, a subtle row showing "↑ Entradas: R$ X" and "↓ Saídas: R$ Y" for the current month, each with directional icon + color.
3. **Quick actions row:** 2-4 large tappable action cards/buttons in a horizontal grid: "Receber" (ArrowDownLeft, success-tinted), "Enviar" (ArrowUpRight, primary), "Extrato" (Receipt), "Relatórios" (BarChart3). Each min 44×44px target, icon + label, equal width, 8px+ gaps.
4. **Recent activity section:** Heading "Atividade recente" + "Ver tudo" link (→ `/app/extrato`). List of the last 3-5 transactions, each row showing: directional icon (colored), counterparty name/description, relative date, and amount (colored green for incoming, red/neutral for outgoing, always with a leading +/− sign in addition to color).
5. **Secondary links section** (can be a simple list or collapsed under "Mais"): Contatos, Configurações/Segurança, Ajuda — each as a row with icon, label, and chevron.

**Desktop layout:** Balance card and quick actions occupy the top row side-by-side (balance card ~60% width, quick actions stacked or in a 2x2 grid on the remaining 40%). Recent activity becomes a wider table-like list below, potentially alongside a small report preview chart (sparkline of balance over last 30 days) reusing the Relatórios chart component.

**Empty/loading states:** Show skeleton placeholders (shimmer) for the balance card and activity list while data loads — never show a blank balance card with no skeleton, and never show "R$ 0,00" while still loading (ambiguous with an actual zero balance).

### 4.7 Receber PIX — Generate Charge (`/app/receber`)

**Purpose:** generate a PIX charge (QR code + copy-paste code) for the user to receive money.

**Layout:** Centered form card (`max-w-md`).
- Heading: "Receber via PIX"
- Form: "Valor" input (currency-masked, large font size since it's the primary input — consider a calculator-style large numeric display, e.g., 32px, with `R$` prefix), optional "Descrição" text field (helper text: "Opcional — ajuda você a identificar esse recebimento depois.")
- Primary button: "Gerar cobrança" (full width, loading state while calling API)
- Validation: amount must be > R$ 0,01; show inline error "Informe um valor válido." if empty/zero on blur or submit.

**After generation → redirect to `/app/receber/[id]`:**
- Large centered QR code (with adequate padding/contrast border — QR codes need a white background with margin even in dark mode)
- Amount displayed prominently above/below QR (tabular figures)
- "Código copia e cola" section: a read-only text field/box showing the PIX payload string, with a "Copiar" button (icon + label) that shows a brief success toast "Código copiado!" (auto-dismiss 3-5s, `aria-live="polite"`)
- Status indicator: "Aguardando pagamento" with a subtle pulsing/loading indicator (respecting reduced motion), polling for payment confirmation
- On payment received: replace status with success state — CheckCircle icon (success color), "Pagamento recebido!", confetti-free (keep it calm/professional), with a "Voltar ao início" button
- "Cancelar cobrança" as a low-emphasis text/ghost button below, with a confirmation dialog before cancelling ("Tem certeza que deseja cancelar esta cobrança?")

### 4.8 Enviar PIX — Send Transfer (`/app/enviar`)

**Purpose:** send a PIX transfer using a key (CPF/CNPJ, email, phone, or random key/EVP), protected by a "chave de segurança" (security PIN/password) confirmation step.

**Layout:** Multi-step form within a centered card (`max-w-md`), with a visible step indicator (e.g., "Passo 1 de 3") and back navigation between steps.

**Step 1 — Destinatário:**
- Input: "Chave PIX" (text field, helper text: "CPF, CNPJ, e-mail, telefone ou chave aleatória")
- Optional: quick-select from favorite contacts (horizontal scrollable chips with avatar initials + name, sourced from `/app/contatos`)
- Button "Continuar" — on submit, look up and display the resolved recipient name/bank for confirmation (read-only confirmation card: "Você está enviando para: [Nome] — [Banco]")

**Step 2 — Valor e mensagem:**
- "Valor" input (currency-masked, large display)
- Optional "Mensagem" field
- Display current available balance below the input as helper text: "Saldo disponível: R$ X" — and show an inline error if the amount exceeds balance: "Saldo insuficiente para esta transferência."
- Button "Continuar"

**Step 3 — Confirmação e segurança:**
- Summary card showing: recipient, amount (large, tabular), message (if any), and a "Revisar" /edit link to go back to previous steps
- Input: "Chave de segurança" (password-type field, with show/hide toggle) — explicit label clarifying this is different from the login password: helper text "Esta é a senha de 6 dígitos definida nas configurações de segurança."
- Primary destructive-toned button (since it's an outgoing/irreversible action, but keep it primary not red — use a confirmation dialog instead): "Confirmar envio" — opens a final confirmation dialog: "Confirmar envio de R$ X para [Nome]? Esta ação não pode ser desfeita." with "Cancelar" / "Confirmar" buttons.
- On success: success screen with CheckCircle, "PIX enviado com sucesso!", transaction summary, and buttons "Ver no extrato" + "Voltar ao início".
- On failure (insufficient funds, wrong security key, provider error): clear error message with recovery path, e.g., "Chave de segurança incorreta. Tente novamente." (refocus the security key field) or "Não foi possível concluir a transferência. Tente novamente em alguns minutos."

### 4.9 Extrato — Statement (`/app/extrato`)

**Purpose:** chronological list of all transactions (PIX in/out, fees).

**Layout (mobile & desktop):**
- Heading "Extrato" + filter controls: date range picker ("De" / "Até"), and a type filter (chips: "Todos", "Recebidos", "Enviados")
- Grouped list by date (sticky date-section headers: "Hoje", "Ontem", "12 de junho de 2026", etc.)
- Each transaction row: directional icon (colored, success=received/green with ArrowDownLeft, destructive/neutral=sent with ArrowUpRight), counterparty name + short description, time (HH:mm), and amount (right-aligned, tabular figures, with leading +/− sign and color)
- Tapping a row navigates to `/app/extrato/[id]` (detail page)
- **Empty state:** icon + "Nenhuma transação encontrada para o período selecionado." with a "Limpar filtros" action if filters are active.
- **Pagination/infinite scroll:** if the list is long (50+ items), virtualize the list for performance; show a "Carregar mais" button or infinite scroll with a loading spinner at the bottom.

### 4.10 Extrato Detail (`/app/extrato/[id]`)

**Layout:** Centered card (`max-w-md`).
- Large status icon + amount at top (color-coded by direction, with text label "Recebido"/"Enviado"/"Taxa")
- Detail rows (label/value pairs, each row separated by a subtle divider): "Data e hora", "Status" (badge: Concluído/Pendente/Falhou — using color + icon + text, not color alone), "Tipo" (PIX recebido / PIX enviado / Taxa), "Contraparte" (name + masked document if available), "ID da transação" (with a small "Copiar" icon button), "Descrição/mensagem" (if present)
- For failed transactions: show a "Motivo" field explaining why, plus a "Falar com o suporte" link if relevant.
- Action: "Compartilhar comprovante" button (generates/downloads a receipt — can be a simple share/download icon button)

### 4.11 Relatórios — Reports (`/app/relatorios`)

Already partially implemented with charts (entradas/saídas and saldo over time). Redesign for visual polish, keeping the existing data structure (date range filters, grouping by dia/semana/mês, summary cards for volume/taxas/ticket médio).

**Layout:**
- Heading "Relatórios" + filter bar (date range "De"/"Até" + "Agrupar por" select: Dia/Semana/Mês) — on mobile, filters collapse into a horizontal scrollable row or a "Filtros" sheet trigger.
- **Summary cards row (3 cards):** "Volume movimentado", "Taxas pagas", "Ticket médio" — each as a compact card with label (muted, small) + value (large, tabular, bold). On mobile, these can scroll horizontally or stack 1-column; on desktop, 3-column grid.
- **Chart 1 — Entradas × Saídas:** grouped/stacked bar chart (Recharts), green bars for entradas, red/neutral for saídas, with a visible legend, axis labels formatted in pt-BR (dates as `dd/mm`, currency on Y-axis as `R$ 1k`, `R$ 2k`), and tooltips on hover/tap showing exact values formatted as `R$ X,XX`.
- **Chart 2 — Saldo ao longo do tempo:** line/area chart showing balance trend, with a gradient fill under the line in the primary/accent color, smooth but not overly curved interpolation, and the same tooltip/axis conventions.
- **Empty state:** if `totalTransacoes === 0`, show a centered message "Nenhuma transação neste período." with an icon — do not render empty/broken chart axes.
- **Loading state:** skeleton placeholders for summary cards and chart areas (not a blank spinner-only screen) for loads > 300ms.
- **Error state:** centered message + "Tentar novamente" button (already implemented — preserve this pattern).
- All charts must provide a text-equivalent (e.g., a toggle to view the underlying data as a simple table) for screen-reader accessibility, and must remain readable/usable with `prefers-reduced-motion` (disable entrance animations, keep data immediately visible).

### 4.12 Contatos — Favorites (`/app/contatos`)

**Purpose:** manage a list of favorite PIX recipients for faster transfers.

**Layout:**
- Heading "Contatos" + primary button "Adicionar contato" (top-right on desktop, full-width or FAB on mobile)
- List of contact cards/rows: avatar (initials in a colored circle, derived deterministically from the name), name, masked PIX key (e.g., `***.***.123-45` for CPF), and a "..." overflow menu (Editar / Remover) per row
- Tapping a contact row offers quick action "Enviar PIX" → pre-fills `/app/enviar` step 1 with this contact's key
- **Add/Edit contact:** modal or sheet with fields "Nome", "Chave PIX" (with type auto-detection helper text), and a "Salvar"/"Cancelar" pair. Confirm before "Remover" with a destructive confirmation dialog.
- **Empty state:** icon (Users) + "Você ainda não tem contatos salvos." + "Adicionar contato" button.

### 4.13 Configurações / Segurança (`/app/config/seguranca`)

**Purpose:** change login password and the PIX "chave de segurança" (transfer PIN).

**Layout:** Single column (`max-w-md`), grouped into clearly separated sections (use `fieldset`/section headers):

1. **Seção: Senha de acesso** — "Senha atual", "Nova senha" (with strength helper text), "Confirmar nova senha". Button "Atualizar senha".
2. **Seção: Chave de segurança (PIX)** — explanation text: "Esta chave de 6 dígitos é exigida para confirmar transferências PIX. Mantenha-a em segredo." Fields: "Chave de segurança atual", "Nova chave (6 dígitos)" (numeric input, masked/dots while typing, with show/hide toggle), "Confirmar nova chave". Button "Atualizar chave de segurança".
3. **Seção: Sessões / Sair** (if applicable) — "Sair de todos os dispositivos" as a low-emphasis destructive action with confirmation dialog.

Each section shows inline success feedback on save (e.g., a temporary green checkmark + "Senha atualizada com sucesso." toast) and inline errors near the relevant field (e.g., "A senha atual está incorreta.").

### 4.14 Ajuda — Help & Support (`/app/ajuda`)

**Layout:**
- Heading "Ajuda"
- Search input at top: "Buscar nas perguntas frequentes" (with search icon)
- **FAQ accordion:** list of expandable Q&A items grouped by category (e.g., "PIX", "Segurança", "Conta"), using disclosure/accordion pattern with smooth expand/collapse (150-300ms), proper `aria-expanded` state
- **Contact support section** below FAQ: card with heading "Não encontrou o que precisava?", body text, and a button "Abrir chamado" that opens a simple support form (Assunto, Descrição, Enviar) — on submit, show success state "Chamado enviado! Responderemos em breve por e-mail."
- If the user has open support tickets, show a small list above the FAQ: "Seus chamados" with status badges (Aberto/Em andamento/Resolvido using color + icon + text).

---

## 5. Shared Component Specifications

Design a small, reusable component library covering (with all states: default, hover, focus, active/pressed, disabled, loading):

- **Buttons:** primary, secondary/outline, ghost, destructive, and icon-only variants. Sizes: sm (36px), default (40px), lg (44px+). Loading state replaces label with a spinner + keeps button width stable (no layout shift). Disabled state: 40-50% opacity + `cursor-not-allowed`, never just lower contrast text.
- **Inputs:** text, currency (masked, large variant for "Valor" fields), password (with show/hide toggle), select, date picker, search. All with visible labels (not placeholder-only), helper text slot, and error text slot directly below the field with `role="alert"`/`aria-live` for screen readers.
- **Cards:** standard content card, the "hero balance card" variant (dark/primary background), and summary/metric card (label + large value).
- **Badges/Status pills:** for transaction status (Concluído/Pendente/Falhou) and support ticket status — each combining color + icon + text.
- **Toast/Snackbar:** bottom-anchored on mobile, top-right on desktop, auto-dismiss 3-5s, `aria-live="polite"`, doesn't steal focus.
- **Modal/Dialog:** centered on desktop, bottom-sheet on mobile, with scrim 40-60% black, animates from trigger (scale+fade or slide-up), always offers a visible close affordance and Escape-to-close, and confirms before dismissing if there are unsaved changes.
- **Skeleton loaders:** for balance card, transaction lists, and chart areas — shimmer animation respecting reduced-motion.
- **Notification bell + panel:** as specified in §3.2.
- **Empty states:** consistent pattern — centered icon (muted color), short message, optional action button — reused across Extrato, Relatórios, Contatos, notifications.

---

## 6. Accessibility & Responsiveness Checklist

The final design must satisfy:

- Text contrast ≥ 4.5:1 (body) and ≥ 3:1 (large text/icons) in **both** light and dark themes, verified independently.
- All interactive elements have visible focus rings (2-4px) — never removed.
- All icon-only buttons have `aria-label`.
- Touch targets ≥ 44×44px with ≥ 8px spacing between adjacent targets.
- Forms: visible labels, inline validation on blur, error messages with cause + fix, `aria-live` for dynamic errors/toasts.
- No information conveyed by color alone (always pair with icon/text — critical for transaction direction and status badges).
- Respect `prefers-reduced-motion` everywhere (charts, skeletons, modal transitions, status pulses).
- Layout: no horizontal scroll on mobile; mobile-first breakpoints at 375 / 768 / 1024 / 1440px; safe-area padding for bottom navigation and any fixed elements on iOS.
- Currency values use tabular figures and pt-BR formatting (`R$ 1.234,56`); dates use pt-BR formatting (`dd/mm/aaaa`, weekday names in Portuguese).
- Provide both light and dark theme designs for every screen listed in Section 4.

---

## 7. Deliverables Expected

For each page/component listed above, produce:

1. A visual mockup/wireframe (mobile + desktop where layouts differ) for: default, loading, empty, error, and success states.
2. The design tokens (colors, typography, spacing, radius) as a reusable system, matching the values defined in Section 2 (adjust only if you identify a concrete accessibility issue — explain any deviation).
3. Annotated interaction notes for any non-obvious behavior (e.g., multi-step Enviar PIX flow, QR polling states, notification panel behavior).
4. All UI copy written out in full, in Brazilian Portuguese, ready to paste directly into the codebase — no placeholder text like "Lorem ipsum" or "[texto aqui]".

# UltraPay — Prompt for Claude Design (v2)

> Paste this whole document into claude.ai/design as the project brief. It replaces `claudedesing.md` (old Trust Navy + Premium Gold direction — discarded). This version locks the **Mint** design system already agreed in a prior session and asks for **every screen of the product**, described screen-by-screen with layout, content, states, and motion. Treat this as a full handoff: I am the backend engineer, you (Claude Design) own 100% of the frontend/UI. The Next.js app already has working APIs and a database — your prototypes will be translated 1:1 into React/Tailwind components by Claude Code afterwards, so be precise and complete, not just pretty.

---

## 0. How to use this brief

1. Read the whole thing before generating anything.
2. Start with the **Design System** section (Section 1) — build/confirm the foundation (colors, type, spacing, radius, shadows, motion, components) FIRST. Do not generate screens until the foundation is locked.
3. Then go screen by screen, in the order listed (Section 3). For each screen, generate the **light theme** version first, then the **dark theme** variant using the same layout.
4. All UI copy must be in **Brazilian Portuguese (pt-BR)**. Use the exact strings given where provided — they are real product copy, not placeholders.
5. All monetary values use **tabular/monospaced figures** (IBM Plex Mono) — never let numbers reflow or jiggle.
6. Every interactive element needs a visible focus state, a hover state, a pressed/active state, and (where relevant) a loading and disabled state. Describe these explicitly per component if not obvious.
7. Animations: keep durations between 150–340ms, ease-out for entrances, respect `prefers-reduced-motion`. Only animate transform/opacity. Call out the *specific* animation per element — don't leave it generic.

---

## 1. Design System — MINT (locked, build this first)

**Brand:** UltraPay — a PIX-based digital banking/payments app for Brazil (individuals and small businesses). Tone: trustworthy, calm, modern fintech. **Not** playful, **not** corporate-stiff. Think "clean light Swiss minimalism" — generous whitespace, restrained color, strong type hierarchy, money figures always crisp and tabular.

**Brand color:** Mint green is the FULL brand color — primary buttons, balance card, active nav states, focus rings, links, everything. This is a deliberate, confirmed choice (not a placeholder).

**Critical rule — color separation:** Brand mint must NEVER be confused with "money received / success." Use a **separate, warmer grass-green** for success/credit states (income, completed, "+"), and **red** for debit/error/"-". Direction (in vs out) must always be reinforced with an icon (arrow-down-left for received, arrow-up-right for sent) AND a +/- sign — never color alone.

### 1.1 Color tokens

**Light theme:**
```
Mint scale: 50 #ECFBF6, 100 #CFF4E7, 200 #A2E9D2, 300 #6BD8B7, 400 #2FBE97,
            500 #12A57F, 600 #0B8268 (PRIMARY), 700 #0A6A56 (hover/pressed),
            800 #0A5446, 900 #0A3F36

Surfaces: page background #F4FAF8, card/surface #FFFFFF, surface-2 (subtle panels) #EAF2EF,
          surface-inset (wells, code blocks) #F0F6F4

Text: primary #0C211B, muted #5F6F6A, subtle #93A39D

Borders: default #E2EBE7, strong #C8DAD3

Success/credit (grass green, distinct from mint): 50 #ECFDF3, 600 #16A34A, 700 #15803D
Danger/debit/error: 50 #FEF2F2, 600 #DC2626, 700 #B91C1C
Warning/pending: 50 #FFFBEB, 600 #D97706, 700 #B45309

Brand gradient (ONE gradient in the whole product — balance card hero ONLY):
  linear-gradient(140deg, #0C7A63 0%, #11A585 100%)
```

**Dark theme** (designed alongside light, not just inverted — desaturated/lightened tonal mint on deep green-black):
```
Mint scale: 50 #08231C, 100 #0B3026, 200 #0E4536, 300 #126048, 400 #1C9374,
            500 #25BD96, 600 #2DD4A7 (PRIMARY in dark), 700 #58E2BE, 800 #8EEDD3, 900 #C3F6E7

Surfaces: page background #0A1512, card/surface #11211C, surface-2 #16271F, surface-inset #0E1C17
Text: primary #E7F1EC, muted #93A8A0, subtle #61756D
Borders: default #203A30, strong #2C4D40

Success/credit: 50 #0E2A1E, 600 #22C55E, 700 #34D399
Danger/debit/error: 50 #2A1414, 600 #EF4444, 700 #F87171
Warning/pending: 50 #2A2008, 600 #F59E0B, 700 #FBBF24

Brand gradient (dark variant): linear-gradient(140deg, #0B6E59 0%, #14A083 100%)
```

Build BOTH themes together with a toggle (sun/moon icon, top bar). Every screen below should be checked in both.

### 1.2 Typography

- **UI/headings/body:** IBM Plex Sans, weights 300/400/500/600/700.
- **All numbers and money values:** IBM Plex Mono, tabular figures (`font-variant-numeric: tabular-nums`). This applies to balance, transaction amounts, fees, percentages, dates in tables, account numbers — anything numeric.
- Type scale: Display 36px (1.1 line-height) for hero balance; H1 28px; H2 22px; H3 18px; Body 16px (1.5 line-height); Body-small 14px; Label 12px (uppercase, +4% letter-spacing — used sparingly for tiny tags like "PIX" or "SALDO DISPONÍVEL").
- Sentence case for all titles, buttons, and labels EXCEPT the small tracked labels above.

### 1.3 Spacing, radius, shadows, motion

- Spacing rhythm: 4px base, increments of 4/8/12/16/20/24/32/40/48/64px. Generous padding inside cards (20-24px).
- Radius: 8px (inputs, chips, badges), 12px (buttons, base controls), 16px (cards, bottom sheets), 20px (balance/hero card, modals), full/pill (avatars, status pills).
- Shadows: 5-step scale from a barely-visible `xs` (1px, 4% black) up to `lg` (32px blur, 12% black) for modals; a special warm `shadow-brand` (mint-tinted, 22% opacity) for the balance card and primary CTA on hover.
- Cards: white/surface background, 1px solid border (`#E2EBE7` light / `#203A30` dark), radius 16px, shadow-xs at rest. On hover (if interactive): shadow-sm + very subtle lift. On press: `scale(0.99)`.
- Motion: 150ms (micro, e.g. button press, icon swap), 220ms (default, e.g. panel open, route content fade), 340ms (larger, e.g. modal/sheet enter). Ease-out `cubic-bezier(.16,1,.3,1)` for entrances, ease-in for exits, standard `cubic-bezier(.4,0,.2,1)` for state toggles.

### 1.4 Iconography

Lucide icon set exclusively, 1.75–2px stroke, sizes 16/20/24px. Never use emoji as icons. Key icon mapping:
- Início (Home) = `home`
- Receber = `arrow-down-left` (direction/list rows) or `qr-code` (action)
- Enviar = `arrow-up-right` (direction/list rows) or `send` (action)
- Extrato = `receipt-text`
- Relatórios = `bar-chart-3`
- Contatos = `users`
- Segurança = `shield-check` / `key-round` / `lock`
- Notificações = `bell`
- Sucesso = `check-circle-2`
- Erro = `x-circle` or `alert-triangle`
- Pendente = `clock`
- Copiar = `copy`
- Tema = `sun` / `moon`

### 1.5 Core component library to design once, reuse everywhere

Design these as standalone components (with all states) before/while doing screens — every screen below references them:

1. **Button** — variants: primary (mint fill, white text, `--primary-hover` darken on hover, focus ring 2px mint offset 2px, disabled = 40% opacity), secondary (surface-2 fill, mint-700 text), outline, ghost, destructive (red), link. Sizes: default (44px height — touch target), small (36px), large (52px). Loading state = spinner replaces label, button stays same width.
2. **Input / Field** — label above field (never placeholder-only), helper text below, error state (red border + red helper text with icon, message states cause AND fix), focus = mint ring. Variants: text, email, password (with show/hide eye toggle), CPF (masked 000.000.000-00), phone (masked), PIX key, search (with leading search icon).
3. **MoneyInput** — large, tabular-mono, "R$" prefix fixed, right-aligned digits, big touch-friendly numeric keypad-friendly on mobile.
4. **Select / Dropdown** — same field chrome as Input, chevron-down icon, mint-highlighted active option.
5. **Checkbox / Radio** — 20px, mint fill when checked, smooth check-mark draw-in (150ms).
6. **Card** — base container described in 1.3.
7. **BalanceCard** — the hero element of the dashboard. Uses the ONE brand gradient. White/near-white text. Shows: small label "SALDO DISPONÍVEL" (tracked uppercase), large balance figure (mono, 36px), small secondary line "A liberar: R$ X" if > 0, and 2 quick-action buttons (Receber / Enviar) as pill buttons with translucent white fill over the gradient.
8. **MetricCard** — small stat card: icon, label, value (mono), optional trend delta (+/− with color).
9. **TransactionRow** — list item: left = direction icon in a tinted circle (success-tinted for cash_in, neutral/red-tinted for cash_out) + counterpart name/description + relative date; right = amount (mono, "+R$ x,xx" green for cash_in / "-R$ x,xx" for cash_out) + small status pill below it if not "completed".
10. **StatusBadge / Badge / Pill** — pending (amber, clock icon), completed (success green, check icon), failed/rejected/expired (red, x icon), processing (mint, subtle pulse animation).
11. **AlertBanner** — inline banner for page-level messages (info/success/warning/error), icon + text + optional action link, dismissible.
12. **EmptyState** — centered icon (in a soft circle), title, short description, optional CTA button. Used for "no transactions yet", "no contacts yet", etc.
13. **Skeleton** — shimmer placeholders for loading states (cards, rows, balance).
14. **Toast** — bottom-center (mobile) / bottom-right (desktop) transient notification, auto-dismiss 4s, slide+fade in/out.
15. **Avatar** — initials-based circular avatar (mint-tinted background, mint-700 initials) for contacts.
16. **FilterChips** — horizontal scrollable row of pill toggles (e.g. "Todos", "Recebido", "Enviado", "Pendente") — active = mint fill.
17. **StepIndicator** — for multi-step flows (Enviar PIX, Cadastro/KYC): horizontal dots/segments showing current step, mint fill for completed/current.
18. **NotificationBell** — bell icon, small red dot/counter badge for unread count, opens a dropdown/sheet list of notifications.
19. **Sidebar** (desktop ≥1024px, 240px wide, fixed left) — logo at top, nav items with icon+label (active = mint background tint + mint-700 text + left accent bar), user/account area + theme toggle at bottom.
20. **BottomNav** (mobile <1024px, fixed bottom, max 5 items) — icon + tiny label, active = mint icon/label + small dot indicator above the icon.
21. **TopBar** — page title (H1/H2), NotificationBell, ThemeToggle, on mobile also a back button on detail pages.

---

## 2. Project context (what the product does)

UltraPay is a **PIX payments account** for Brazilian users. Core flows:

- **Cadastro/Onboarding:** sign up with email + CPF + password → KYC identity verification (via a third-party provider, Didit) → account approved/pending/rejected.
- **Saldo (balance):** users hold a BRL balance (`saldoDisponivelCents` = available now, `saldoALiberarCents` = funds still clearing). There's also a daily transaction limit (`dailyLimitCents`, default R$5.000) and a computed "valor máximo que pode sacar agora" considering fees.
- **Receber (Receive):** generate a PIX charge ("cobrança") — user enters an amount + optional description, app generates a PIX QR code/copy-paste code (EMV payload) with an expiration time. Charge has states: `pending`, `paid`, `expired`. Every charge shows: valor (gross), taxa (fee), líquido (net credit) — fee is locked at creation.
- **Enviar (Send):** transfer money out via PIX to a contact's PIX key (CPF, CNPJ, email, phone, or random/EVP key). Multi-step: pick/enter recipient → enter amount (shows fee + net debit) → confirm (maybe with a 6-digit security PIN) → result (success/failed/pending).
- **Extrato (Statement):** paginated list of all transactions (`cash_in`/`cash_out`), each with state (`pending_payment`, `processing`, `confirmed`, `completed`, `failed`, `rejected`, `expired`), gross value, fee, net value, counterpart, date. Filterable by direction, state, date range, free-text search. Tapping a row opens a detail view.
- **Relatórios (Reports):** aggregated totals (received vs sent, fees paid, net) over a period, grouped by day/week/month, shown as charts.
- **Contatos (Contacts):** saved PIX recipients (name, PIX key + key type, bank name). CRUD.
- **Segurança (Security):** change password, set/change a 6-digit security PIN (used to confirm sends), view recent account activity/audit log.
- **Notificações:** in-app notifications — new login, PIX received, PIX sent (completed/failed), KYC status changes.
- **Ajuda (Help/Support):** FAQ + support ticket form (subject + description), ticket status tracking (aberto/em_andamento/resolvido).

All money is in BRL, stored as integer cents — always render as `R$ 1.234,56` (Brazilian formatting: `.` thousands, `,` decimals).

---

## 3. Screens — design every one of these, light + dark

For each screen: build desktop (≥1024px, uses Sidebar) AND mobile (<1024px, uses BottomNav) layouts. Authenticated screens share the app shell: Sidebar/BottomNav + TopBar.

### 3.1 Landing page (marketing, public, no shell)

**Goal:** convert visitors into signups. Single long-scroll page.

- **Header:** logo left, nav links ("Recursos", "Como funciona", "Segurança") center, "Entrar" (ghost button) + "Criar conta" (primary button) right. Sticky, slightly elevated (shadow-xs) on scroll.
- **Hero section:** Large H1 in pt-BR, e.g. "Receba e envie PIX em segundos, sem complicação." Subheading explaining UltraPay in 1-2 sentences. Primary CTA "Criar conta gratuita" + secondary "Já tenho conta". Visual: a stylized mock of the BalanceCard/phone UI (no real photos of people — abstract shapes/mockups only), using the brand gradient subtly. Entrance animation: hero text + CTA fade-up staggered 50ms each; mock UI fades+scales in slightly delayed.
- **"Recursos" (Features) section:** 3-4 feature cards in a grid (PIX instantâneo, Taxas transparentes, Relatórios completos, Segurança de dados) — icon + title + 1-line description each. Cards lift slightly on hover (shadow-sm, 150ms).
- **"Como funciona" (How it works) section:** 3-step horizontal process (Crie sua conta → Verifique sua identidade → Comece a usar o PIX), connected by a line, with StepIndicator-style numbered circles (mint).
- **"Segurança" (Security/trust) section:** short copy about KYC, encryption, PIX regulation (Banco Central), with shield icon and 2-3 trust bullet points.
- **Footer:** logo, copyright, links (Termos, Privacidade, Ajuda), social icons if relevant. Muted background (surface-2).

No photos of people anywhere. Only icons, shapes, abstract mockups, gradients.

### 3.2 Login (Entrar)

Public, no shell, centered card layout (max-width ~400px) on the `bg` page background.

- Logo/wordmark top-center.
- H1 "Entrar" + small subtitle "Acesse sua conta UltraPay".
- Field: E-mail (type email, autocomplete email).
- Field: Senha (password, with show/hide toggle).
- Error state: AlertBanner above the form, red, e.g. "Credenciais inválidas. Verifique seu e-mail e senha." with `alert-triangle` icon — appears with a 150ms fade+shift-down when login fails, shakes the form subtly (one 200ms horizontal shake, respects reduced-motion).
- Primary button "Entrar" full-width, shows spinner + "Entrando…" while pending.
- Below: "Não tem conta? Criar conta" link to cadastro.
- Optional: "Esqueci minha senha" link (subtle, muted).

### 3.3 Cadastro (Sign up)

Same centered-card public layout.

- H1 "Criar conta" + subtitle "Leva menos de 2 minutos".
- Fields (with inline validation on blur, not per-keystroke): Nome completo, E-mail, CPF (masked 000.000.000-00, validated), Senha (password + show/hide, helper text "Mínimo 8 caracteres"), Confirmar senha (must match — error if not).
- Checkbox: "Li e aceito os Termos de Uso e Política de Privacidade" (links inline) — required.
- Primary button "Criar conta" full-width, disabled until required fields valid + checkbox checked.
- Below: "Já tem conta? Entrar" link.
- On success → redirect flow continues to Onboarding/KYC (3.4).

### 3.4 Onboarding — KYC start

Centered card, but slightly larger (max-width ~480px), can include a progress/step element since this follows signup.

- H1 "Verifique sua identidade" + explanation: 2-3 sentences on why (regulatory requirement for PIX accounts, Banco Central).
- Visual: simple icon illustration (shield + id card outline, line-art style, mint accent) — no photos.
- Bullet list with icons: o que você vai precisar (documento com foto, selfie, conexão estável).
- Primary button "Iniciar verificação" — triggers redirect to the verification provider. Loading state while the session is being created.
- Secondary text: "Isso é necessário para sua segurança e para cumprir regulamentações do Banco Central."

### 3.5 Onboarding — Retorno (KYC return states)

Same centered-card shell, content varies by KYC result — design all 3 states:

- **Aprovado (approved):** large success icon (`check-circle-2`, success-green, in a soft success-tinted circle, scales in with a gentle bounce ~340ms), H1 "Identidade verificada!", subtitle "Sua conta está pronta. Você já pode usar o UltraPay.", primary button "Ir para o painel" → `/app`.
- **Em análise / pendente (in_review/pending):** clock icon (warning-amber, soft pulse animation), H1 "Verificação em andamento", subtitle explaining it can take a few minutes/hours, "Você será notificado quando estiver pronto.", secondary button "Atualizar status" (re-checks), maybe disabled primary "Ir para o painel" with explanatory tooltip.
- **Reprovado (rejected):** alert icon (danger-red), H1 "Não foi possível verificar sua identidade", subtitle with cause + fix copy (e.g. "Os documentos enviados não puderam ser confirmados. Tente novamente com fotos nítidas e bem iluminadas."), primary button "Tentar novamente" (restart KYC), link "Precisa de ajuda? Fale com o suporte".

### 3.6 Dashboard (Início) — `/app`

Main authenticated home. Shell: Sidebar/BottomNav + TopBar (title "Início").

- **BalanceCard** (top, full-width on mobile / large on desktop): see component spec 1.5.7. Show `saldoDisponivelCents` as the big figure; if `saldoALiberarCents > 0`, show "A liberar: R$ x,xx" as a secondary line with a small `clock` icon. Two pill quick actions: "Receber" (arrow-down-left icon) and "Enviar" (arrow-up-right icon) — these route to 3.7 / 3.9. Subtle entrance: card fades+scales from 98%→100% on page load (220ms).
- **Row of MetricCards** below balance (2-4 cards, responsive grid): e.g. "Recebido este mês", "Enviado este mês", "Limite diário restante" (using `dailyLimitCents`), each with icon + label + mono value, maybe small trend arrow.
- **"Atividade recente" (Recent activity) section:** H2 title + "Ver tudo" link (→ Extrato). List of last 5 TransactionRows. If empty: EmptyState "Nenhuma movimentação ainda" with `receipt-text` icon and a "Receber seu primeiro PIX" CTA.
- Loading state: BalanceCard + MetricCards + rows all show Skeleton shimmer on first load.

### 3.7 Receber (Receive / generate charge) — `/app/receber`

Shell + TopBar "Receber". Likely a 2-step or single-form-then-result flow.

- **Form state:** Card with MoneyInput "Valor" (large, prominent, R$ prefix), optional text Input "Descrição (opcional)". Below: small note showing the fee that will apply and the resulting "Você recebe" net value, updating live as the user types (use `.tnum` for all three: valor / taxa / líquido — taxa and líquido in muted color, never green for the fee). Primary button "Gerar cobrança".
- **Result state (QR/charge generated):** Card centered, large QR code placeholder (square, rounded corners, bordered) generated from the EMV payload. Below QR: the copy-paste PIX code in a `surface-inset` monospace block with a "Copiar" button (`copy` icon → becomes `check` + "Copiado!" for 2s on click, with a tiny toast). Show: valor, taxa, líquido again (tabular). StatusBadge "Aguardando pagamento" (pending, amber, with the pulse animation) that the UI would poll/update — describe a transition: when status flips to paid, StatusBadge animates (cross-fade 220ms) to "Pago" (success green, check icon) and a small confetti-free success pulse (scale 1→1.03→1 once) plays on the card border. Countdown text showing time until `expiresAt` (e.g. "Expira em 14:32"), turning amber under 1 minute, then if expired → StatusBadge "Expirada" (red) + button "Gerar nova cobrança".
- "Nova cobrança" link/button to reset back to form state.

### 3.8 Receber — Detalhe (charge detail) — `/app/receber/[id]`

Reuses most of the "result state" layout above but as a read-only detail view (e.g. reached from Extrato). TopBar has a back arrow + "Cobrança". Shows: status badge, valor/taxa/líquido, descrição, data de criação, data de pagamento (if paid), QR/copy-paste code (still copyable even if paid, for reference). If expired/paid, de-emphasize the QR (reduce opacity ~60%) since it's no longer actionable.

### 3.9 Enviar (Send PIX) — `/app/enviar`

Shell + TopBar with back arrow + "Enviar". This is a **3-step flow** using the StepIndicator component at top (steps: "Destinatário", "Valor", "Confirmar").

- **Step 1 — Destinatário:** Search Input (search icon) filtering a list of saved Contatos (Avatar + name + masked PIX key, tap to select). Below the list, a secondary action "Usar uma chave PIX nova" expands a Select (tipo de chave: CPF/CNPJ/E-mail/Telefone/Aleatória) + Input for the key value (masked per type). "Continuar" button enabled once a recipient is chosen/entered. Transition to step 2: content slides left (220ms, ease-out), StepIndicator advances.
- **Step 2 — Valor:** Shows selected recipient as a small summary chip at top (Avatar + name, with an "Alterar" link back to step 1). MoneyInput "Valor a enviar" (large). Live-updating breakdown card below (tabular): Valor, Taxa, **Total debitado** (bold). AlertBanner (warning) if amount exceeds available balance or daily limit, with cause+fix copy ("Saldo insuficiente. Seu saldo disponível é R$ x,xx."). "Continuar" disabled while invalid.
- **Step 3 — Confirmar:** Summary card: recipient, valor, taxa, total, "Você está enviando para [nome] via PIX [tipo de chave]". If the user has a security PIN configured, show a 6-digit `SecurityKeyInput` (6 separate boxes, numeric, auto-advance, mint focus ring) with label "Digite seu PIN de segurança para confirmar". Primary button "Confirmar envio" — on press shows a full-button spinner ("Processando…"), disabled, ~1-2s simulated.
- **Result (success/failed/pending):** Replaces the step content (not a new route) with a centered result panel:
  - Success: `check-circle-2` success-green icon scaling in (340ms gentle overshoot), H2 "PIX enviado!", summary recap, buttons "Ver no extrato" (secondary) + "Voltar ao início" (primary).
  - Failed: `x-circle` danger-red icon, H2 "Não foi possível enviar", cause+fix copy ("O valor foi devolvido ao seu saldo. Tente novamente ou verifique a chave PIX do destinatário."), buttons "Tentar novamente" + "Voltar ao início".
  - Pending/processing: `clock` icon with subtle pulse, H2 "Processando seu PIX", copy "Isso pode levar alguns instantes. Você será notificado quando concluir.", button "Voltar ao início".

A "Cancelar"/back affordance must exist at every step (StepIndicator steps before current are clickable to go back; step 1 back arrow exits to Dashboard with an unsaved-progress confirmation if step > 1).

### 3.10 Extrato (Statement) — `/app/extrato`

Shell + TopBar "Extrato".

- **FilterChips row** (horizontal scroll on mobile): "Todos", "Recebidos" (cash_in), "Enviados" (cash_out), "Pendentes", "Concluídos" — active chip = mint fill.
- **Search Input** (optional, top-right on desktop / below chips on mobile) — filters by counterpart name.
- **Date range** control (e.g. two small date inputs or a "Período" dropdown with presets: "Últimos 7 dias", "Este mês", "Personalizado").
- **List of TransactionRows**, grouped by date with sticky date-section headers ("Hoje", "Ontem", "12 de junho", etc — small muted label). Each row tappable → 3.11.
- Pagination: "Carregar mais" button at bottom OR infinite scroll with a loading Skeleton row appended.
- Empty state (no results for filter): EmptyState "Nenhuma transação encontrada para esse filtro" with a "Limpar filtros" action.

### 3.11 Extrato — Detalhe (transaction detail) — `/app/extrato/[id]`

TopBar back arrow + "Detalhes da transação".

- Top: large direction icon in tinted circle (success-tinted for cash_in / neutral for cash_out), big tabular amount with sign and color (+green / -default text, never red unless failed/rejected — failed shows red StatusBadge instead), StatusBadge below.
- Detail rows (label left, value right, each row separated by hairline border): Tipo (Recebido/Enviado), Contraparte, Valor, Taxa, Valor líquido, Data, Referência/ID (mono, smaller, with a copy button).
- If `estado` is `failed`/`rejected`/`expired`: AlertBanner explaining what happened in plain pt-BR with cause+fix, e.g. "Este PIX não pôde ser concluído e o valor foi devolvido ao seu saldo."
- Action: "Compartilhar comprovante" (secondary button) if completed — opens share/export (can be a placeholder action).

### 3.12 Relatórios (Reports) — `/app/relatorios`

Shell + TopBar "Relatórios".

- **Period selector** at top: segmented control or chip group for grouping — "Diário", "Semanal", "Mensal" — plus a date-range picker.
- **Summary row of MetricCards**: "Total recebido" (success-tinted accent), "Total enviado", "Taxas pagas" (muted, never green), "Líquido" (bold).
- **Main chart**: a clean bar or area chart (SVG-based, not heavy chart-library look) comparing recebido vs enviado over the selected period/grouping. Bars: recebido in mint-400/success tones, enviado in a neutral gray-mint or outline bars — clear legend. Tooltip on hover shows exact tabular values for that bucket. Bars animate growing from baseline on first render (staggered 30ms per bar, ease-out, 220ms each).
- **Secondary breakdown**: small donut or stacked bar showing "Taxas vs líquido" proportion, OR a simple list of top counterparts by volume.
- Export action: "Exportar CSV" button (secondary, top-right).
- Empty/no-data state: EmptyState "Sem dados para o período selecionado".

### 3.13 Contatos (Contacts) — `/app/contatos`

Shell + TopBar "Contatos" + a "+" primary button (top-right) opening an "Adicionar contato" form (modal/sheet on mobile, side panel or modal on desktop).

- **List**: each contact = Avatar (initials, mint-tinted) + nome + masked PIX key (with type icon/label, e.g. "CPF •••.•••.123-45") + banco (if present, small muted text). Row actions on hover/long-press: edit (pencil) and delete (trash, red) icons, or a kebab menu.
- **Search Input** at top to filter contacts by name.
- **Add/Edit form** (modal): Input Nome, Select Tipo de chave (CPF/CNPJ/E-mail/Telefone/Aleatória), Input Chave PIX (masked per type), Input Banco (optional). Save/Cancel buttons. Modal enters with scale+fade from trigger (340ms).
- **Delete confirmation**: small confirmation dialog "Remover [nome] dos seus contatos?" with Cancelar/Remover (destructive) buttons.
- Empty state: EmptyState "Você ainda não tem contatos" + "Adicionar contato" CTA, `users` icon.
- Tapping a contact's PIX key icon could prefill "Enviar" flow (3.9) — design the row as clickable with a subtle hover affordance.

### 3.14 Segurança (Security) — `/app/config/seguranca`

Shell + TopBar "Segurança". Organized as a list of setting sections (cards), each with a title, description, and action.

- **Card: Alterar senha** — fields: Senha atual, Nova senha (helper "Mínimo 8 caracteres, diferente da atual"), Confirmar nova senha. Button "Salvar nova senha". Inline success Toast on save. Error states use the cause+fix pattern (e.g. "Senha atual incorreta.").
- **Card: PIN de segurança** — explanation that this PIN confirms PIX sends. If not set: button "Criar PIN" → SecurityKeyInput (6 digits) twice (set + confirm). If set: "Alterar PIN" flow requires current PIN first. Show a StatusBadge "Configurado" (success) or "Não configurado" (warning) next to the title.
- **Card: Atividade recente** — small table/list of audit log entries: ação, data/hora, dispositivo/IP (muted, mono for IP), resultado (success/failure StatusBadge). Paginated or "Ver mais".
- All destructive/sensitive confirmations (e.g. changing PIN) get a confirmation step.

### 3.15 Ajuda (Help/Support) — `/app/ajuda`

Shell + TopBar "Ajuda".

- **FAQ section**: accordion list of common questions (pt-BR, write 5-6 realistic ones about PIX limits, taxas, prazos, KYC, segurança) — each item expands/collapses with a chevron rotating 180° (150ms) and content height-animating open (use max-height or grid-template-rows trick, 220ms ease-standard).
- **"Abrir um chamado" (Open a ticket) form**: Select Assunto (categorias: Pagamentos, Conta, Segurança, Outro), Textarea Descrição, button "Enviar chamado". On submit: success Toast + the form is replaced with a confirmation card "Chamado #XXXX criado. Nossa equipe responde em até 24h."
- **"Meus chamados" (My tickets) list**: each ticket = assunto, data, StatusBadge (Aberto=warning, Em andamento=mint/processing, Resolvido=success). Tapping expands to show descrição + any resolution notes.

---

## 4. Cross-cutting requirements

- **Notifications dropdown/sheet** (from NotificationBell, available on every authenticated screen): list of notification items (título + mensagem + relative time), unread = subtle mint-tinted background + small dot; tapping marks as read (dot fades out 150ms). Types to cover: "Novo login detectado", "PIX recebido", "PIX enviado" (success/failed variants), KYC status changes. Empty state: "Nenhuma notificação ainda."
- **Theme toggle**: sun/moon icon button, instantly swaps the whole UI between light/dark with a smooth 220ms crossfade on background/text colors (no jarring flash).
- **Responsive behavior**: Sidebar (desktop ≥1024px) collapses to BottomNav (mobile <1024px, max 5 items: Início, Receber, Enviar, Extrato, mais/Ajuda — group Relatórios/Contatos/Segurança under a "Mais" tab if needed to respect the 5-item limit). TopBar always present.
- **Loading & error states**: every data-driven screen needs a Skeleton loading state and a generic error state (AlertBanner "Não foi possível carregar. Tente novamente." + retry button).
- **Accessibility**: AA contrast in both themes, 44px minimum touch targets, visible focus rings everywhere, never rely on color alone (always pair with icon/text/sign).

---

## 5. Deliverable expectations

- Confirm/build the Section 1 design system as the foundation for this project (so it auto-applies to everything below).
- Produce all 15 screens (3.1–3.15), light + dark, desktop + mobile where layouts differ meaningfully.
- For each screen, make interactive states (hover/focus/pressed/loading/empty/error) inspectable, not just the happy path.
- Keep the component library (Section 1.5) consistent and reused — don't redesign a button or card differently per screen.
- Flag any ambiguity inline rather than guessing silently — but the brand direction (mint), structure (Clean Light/Swiss minimal), and content (pt-BR copy given above) are locked and should not be re-litigated.

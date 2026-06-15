# UltraPay — DESIGN v2

> Spec de design. Sem implementação ainda — base para gerar o plano (`writing-plans`) depois de aprovado.
> Referência visual: dashboard + landing da BSPay (https://www.bspay.co/) — saldo em destaque, glow verde, mockups de device, notificações PIX animadas — adaptada ao domínio do UltraPay (carteira PIX individual, não merchant).

**Estrutura do documento:**
- **PARTE A — App (Dashboard + Shell)** — §1 a §9 (área logada `/app`)
- **PARTE B — Landing Page pública** (`/`) — §10 a §19

---

## 0. Marca & Logo (fonte da verdade das cores)

Logo oficial (`/Users/r.montoya/Downloads/...ultrapay.png`): **símbolo = "U" com seta pra cima** (saque/dinheiro subindo) + wordmark **`ultrapay`** em minúsculas.

**Cor da marca (amostrada do PNG): `#63D0A0`** — mint claro e vibrante. É a cor que deve "bater" em toda a UI: logo, glow, gradientes, acentos. A paleta atual do `globals.css` é ancorada num mint **escuro** (`--mint-600 #0b8268`) — precisa ser **re-tonalizada** pra girar em torno do verde da logo.

### 0.1 Re-tonalização da escala mint (ancorada na logo)

`#63D0A0` vira o passo **mint-400**. Nova escala proposta (light):

| Token | Hex novo | Antes | Uso |
|---|---|---|---|
| `--mint-50` | `#ECFBF6` | `#ecfbf6` | fundos sutis, accent |
| `--mint-100` | `#D6F6EA` | `#cff4e7` | chips, glow claro |
| `--mint-200` | `#B0ECD6` | `#a2e9d2` | orbs de glow, borda accent |
| `--mint-300` | `#86E0BE` | `#6bd8b7` | hover claro |
| **`--mint-400`** | **`#63D0A0`** | `#2fbe97` | **cor da logo / marca** |
| `--mint-500` | `#36B98A` | `#12a57f` | fills vivos |
| `--mint-600` | `#1E9E73` | `#0b8268` | **primary** (CTA, ainda contrasta em branco) |
| `--mint-700` | `#15795A` | `#0a6a56` | hover/pressed, links em texto |
| `--mint-800` | `#0F5B45` | `#0a5446` | texto sobre claro |
| `--mint-900` | `#083B2E` | `#0a3f36` | texto em gradiente, frame do device |

> Mais vivo/verde que o atual, sem perder contraste. **Decisão de contraste:** `#63D0A0` puro **reprova** pra texto fino em branco (ratio ~1.8). Então:
> - **Logo, glow, gradiente, fills grandes, ilustração** → usam `#63D0A0` (mint-400) à vontade.
> - **Botão primário / CTA** → fundo `--primary` (mint-600 `#1E9E73`) com texto branco (AA ok), **ou** fundo `#63D0A0` com **texto escuro `--mint-900`** (visual Nubank/Stripe, mais "logo"). Recomendo o 2º no hero pra casar com a marca.
> - **Links / texto verde sobre branco** → mint-700 (`#15795A`).

### 0.2 Gradiente de marca (ajustado pra logo)

```
--gradient-brand:      linear-gradient(140deg, #1E9E73 0%, #63D0A0 100%);  /* termina na cor da logo */
--gradient-brand-deep: linear-gradient(140deg, #0F5B45 0%, #1E9E73 100%);
```

Glow/orbs da landing: `mint-200 #B0ECD6` e `mint-100 #D6F6EA` (luz verde clara da logo).

### 0.3 Logo na UI

- Substituir o placeholder atual `[U]` (quadrado com letra "U", `sidebar.tsx` linha 36 e `navbar`) pela **logo real** — usuário fornece **PNG** depois. Implementar com `<Image>` apontando pra `public/logo-mark.png` / `public/logo-full.png`; deixar o caminho pronto e um placeholder temporário até o PNG chegar.
- Wordmark sempre **minúsculo `ultrapay`** (hoje o código usa `UltraPay` camelCase — alinhar onde for texto).
- Prever variante branca pra usar sobre o gradiente (hero card, CTA final): `public/logo-mark-white.png`.

> **Esta seção §0 é a fonte da verdade.** Onde §5/§10/§12 citam verdes específicos, valem os hex re-tonalizados acima.

---

# PARTE A — APP (DASHBOARD + SHELL)

---

## 1. Objetivo

Layout atual (`app/app/page.tsx`) é uma lista vertical de cards-link, ocupando ~480px de largura no centro de telas widescreen — resto da tela vazio. Resultado: parece um menu, não uma dashboard financeira.

Novo objetivo:
- Usar a largura útil da tela (sidebar 240px + conteúdo fluido, sem `max-w` central artificial)
- Mostrar **saldo e movimentação do dia** imediatamente, sem clique
- Densidade de informação tipo "internet banking": stats, gráfico, tabela de transações, ações rápidas, contatos e alertas — tudo visível na primeira tela (acima da dobra em desktop)
- Tema claro (já é o padrão do projeto — paleta "Mint" em `app/globals.css`, AA-compliant). **Não criar paleta nova.**
- Estilo: cards com `radius-lg` (16px), `shadow-sm`/`shadow-md`, 1 único gradiente permitido (`--gradient-brand`) reservado pro card de saldo.

---

## 2. Princípios / tokens (existentes, mantidos)

`app/globals.css` já define um design system completo e correto para o objetivo:

- **Cores**: `--primary` (mint-600), `--success` (verde grass, dinheiro entrando), `--destructive` (vermelho, dinheiro saindo), `--warning` (âmbar, pendente) — todas com contraste AA já calculado, dark mode pareado.
- **Tipografia monetária**: classe `.tnum` (tabular nums) — usar em **todo** valor em R$ pra evitar jitter.
- **Radius**: `--radius-lg` (cards), `--radius-xl` (card de saldo/hero).
- **Gradiente**: `.bg-gradient-brand` — único gradiente permitido, reservado pro hero de saldo.
- **Sombras**: `--shadow-sm` (cards padrão), `--shadow-md` (hover/destaque), `--shadow-brand` (hero).

Nenhum token novo necessário. O problema é 100% de **layout/composição**, não de paleta.

---

## 3. Libs novas

| Lib | Uso | Comando |
|---|---|---|
| `recharts` | Gráfico de fluxo financeiro (área/linha) | `npm install recharts` |
| shadcn `card` | Base de todos os widgets do dashboard | `npx shadcn@latest add card` |
| shadcn `table` | Tabela de últimas transações | `npx shadcn@latest add table` |
| shadcn `badge` | Status de transação (confirmado/pendente/falhou), tags | `npx shadcn@latest add badge` |
| shadcn `avatar` | Avatar do usuário (sidebar) e contatos favoritos | `npx shadcn@latest add avatar` |
| shadcn `progress` | Barra de limite diário restante | `npx shadcn@latest add progress` |

Hoje só existem `button`, `input`, `label` em `components/ui/`. Os componentes shadcn acima foram validados via 21st.dev MCP (padrão `Card`/`CardHeader`/`CardTitle`/`CardContent`/`CardToolbar`, compatível com os tokens `--card`, `--border`, `--radius-lg` já existentes — zero conflito de tema).

---

## 4. Layout shell

### 4.1 Container de conteúdo

`app/app/layout.tsx` hoje: `<main className="flex-1 pb-[...] lg:pb-6">{children}</main>` — sem max-width, então o "centralizado" vem das **páginas internas** (ex: `<main className="p-6">` sem grid). Fix: páginas usam grid full-width com `gap`, padding generoso (`p-4 lg:p-8`), sem `max-w-*` central. Em telas ultrawide (>1920px), aplicar `max-w-[1600px] mx-auto` só pra não esticar infinitamente — mas isso é teto generoso, não centralização estreita.

### 4.2 Sidebar (`components/app-shell/sidebar.tsx`)

Mantém estrutura (240px fixa, logo+nome no topo, nav primária/secundária, toggle de tema no rodapé). Adiciona:

- **Bloco de saldo resumido** abaixo do logo: mini-card com "Saldo disponível" + valor `.tnum` pequeno + ícone de olho (toggle mostrar/ocultar saldo — privacidade). Fonte: `/api/conta`.
- **Bloco de usuário** no rodapé, acima do toggle de tema: `Avatar` (iniciais) + nome + e-mail truncado + ícone de "sair". Substitui o footer atual que só tem o toggle de tema sozinho — agora fica `[Avatar Nome/Email]` em uma linha e `[Tema | Sair]` na linha de baixo.

```
┌─────────────────────────┐
│ [U] UltraPay             │
├─────────────────────────┤
│ 👁 Saldo disponível       │
│    R$ 12.480,32          │
├─────────────────────────┤
│ ▸ Início                 │
│ ▸ Receber                │
│ ▸ Enviar                 │
│ ▸ Extrato                │
│ ▸ Relatórios             │
│ ──────────────           │
│ ▸ Contatos               │
│ ▸ Segurança               │
│ ▸ Ajuda                  │
├─────────────────────────┤
│ [👤] Ruan Pablo           │
│      contato@...         │
│ Tema ●○        [Sair]    │
└─────────────────────────┘
```

### 4.3 TopBar (`components/app-shell/top-bar.tsx`)

- Mantém título da página à esquerda (`titleForPath`).
- Adiciona saudação contextual: "Olá, Ruan 👋" substitui ou acompanha o título na home (`/app`) — nas demais páginas mantém só o título.
- Mobile (sidebar oculta): exibe saldo resumido (`R$ 12.480,32`, `.tnum`, `text-sm`) entre título e sino de notificações, já que o bloco de saldo da sidebar não existe no mobile.
- `NotificacoesBell` e `ThemeToggle` mobile mantidos como estão.

---

## 5. Dashboard Home (`app/app/page.tsx`) — Layout A (aprovado)

Grid full-width, `gap-4 lg:gap-6`, `p-4 lg:p-8`:

```
┌──────────────────────────────────────────────────────────────────────┐
│  [Saldo Disponível]  [Recebido Hoje]  [Enviado Hoje]  [Limite Diário]  │  ← 4 stat cards
├───────────────────────────────────────────┬────────────────────────────┤
│  Fluxo Financeiro (gráfico, 7/30/90d)      │  Ações Rápidas (2x2)        │
│                                             ├────────────────────────────┤
├─────────────────────────────────────────┤  Contatos Favoritos          │
│  Últimas Transações (tabela, 5 linhas)     ├────────────────────────────┤
│                                             │  Alertas / Notificações     │
└─────────────────────────────────────────┴────────────────────────────┘
```

Breakpoints:
- `< lg` (mobile/tablet): tudo em 1 coluna, ordem: stats (2x2) → saldo já incluso → ações rápidas → gráfico → transações → contatos → alertas
- `>= lg`: grid `grid-cols-1 lg:grid-cols-4` pros stats; corpo `grid-cols-1 lg:grid-cols-[2fr_1fr]`

### 5.1 Stat Cards (linha do topo)

Componente novo: `components/dashboard/stat-card.tsx`. Baseado no padrão validado via 21st.dev (`Card`/`CardHeader`/`CardTitle` + ícone + valor grande + indicador de variação).

**Card 1 — Saldo Disponível** (hero, ocupa visualmente mais peso: `bg-gradient-brand`, texto branco)
- Valor: `conta.saldoDisponivelCents` (`/api/conta`)
- Ícone: `Wallet` (lucide)
- Ação: botão "olho" pra ocultar/mostrar (privacidade em tela compartilhada)
- Sem indicador de variação (saldo não tem "delta" simples)

**Card 2 — Recebido Hoje**
- Soma de `transacoes` onde `direcao=cash_in`, `estado=completed`, `createdAt` = hoje (SP)
- Ícone: `ArrowDownLeft`, cor `text-success`
- Sub-texto: "X transações hoje"

**Card 3 — Enviado Hoje**
- Soma `direcao=cash_out`, `estado=completed`, hoje
- Ícone: `ArrowUpRight`, cor `text-destructive`
- Sub-texto: "X transações hoje"

**Card 4 — Limite Diário Restante**
- `dailyLimitCents - enviadoHojeCents` (de `/api/conta` + cálculo acima)
- `Progress` bar (shadcn) mostrando % usado do limite
- Sub-texto: "R$ X de R$ Y usados hoje"

**Endpoint novo necessário**: `/api/conta` hoje retorna só `saldoDisponivelCents`, `dailyLimitCents`, `aMaxCents`. Precisa adicionar `recebidoHojeCents`, `enviadoHojeCents`, `qtdRecebidoHoje`, `qtdEnviadoHoje` — extensão do `src/services` que já calcula isso pra relatórios (reaproveitar lógica de agregação por dia com `de=ate=hoje`).

```tsx
// components/dashboard/stat-card.tsx (estrutura ilustrativa)
<Card className="shadow-sm">
  <CardHeader className="flex flex-row items-center justify-between pb-2">
    <CardTitle className="text-sm font-medium text-fg-muted">Recebido hoje</CardTitle>
    <ArrowDownLeft className="size-4 text-success" />
  </CardHeader>
  <CardContent>
    <div className="text-2xl font-bold tnum">R$ 1.230,00</div>
    <p className="text-xs text-fg-muted mt-1">3 transações hoje</p>
  </CardContent>
</Card>
```

### 5.2 Gráfico de Fluxo Financeiro

Componente novo: `components/dashboard/fluxo-chart.tsx` — `recharts` `AreaChart`.

- Fonte: `GET /api/relatorios?agrupamento=dia&de=...&ate=...` (já existe, retorna `serie[]` com `entradasCents`/`saidasCents`/`saldoCents` por dia)
- Duas áreas sobrepostas: entradas (`--success-600`, fill 20%) e saídas (`--danger-600`, fill 20%)
- Tabs/toggle no `CardToolbar`: **7 dias / 30 dias / 90 dias** (recalcula `de`/`ate`, refaz fetch)
- Eixo X: data abreviada (`dd/MM`); eixo Y: valores em R$ (formatados compacto: "R$ 1k")
- Tooltip: data completa + entradas + saídas + saldo do dia, valores `.tnum`
- A11y: padrão ui-ux-pro-max p/ "Trend Over Time" — linhas com estilo distinto (não só cor), tabela de dados togglável (botão "ver como tabela" → reusa dados em `<table>` simples, sr-only por padrão)

### 5.3 Últimas Transações

Componente novo: `components/dashboard/ultimas-transacoes.tsx` — shadcn `Table`.

- Fonte: `GET /api/transacoes?limit=5` (verificar se endpoint existente suporta `limit`; se não, adicionar query param)
- Colunas: Data/hora (relativo: "há 2h"), Contraparte (nome ou chave PIX mascarada), Tipo (`Badge`: "Recebido"/"Enviado", cor success/destructive), Valor (`.tnum`, cor conforme direção, prefixo +/-)
- Estado vazio: ilustração simples + "Nenhuma transação ainda" + CTA "Receber via PIX"
- Footer do card: link "Ver extrato completo →" para `/app/extrato`

### 5.4 Ações Rápidas

Componente novo: `components/dashboard/acoes-rapidas.tsx` — grid 2x2 de botões grandes (reaproveita ícones/links do `page.tsx` atual: Receber, Enviar, Extrato, Relatórios).

```tsx
<Card>
  <CardHeader><CardTitle>Ações rápidas</CardTitle></CardHeader>
  <CardContent className="grid grid-cols-2 gap-3">
    <Link href="/app/receber" className="flex flex-col items-center gap-2 rounded-lg border border-border p-4 hover:bg-accent transition-colors">
      <ArrowDownLeft className="size-6 text-success" />
      <span className="text-sm font-medium">Receber</span>
    </Link>
    {/* Enviar, Extrato, Relatórios — mesmo padrão */}
  </CardContent>
</Card>
```

### 5.5 Contatos Favoritos

Componente novo: `components/dashboard/contatos-favoritos.tsx`.

- Fonte: `GET /api/contatos?favoritos=true&limit=4` (verificar suporte a filtro `favoritos`/`limit` no endpoint existente; se não existir, adicionar)
- Cada item: `Avatar` (iniciais), nome, chave PIX mascarada, botão "Enviar" (ícone) → leva pra `/app/enviar?contato=<id>` pré-preenchido
- Estado vazio: "Adicione contatos favoritos para enviar PIX mais rápido" + link pra `/app/contatos`

### 5.6 Alertas / Notificações

Componente novo: `components/dashboard/alertas-widget.tsx`.

- Fonte: mesma usada pelo `NotificacoesBell` (reaproveitar hook/fetch), `limit=3`
- Cada item: ícone por tipo (KYC, segurança, transação), texto truncado, tempo relativo
- Footer: "Ver todas →" abre o painel de notificações (mesmo do sino)

---

## 6. Mapa de arquivos (novos/alterados)

```
app/app/page.tsx                          (reescrito — grid do dashboard)
app/app/layout.tsx                        (ajuste leve — sem max-width central)
components/app-shell/sidebar.tsx          (+ bloco saldo, + bloco usuário)
components/app-shell/top-bar.tsx          (+ saudação, + saldo mobile)
components/dashboard/stat-card.tsx        (novo)
components/dashboard/fluxo-chart.tsx      (novo)
components/dashboard/ultimas-transacoes.tsx (novo)
components/dashboard/acoes-rapidas.tsx    (novo)
components/dashboard/contatos-favoritos.tsx (novo)
components/dashboard/alertas-widget.tsx   (novo)
components/ui/card.tsx                    (novo, via shadcn)
components/ui/table.tsx                   (novo, via shadcn)
components/ui/badge.tsx                   (novo, via shadcn)
components/ui/avatar.tsx                  (novo, via shadcn)
components/ui/progress.tsx                (novo, via shadcn)
src/services/conta.ts ou extensão         (recebido/enviado hoje)
app/api/conta/route.ts                    (+ campos novos na resposta)
app/api/contatos/route.ts                 (verificar/adicionar ?favoritos&limit)
app/api/transacoes/route.ts               (verificar/adicionar ?limit)
package.json                              (+ recharts)
```

---

## 7. Responsividade

- **Mobile (`< lg`)**: 1 coluna. Ordem: 4 stat cards em grid `grid-cols-2` (saldo ocupa as 2 colunas, full-width), ações rápidas, gráfico (altura reduzida, `h-48`), últimas transações (3 linhas em vez de 5), contatos favoritos (scroll horizontal), alertas.
- **Tablet (`md`)**: stat cards `grid-cols-2`, corpo ainda 1 coluna mas widgets ganham mais padding.
- **Desktop (`lg+`)**: layout completo conforme seção 5.

Bottom nav (mobile) e sidebar (desktop) inalterados estruturalmente — só sidebar ganha os 2 blocos novos (§4.2).

---

## 8. Acessibilidade

- Gráfico: alternativa em tabela (toggle), tooltip acessível, não depender só de cor (success/destructive já têm ícone de seta junto)
- Saldo: toggle de visibilidade com `aria-label="Mostrar/ocultar saldo"`, estado persistido em `localStorage`
- Stat cards: `aria-live="polite"` se valores atualizarem via polling/realtime (fora de escopo deste doc — hoje é fetch on load)
- Contraste: tudo usa tokens existentes (já AA). Gradiente do hero (`--gradient-brand`) só em texto branco sobre verde escuro — validar contraste do valor R$ (`#fff` sobre `#0c7a63`–`#11a585` → AA ok, ratio > 4.5)
- Touch targets: ações rápidas e itens de contato ≥ 44px de altura

---

## 9. Fora de escopo (não tratar agora)

- Itens da lista "falta" (cashout error mapping, saldo BSPay baixo, bug de login via ngrok, webhook secret) — continuam pendentes, não fazem parte desta spec.
- Redesign de páginas internas (extrato, enviar, receber, relatórios, etc.) — usar os mesmos componentes/cards (`Card`, `Badge`, `Table`) como base quando chegar a vez, mas não estão neste documento.
- Dark mode: tokens já existem e são pareados — widgets novos devem usar variáveis semânticas (`--card`, `--success`, etc.), nunca hex fixo, pra funcionar automaticamente. Sem trabalho extra de design aqui.

---

# PARTE B — LANDING PAGE (pública, rota `/`)

> Página de marketing/aquisição. Hoje a raiz provavelmente leva direto pro login. Objetivo: uma landing **chamativa, elegante, moderna** — nível BSPay/Stripe/Nubank — que converte visitante em cadastro. Tema claro, glow mint, mockups de device, micro-animações. **Diferente** da BSPay: BSPay é hub merchant (B2B, "30 mil empresas"); UltraPay é carteira PIX pessoal — copy mais próxima, humana, "seu dinheiro / seu PIX".

---

## 10. Conceito visual da landing

**Personalidade:** fintech confiável + leve. "Banco que não parece banco velho." Espaçoso, respira, com 1 cor de marca forte (mint) e muito branco/off-white.

**Paleta** (re-tonalizada na cor da logo — ver **§0**, sem cores fora da escala mint):
- Fundo base: `--bg` (#f4faf8), seções alternando branco puro (#fff) e off-white mint
- Marca/logo/glow/gradiente: **`#63D0A0`** (mint-400, cor da logo) — luz verde estilo "green lights" da BSPay, em tom claro
- CTA: mint-600 (`#1E9E73`) c/ texto branco, **ou** `#63D0A0` c/ texto `--mint-900` (recomendado no hero, casa com a logo)
- Glow/orbs: `mint-100 #D6F6EA` / `mint-200 #B0ECD6`
- Acento positivo: `--success` (#15803d) nos valores de "PIX recebido"
- Texto: `--fg` títulos, `--fg-muted` corpo; verde em texto = mint-700 (`#15795A`)
- Gradiente: `--gradient-brand` ajustado (§0.2), único permitido

**Atmosfera de fundo (camada decorativa, toda a página):**
- Hero: radial-gradient mint no canto superior direito (`120% 90% at 80% -10%`, mint-100 → bg) + 2–3 "orbs" de glow desfocados (`blur(80px)`, mint-200/30%) posicionados absolutamente, com leve parallax/drift
- Pattern opcional: grid de pontos sutil (`radial-gradient(#0b826812 1px, transparent 1px)` 24px) atrás do hero, máscara fade nas bordas
- Seções seguintes: faixas brancas com 1 orb de glow por seção pra continuidade

**Tipografia:** mesma do app (IBM Plex Sans / `--font-plex-sans`). Hero title `text-5xl/6xl font-extrabold tracking-tight` (desktop), `tracking-[-0.02em]`. Valores monetários sempre `.tnum`.

**Raio/sombra:** cards `--radius-lg`/`--radius-xl`, sombras `--shadow-lg`/`--shadow-brand` nos elementos flutuantes pra dar profundidade.

---

## 11. Libs novas (landing)

| Lib | Uso | Comando |
|---|---|---|
| `framer-motion` | Animações de entrada (fade/slide on-scroll), notificação PIX flutuante, hover dos cards, parallax dos orbs | `npm install framer-motion` |
| (`lucide-react`) | Já existe — ícones das features | — |

Respeitar `prefers-reduced-motion` (o `globals.css` já zera animações nesse caso — `framer-motion` deve usar `useReducedMotion()` pra desligar os loops).

---

## 12. Estrutura / ordem das seções

```
/  (landing)
├── 12.1  Navbar (sticky, transparente → sólida no scroll)
├── 12.2  Hero (headline + CTA + mockup de telefone com a dashboard)
├── 12.3  Barra de prova social (logos / números)
├── 12.4  Features — grid bento (6 cards)
├── 12.5  "Como funciona" — 3 passos
├── 12.6  Showcase de notificação PIX (animação ao vivo)
├── 12.7  Segurança & confiança
├── 12.8  Taxas transparentes (tabela/cards de preço)
├── 12.9  Depoimentos
├── 12.10 CTA final (faixa gradiente)
└── 12.11 Footer
```

Mapa de arquivos:
```
app/(marketing)/page.tsx                  (nova landing — route group, sem o shell do app)
app/(marketing)/layout.tsx                (layout limpo: sem sidebar/topbar)
components/landing/navbar.tsx
components/landing/hero.tsx
components/landing/phone-mockup.tsx        (frame do device + dashboard em miniatura + cards flutuantes)
components/landing/social-proof.tsx
components/landing/features-bento.tsx
components/landing/how-it-works.tsx
components/landing/pix-showcase.tsx
components/landing/security-section.tsx
components/landing/pricing.tsx
components/landing/testimonials.tsx
components/landing/cta-final.tsx
components/landing/footer.tsx
components/landing/glow-orbs.tsx           (camada decorativa reutilizável)
```

---

## 12.1 Navbar

- Sticky top. Estado inicial (topo): fundo transparente. Ao rolar > 40px: `bg-card/80 backdrop-blur-md border-b border-border shadow-sm` (transição 220ms).
- Esquerda: logo `[U] UltraPay` (mesmo do shell).
- Centro (desktop ≥ lg): links âncora — **Recursos · Taxas · Segurança · Ajuda**. Hover sublinha mint animado (underline cresce da esquerda).
- Direita: `Entrar` (ghost) + `Criar conta grátis` (botão primário mint, `shadow-brand` no hover).
- Mobile: hambúrguer → sheet lateral com os links + CTAs empilhados.

## 12.2 Hero

Layout 2 colunas desktop (`grid lg:grid-cols-[1.1fr_0.9fr]`), 1 coluna mobile (texto em cima, mockup embaixo).

**Coluna esquerda (copy):**
- Eyebrow pill: `PIX • Instantâneo • Sem complicação` (badge mint, `bg-accent text-accent-foreground rounded-full`)
- **H1:** "Seu PIX com a segurança de um banco, **a leveza de um app.**" — última linha em `--gradient-brand` (text-clip gradient).
- Subhead (`--fg-muted`, max-w-md): "Receba, envie e acompanhe tudo numa dashboard que parece banco. Conta grátis, taxa transparente e chave de segurança em cada envio."
- CTAs: `Criar conta grátis →` (primário, grande, `shadow-brand`) + `Ver como funciona` (ghost com borda). Tap target ≥ 48px.
- Trust line: `★★★★★ +30 mil contas ativas · KYC verificado · LGPD` (`text-fg-subtle text-xs`).
- Entrada: stagger framer-motion (eyebrow → h1 → sub → CTAs → trust), `y: 16→0`, `opacity 0→1`, delay 60ms entre itens.

**Coluna direita (mockup de telefone):** `components/landing/phone-mockup.tsx`
- Frame de iPhone CSS puro: retângulo `w-[280px] h-[560px] rounded-[44px] bg-mint-900 p-3 shadow-[0_40px_80px_rgba(10,63,54,.35)]`, notch/ilha no topo, tela interna `rounded-[34px]` com a **dashboard em miniatura** (versão reduzida e fiel da §5: header gradiente com saldo, 2 mini-stats, mini-gráfico de barras, lista de 2 transações).
- **Cards flutuantes** sobre o telefone (absolute), com `framer-motion`:
  - Top-esquerda: card "PIX recebido agora · **+ R$ 250,00**" (valor success) — entra deslizando + loop sutil de float (`y: [0,-6,0]`, 3s ease-in-out).
  - Baixo-direita: chip "QR gerado ✓" (mint).
  - Opcional: card de "Chave de segurança" com ícone de escudo.
- Glow atrás do telefone: orb mint-200 `blur-3xl` pulsando lento.
- Reduced-motion: cards aparecem estáticos, sem loop.

ASCII de referência (hero desktop):
```
┌───────────────────────────────────────────────────────────────┐
│ [U] UltraPay      Recursos Taxas Segurança    [Entrar][Criar▸] │
├───────────────────────────────────────────────────────────────┤
│  ▢ PIX • Instantâneo                            ╭──────────╮   │
│                                          +R$250 ┤ ▓▓saldo▓▓ │   │
│  Seu PIX com a segurança                        │ R$12.480 │   │
│  de um banco, a leveza de um app.               │ [▁▃▂▅▃]   │   │
│                                                 │ tx tx tx │   │
│  Receba, envie e acompanhe...                   │          │   │
│                                                 ╰──────────╯   │
│  [ Criar conta grátis ▸ ]  [ Ver como funciona ]   QR ✓       │
│  ★★★★★ +30 mil contas ativas · KYC · LGPD                     │
└───────────────────────────────────────────────────────────────┘
```

## 12.3 Barra de prova social

- Faixa fina logo abaixo do hero. Números grandes em `--primary`, label `--fg-muted`:
  - **+30 mil** contas ativas · **99,9%** uptime · **PIX em ~2s** · **R$ 0** mensalidade
- `.tnum` nos números. Contador anima de 0 → valor quando entra na viewport (framer-motion `useInView`).

## 12.4 Features — grid bento

Título de seção: "Tudo que você precisa pra movimentar dinheiro." + sub.

Grid assimétrico (bento) — `lg:grid-cols-3`, alguns cards ocupam 2 colunas/linhas:

| Card | Destaque | Ícone | Tamanho |
|---|---|---|---|
| **Receba via PIX** | QR code + copia-e-cola em segundos | `QrCode` | 2x1 (largo, com mini-mockup do QR) |
| **Envie com chave de segurança** | Cada envio protegido por chave | `ShieldCheck` | 1x1 |
| **Dashboard que parece banco** | Saldo, gráfico, extrato em tempo real | `LayoutDashboard` | 1x2 (alto, com print da dashboard) |
| **Taxa transparente** | Você sabe quanto paga, sempre | `Receipt` | 1x1 |
| **Extrato e relatórios** | Entradas, saídas, saldo no tempo | `BarChart3` | 1x1 |
| **Contatos favoritos** | PIX recorrente em 1 toque | `Users` | 1x1 |

- Cada card: `Card` com `--shadow-sm`, hover `-translate-y-1 + shadow-md` (220ms), ícone em chip `bg-accent`, título `font-semibold`, descrição `--fg-muted`.
- Cards "destaque" (2x) trazem mini-ilustração/mockup dentro (QR fake, recorte da dashboard).
- Entrada on-scroll: stagger por card.

## 12.5 "Como funciona" — 3 passos

Título: "Comece em 3 passos." Linha horizontal (desktop) conectando os passos com linha tracejada mint.

1. **Crie sua conta** — cadastro + verificação KYC (Didit). Ícone `UserPlus`.
2. **Receba ou envie PIX** — gere cobrança ou envie com chave de segurança. Ícone `ArrowLeftRight`.
3. **Acompanhe tudo** — dashboard, extrato e relatórios em tempo real. Ícone `LineChart`.

Cada passo: número grande em círculo gradiente, título, descrição curta. Mobile: vertical com a linha à esquerda.

## 12.6 Showcase de notificação PIX (seção animada)

Inspirada na "Real-time PIX payment notifications" da BSPay. Fundo escuro-mint suave (`--mint-900` claro? não — usar faixa `bg-gradient-brand-deep` sutil ou off-white com device).

- À esquerda: copy "Notificação na hora que o dinheiro cai." + bullets (som, push, saldo atualizado na hora).
- À direita: stack de **toasts de PIX recebido** que entram em loop, um após o outro (framer-motion `AnimatePresence`), cada um: avatar + "Fulano enviou" + `+ R$ X` (success, `.tnum`) + timestamp "agora". 3–4 valores diferentes ciclando.
- Reduced-motion: mostra 3 toasts estáticos empilhados.

## 12.7 Segurança & confiança

Título: "Seu dinheiro protegido em cada etapa."
- Grid de 4 selos/itens: **Chave de segurança** (PIN por envio), **KYC verificado** (Didit), **LGPD** (dados protegidos), **Criptografia** (HMAC/assinatura nas operações).
- Ícones `Lock`/`ShieldCheck`/`FileCheck`/`KeyRound` em chips mint.
- Visual: cartão grande com borda mint sutil, fundo `--surface-inset`.

## 12.8 Taxas transparentes

Título: "Sem letra miúda." Sub: "Conta grátis. Você só paga quando movimenta."
- 2–3 cards de preço (não planos caros — UltraPay é simples):
  - **Conta** — R$ 0/mês · sem mensalidade, sem anuidade
  - **Receber PIX** — taxa transparente por transação (ex.: "a partir de X%") — mostrar o cálculo (taxa 2% + R$0,50, `DEFAULT_FEE_CONFIG`)
  - **Enviar PIX** — idem, transparente
- Card do meio "destacado" com borda mint + badge "Mais popular" + leve scale.
- `.tnum` nos valores. Toggle opcional mensal/por-transação se fizer sentido.

## 12.9 Depoimentos

Título: "Quem usa, recomenda."
- 3 cards de depoimento: avatar (iniciais), nome, @handle, texto curto, ★★★★★.
- Carrossel sutil no mobile (scroll-snap horizontal); grid 3 col no desktop.
- Conteúdo placeholder realista (PT-BR), marcado como exemplo até ter depoimentos reais.

## 12.10 CTA final

- Faixa full-width com `--gradient-brand` (texto branco), cantos `--radius-xl`, dentro de container com padding generoso.
- H2: "Pronto pra movimentar seu PIX do jeito certo?" + sub.
- Botão branco `Criar conta grátis →` (alto contraste sobre o verde) + link ghost branco `Falar com suporte`.
- Glow/partículas sutis no fundo do gradiente.

## 12.11 Footer

- Fundo `--surface-2`. 4 colunas: **Produto** (Recursos, Taxas, Segurança), **Empresa** (Sobre, Blog, Contato), **Legal** (Termos, Privacidade/LGPD), **Conta** (Entrar, Criar conta).
- Linha de baixo: logo + "© 2026 UltraPay" + ícones sociais + seletor de tema (reusa `ThemeToggle`).
- Texto `--fg-muted`, hover `--primary`.

---

## 13. Responsividade (landing)

- **Mobile-first.** Hero: texto centralizado em cima, telefone embaixo (escala `scale-90`). CTAs full-width empilhados.
- Bento vira 1 coluna; cards "destaque" perdem a proporção especial e viram 1x1.
- "Como funciona" vira timeline vertical.
- Navbar → hambúrguer/sheet.
- Breakpoints do projeto: 375 / 768 / 1024 / 1440. Sem scroll horizontal. `min-h-dvh` no hero.

## 14. Motion (landing) — resumo

| Elemento | Animação | Specs |
|---|---|---|
| Entrada de seções | fade + slide-up on-scroll | `y:24→0`, opacity, `useInView` once, ease-out, 400ms |
| Hero copy | stagger | 60ms entre itens |
| Card flutuante PIX | entrada + float loop | loop `y:[0,-6,0]` 3s, só se motion ok |
| Números prova social | count-up | 1.2s ease-out ao entrar |
| Toasts PIX showcase | AnimatePresence cycle | troca a cada ~2.5s |
| Hover cards | lift | `-translate-y-1`, shadow-sm→md, 220ms |
| Orbs de glow | drift/parallax lento | transform translate, 8–12s loop |
| **Reduced-motion** | tudo estático | `useReducedMotion()` desliga loops; conteúdo aparece sem transição |

## 15. Acessibilidade (landing)

- Contraste AA garantido pelos tokens. Texto branco só sobre verde escuro do gradiente (validado).
- Todos os CTAs são `<a>`/`<button>` com foco visível (`--ring`), tap ≥ 48px.
- Imagens/mockups decorativos com `aria-hidden`; mockup do telefone tem `aria-label` descritivo.
- Headings hierárquicos h1→h2→h3 sequenciais (1 único h1 = headline do hero).
- Animações respeitam `prefers-reduced-motion`.
- Navbar âncoras com scroll suave + foco gerenciado.

## 16. SEO / meta (landing)

- `metadata` no `app/(marketing)/page.tsx`: title "UltraPay — PIX com segurança de banco, leveza de app", description, OpenGraph image (gerar OG com o hero/telefone), `lang="pt-BR"`.
- Headings semânticos, conteúdo real (não só imagem), `loading="lazy"` em mockups abaixo da dobra.

---

## 17. Fora de escopo (landing)

- Blog, página de Sobre, páginas legais (Termos/Privacidade) — só os links no footer; conteúdo é trabalho à parte.
- Internacionalização — PT-BR apenas.
- Depoimentos reais e logos de imprensa — placeholders marcados até existirem.

---

## 18. Resumo de dependências novas (todo o DESIGN v2)

```
npm install recharts framer-motion
npx shadcn@latest add card table badge avatar progress
```

## 19. Ordem sugerida de implementação (pro plano)

1. shadcn base (`card`/`table`/`badge`/`avatar`/`progress`) + `recharts` + `framer-motion`
2. PARTE A — shell (sidebar/topbar) → stat cards → gráfico → transações → ações/contatos/alertas → endpoints
3. PARTE B — landing: route group + navbar + hero + phone-mockup → demais seções → footer
4. Polish: motion, reduced-motion, responsivo, a11y, SEO/OG

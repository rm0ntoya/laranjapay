# LaranjaPay — Landing Page: Documento de Design Completo

> **Status:** Design aprovado em brainstorm (2026-07-07). Escopo: somente a landing page (`/`).
> **Abordagem:** reescrita do zero. Novos arquivos em `src/components/landing-v2/`, rota `index.tsx` passa a apontar para `LandingV2`.
> **Fonte de verdade visual:** Manual de Marca LaranjaPay (4 páginas) — paleta, glassmorphism, tipografia, composição.

---

## 1. Princípios (o que esta landing É e o que ela NÃO é)

### É
- **Dark-first, premium, contido.** O escuro é o palco; o laranja é o ator — nunca o cenário inteiro.
- **Direta.** Frases curtas, 1 palavra-chave destacada por headline, CTA de no máximo 3 palavras.
- **Híbrida no tom.** Hero e seções institucionais em tom fintech premium; seções de Telegram/escala com a copy direta do manual ("Escala no Telegram.", "Sem envio de documentos").
- **Construída, não montada.** Cada seção tem layout próprio pensado para seu conteúdo. Nada de repetir "título centralizado + grid de 3 cards" seis vezes.

### NÃO é
- **Glow exagerado.** Regra dura: nenhum glow acima de `opacity: 0.12` no dark e `0.07` no light. Glow é ambiente, não spotlight. Proibido `blur-3xl` com laranja saturado dominando viewport. O manual pede "glow sutil" — sutil significa que você percebe a temperatura, não a fonte de luz.
- **Genérica.** Lista de proibições explícitas na seção 12 (Anti-Genérico).
- **Um template escuro qualquer.** O tema claro é cidadão de primeira classe: composto com off-white, sombras suaves e muito respiro — não uma inversão automática de cores.

---

## 2. Design Tokens

### 2.1 Cores — Tema Escuro (default)

| Token | Valor | Uso |
|---|---|---|
| `--lp-bg` | `#050505` | Fundo base da página |
| `--lp-bg-elevated` | `#0A0A0C` | Seções alternadas (zebra sutil, quase imperceptível) |
| `--lp-bg-deep` | `#071014` | Azul-escuro do manual — usado APENAS em gradientes de fundo de seção (hero, segurança), nunca como cor chapada de card |
| `--lp-surface` | `rgba(255,255,255,0.03)` | Card glass base |
| `--lp-surface-hover` | `rgba(255,255,255,0.05)` | Card glass em hover |
| `--lp-border` | `rgba(255,255,255,0.08)` | Borda padrão de card |
| `--lp-border-accent` | `rgba(255,106,0,0.25)` | Borda laranja fina (só em card destacado/hover — nunca em todos ao mesmo tempo) |
| `--lp-orange` | `#FF6A00` | Laranja principal — CTAs, palavra-chave, ícones ativos |
| `--lp-orange-light` | `#FF8A1F` | Fim de gradiente, estados hover |
| `--lp-text` | `#F5F5F5` | Texto principal |
| `--lp-text-muted` | `#B8B6B8` | Texto de apoio (cinza do manual) |
| `--lp-text-faint` | `rgba(184,182,184,0.55)` | Legendas, labels, eyebrows |
| `--lp-glow` | `radial-gradient(ellipse at center, rgba(255,106,0,0.10), transparent 65%)` | Glow ambiente. Teto: 0.12 |
| `--lp-grid-line` | `rgba(255,255,255,0.025)` | Grid de fundo |

### 2.2 Cores — Tema Claro

| Token | Valor | Uso |
|---|---|---|
| `--lp-bg` | `#F7F6F4` | Off-white levemente quente (não `#FFF` puro — evita cara de wireframe) |
| `--lp-bg-elevated` | `#FFFFFF` | Cards e seções elevadas |
| `--lp-surface` | `rgba(255,255,255,0.72)` | Card glass claro (branco translúcido do manual) |
| `--lp-border` | `rgba(7,16,20,0.08)` | Borda cinza suave |
| `--lp-border-accent` | `rgba(255,106,0,0.30)` | Borda laranja (mesma disciplina do dark) |
| `--lp-orange` | `#F26200` | Laranja levemente escurecido p/ contraste AA sobre branco (o #FF6A00 puro falha em texto pequeno sobre #FFF) |
| `--lp-orange-light` | `#FF6A00` | Gradientes e superfícies grandes |
| `--lp-text` | `#0B0B0C` | Texto principal |
| `--lp-text-muted` | `#5A5A5E` | Texto de apoio |
| `--lp-glow` | `radial-gradient(ellipse, rgba(255,106,0,0.06), transparent 60%)` | Teto: 0.07 |
| `--lp-shadow-card` | `0 1px 2px rgba(7,16,20,0.04), 0 8px 24px rgba(7,16,20,0.06)` | Sombra dupla suave — light usa SOMBRA onde dark usa BORDA+GLOW |

**Regra de tradução dark→light:** profundidade no dark vem de borda + translucidez; no light vem de sombra em duas camadas + branco sobre off-white. Nunca portar `rgba(255,255,255,0.03)` para o claro — vira invisível.

### 2.3 Gradientes

| Nome | Valor | Uso |
|---|---|---|
| `gradient-brand` | `linear-gradient(135deg, #FF6A00 0%, #FF8A1F 100%)` | CTAs primários, palavra-chave em headline (via `background-clip: text`) |
| `gradient-hero-dark` | `radial-gradient(120% 90% at 75% 10%, #0A1218 0%, #050505 55%)` | Fundo do hero dark — o azul-escuro entra aqui, no canto do mockup |
| `gradient-hero-light` | `radial-gradient(120% 90% at 75% 10%, #FFF4EA 0%, #F7F6F4 55%)` | Equivalente claro — leve calor de pêssego no canto |
| `gradient-fade-orange` | `linear-gradient(180deg, rgba(255,106,0,0.06), transparent)` | Topo de seções destacadas |

### 2.4 Tipografia

**Fonte:** manter a fonte do projeto (verificar `__root.tsx`/tailwind config — hoje o app usa a stack existente). Se for genérica (Inter default), trocar por **`Sora`** para display + **`Inter`** para corpo:
- Sora: geométrica, cantos suaves — ecoa o círculo da laranja do logo. Usada SÓ em h1/h2/números grandes.
- Inter: corpo, UI, labels. `font-feature-settings: 'tnum'` em qualquer número (KPIs, simulador, preços).

| Papel | Tamanho (desktop → mobile) | Peso | Tracking | Notas |
|---|---|---|---|---|
| Display (h1 hero) | `clamp(2.75rem, 6vw, 4.5rem)` | 700 | `-0.03em` | `line-height: 1.02`. Máx 3 linhas |
| H2 seção | `clamp(2rem, 4vw, 3rem)` | 700 | `-0.02em` | Máx 2 linhas |
| H3 card | `1.125rem` | 600 | `-0.01em` | |
| Corpo | `1.0625rem` (17px) | 400 | 0 | `line-height: 1.6`, `max-width: 62ch` |
| Eyebrow/label | `0.75rem` | 500 | `+0.08em` | UPPERCASE, cor `--lp-text-faint`, com ponto laranja 6px à esquerda |
| Número KPI | `clamp(2rem, 3vw, 2.75rem)` | 700 | `-0.02em` | Sora, tabular |

**Regras do manual aplicadas:** máx 2 níveis de leitura por bloco; 1 palavra-chave laranja por headline (nunca duas); frases curtas; CTA curto e direto.

### 2.5 Espaçamento, raio, container

- Container: `max-w-6xl` (1152px), padding lateral `px-5` mobile / `px-8` desktop.
- Ritmo vertical de seção: `py-24 md:py-32`. Seções "respiram" — o manual pede muito espaço vazio.
- Raio: cards `rounded-2xl` (16px); CTAs pill `rounded-full`; mockups `rounded-3xl` (24px). Nunca misturar raio dentro do mesmo card.
- Borda: sempre `1px`. Nunca `2px` (cara de Bootstrap).

### 2.6 Glassmorphism (receita exata, por tema)

**Dark:**
```css
background: rgba(255,255,255,0.03);
border: 1px solid rgba(255,255,255,0.08);
backdrop-filter: blur(12px);
/* highlight interno no topo — o detalhe que separa glass bom de glass genérico: */
box-shadow: inset 0 1px 0 rgba(255,255,255,0.06);
```

**Light:**
```css
background: rgba(255,255,255,0.72);
border: 1px solid rgba(7,16,20,0.08);
backdrop-filter: blur(12px);
box-shadow: 0 1px 2px rgba(7,16,20,0.04), 0 8px 24px rgba(7,16,20,0.06);
```

- `backdrop-filter` só faz sentido sobre algo (glow, grid, imagem). Card glass sobre fundo chapado = desperdício; nesses casos usar `--lp-surface` sem blur.
- Borda laranja (`--lp-border-accent`): APENAS no card em hover ou no card "destaque" da seção (1 por seção, no máximo).

### 2.7 Fundo global (grid + noise)

- Grid sutil: linhas 1px `--lp-grid-line`, célula 72px, apenas em hero e CTA final, com `mask-image: radial-gradient(...)` para desvanecer nas bordas. Nunca grid na página inteira.
- Noise: SVG `feTurbulence` inline como data-URI, `opacity: 0.025` (dark) / `0.015` (light), `mix-blend-mode: overlay`. Mata o "flat de IA" sem pesar.

---

## 3. Sistema de Animação

**Stack:** framer-motion (já no projeto). Sem GSAP, sem scroll-hijack, sem seções pinadas.

### 3.1 Fundações

- Easing padrão: `[0.22, 1, 0.36, 1]` (easeOutQuint-like). Durações: micro 150–200ms, entrada de elemento 500–700ms, nunca >900ms.
- Componente `<Reveal>` v2: `opacity 0→1` + `y: 24→0` + `filter: blur(6px)→0`, `viewport={{ once: true, margin: "-80px" }}`. Stagger entre irmãos: 70ms.
- `prefers-reduced-motion`: hook global que zera transforms/parallax/marquee e mantém apenas fades de 200ms. Obrigatório, não opcional.
- Só animar `transform`, `opacity` e `filter`. Nunca `width/height/top/left`.

### 3.2 Catálogo por tipo de elemento

| Elemento | Animação | Detalhe |
|---|---|---|
| Headlines | Reveal por bloco (não por letra — letra a letra é genérico) | h1 hero: 2 spans com stagger 90ms |
| Cards em grid | Reveal com stagger 70ms | hover: `y: -3px` + borda→accent + `--lp-surface-hover`, 200ms |
| CTA primário | hover: `scale: 1.02` + brilho interno sutil (`::after` com gradiente branco 8% que desliza 1x, não em loop) | active: `scale: 0.98` |
| Números/KPIs | Count-up com `useMotionValue`+`animate`, 1.2s, dispara no viewport, roda 1x | tabular-nums evita jitter |
| Marquee | CSS `animation: scroll linear infinite`, 40s, `pause` em hover | duplicação de conteúdo p/ loop perfeito |
| Mockup hero | flutuação: `y: [0, -6, 0]`, 7s, easeInOut, loop | Sutil. 6px, não 20px |
| Cards KPI flutuantes | mesmo float com fases/durações diferentes (7s, 9s) — dessincronia dá vida | parallax leve no scroll: `useScroll`+`useTransform`, deslocamento máx 20px |
| Linha conectora (Como funciona) | `pathLength: 0→1` com `useScroll` scrub | SVG stroke laranja 1.5px |
| Accordion FAQ | `AnimatePresence` + `height: auto` via framer, 300ms | chevron rotate 180° |
| Tabs API | layoutId compartilhado no indicador ativo (transição magnética) | conteúdo: fade+y 8px |
| Glow pulsante | PROIBIDO pulsar. Glow é estático. Única exceção: dot verde "ao vivo" no mockup (scale 1→1.4→1, opacity, 2s) | |

### 3.3 Showcase do produto (scroll-linked, sem pin)

Padrão "sticky sidebar": coluna de texto rola normalmente; coluna do mockup é `position: sticky`. Ao entrar cada bloco de texto no viewport (IntersectionObserver), o mockup faz crossfade+scale (0.98→1) para a tela correspondente. Sem hijack — o usuário rola livre, a UI acompanha.

---

## 4. Especificação Seção por Seção

Ordem narrativa (AIDA): Atenção (hero) → Interesse (recursos, showcase) → Desejo (como funciona, Telegram, API, segurança, simulador) → Ação (FAQ tira objeções, CTA fecha).

---

### 4.1 Navbar

- **Estado inicial:** transparente, sem borda. Logo assinatura horizontal (`laranajapay-logo.png`, h-10).
- **Após 16px de scroll:** vira barra glass — `bg-background/70 backdrop-blur-xl`, borda inferior `--lp-border`, transição 300ms.
- **Desktop:** logo esquerda · links centro (Recursos, Produto, API, Segurança, FAQ) · direita: toggle tema + "Entrar" (ghost) + "Criar conta" (pill gradient-brand).
  - Links: underline animado (span `scaleX 0→1` origin-left, 200ms) — substituir o tubelight atual (efeito de biblioteca reconhecível = genérico).
- **Mobile:** logo ícone (só a laranja) + hambúrguer. Menu: painel full-width glass descendo com spring suave, links com stagger 40ms, CTA no rodapé do painel.
- **Toggle tema:** ícone sol/lua com rotate+fade na troca (200ms). Persistência já existe via `useTheme`.

### 4.2 Hero (split assimétrico)

**Layout:** grid `1.05fr / 0.95fr`, `items-center`, `pt-36 pb-24`. Fundo: `gradient-hero-*` + grid sutil mascarado + noise.

**Coluna esquerda:**
1. Eyebrow-badge: pill glass, dot laranja 6px, texto "Gateway de pagamentos PIX" — 12px, tracking largo.
2. H1 (máx 3 linhas): **"Receba e envie PIX com taxa única."** — "PIX" em `gradient-brand` text-clip. Alternativa a testar: "Pagamentos com estilo **premium**." (headline do manual).
3. Sub (máx 2 linhas, 62ch): "Liquidação instantânea, saques protegidos e API pronta para escalar. Sem burocracia para começar."
4. CTAs: "Criar conta grátis →" (pill gradient) + "Ver taxas" (ghost com borda, hover: fundo `--lp-surface-hover`). Gap 12px.
5. Linha de micro-prova (substitui social proof genérico): 3 itens inline com check laranja fino: `✓ Taxa única R$ 0,50 · ✓ PIX em segundos · ✓ Comece hoje`. 13px, `--lp-text-muted`.

**Coluna direita (composição glass):**
- Peça central: mockup do painel (card `rounded-3xl` glass, ~460px de largura) mostrando versão simplificada do dashboard real: saldo, gráfico de barras laranja (5–7 barras, alturas variadas), última transação. **Recriado em JSX/HTML puro** — não screenshot (screenshot pixela, envelhece e quebra no tema claro).
- 2 cards satélite flutuantes sobrepostos:
  - Superior-direito: "PIX recebido +R$ 249,90" com dot verde pulsante e ícone QrCode. ~200px.
  - Inferior-esquerdo: "Transações hoje · 1.284 · ↑12%" com micro-sparkline SVG laranja. ~220px.
- Atrás da composição: UM glow elíptico `--lp-glow` (teto 0.10) deslocado para cima-direita + silhueta da laranja (ícone do logo) em stroke `rgba(255,106,0,0.05)`, 380px, cortada pela borda direita do viewport — assinatura visual do manual ("marca em baixa opacidade").
- Animações: entrada em sequência (mockup 0ms, card sat. 1 aos 150ms, card 2 aos 300ms — fade+y+blur); float dessincronizado; parallax ≤20px.
- **Mobile:** composição vai para baixo do texto, satélites viram 1 só (o de PIX recebido), escala reduzida, sem parallax.

### 4.3 Barra de confiança (marquee)

- Altura ~64px, bordas top/bottom `--lp-border`, fundo `--lp-bg-elevated`.
- Conteúdo: capacidades, não logos falsos: `Telegram Bots · WhatsApp · API REST · Webhooks HMAC · PIX instantâneo · Links de pagamento · Saque automático` — cada item com ícone lucide 16px stroke laranja + texto 14px `--lp-text-muted`.
- Marquee 40s, fade-out nas laterais via `mask-image: linear-gradient(90deg, transparent, black 12%, black 88%, transparent)`. Pausa em hover.

### 4.4 Recursos (bento grid)

- Header da seção alinhado à ESQUERDA (não centralizado — variação deliberada): eyebrow "RECURSOS" + h2 "Tudo que sua operação precisa. **Nada** que atrapalha." + 1 linha de apoio.
- **Bento 12 colunas, 6 cards, alturas/larguras desiguais:**

| Card | Span | Conteúdo visual interno (obrigatório — card só com ícone+texto é proibido aqui) |
|---|---|---|
| Receber PIX | 7 col, alto | Mini QR code estilizado (SVG gerado, cantos arredondados, módulos laranja sobre glass) + valor + botão fake "Copiar código" |
| Enviar PIX | 5 col | Linha de transferência animada: avatar → linha tracejada que se preenche → check verde (anima 1x no viewport) |
| Links de pagamento | 4 col | Pill de URL `laranja.site/r/abc123` com botão copy + contador de cliques |
| Bots Telegram | 4 col | Mini bolha de chat com resposta do bot + teclado inline fake |
| Relatórios | 4 col | Sparkline de área laranja com gradiente para transparente + KPI count-up |
| Saque automático | 12 col, baixo (faixa) | Timeline horizontal: Venda → Compensação → Saque, com dots conectados e horário; texto à esquerda, timeline à direita |

- Cards: glass padrão; hover: lift 3px + borda accent. Ícones: lucide stroke 1.5px laranja, SEM caixinha quadrada arredondada atrás (proibido — assinatura de site genérico). Ícone solto, alinhado à esquerda, 22px.
- Mobile: tudo vira 1 coluna, ordem preservada, visuais internos mantidos (encolhem).

### 4.5 Showcase do produto (sticky tour)

- Grid `0.9fr / 1.1fr`: esquerda = 4 blocos de texto que rolam; direita = viewport sticky (`top: 96px`) com o mockup.
- 4 telas (recriadas em JSX, tema-aware): **Dashboard** (saldo, gráfico, top vendedores) → **Extrato** (lista de transações com status coloridos) → **Link de pagamento** (form + preview do checkout) → **Relatórios** (gráfico maior + filtros).
- Cada bloco de texto: eyebrow numerado (`01`–`04` em Sora, laranja, 13px) + h3 + parágrafo curto + link "Ver mais →" para /auth.
- Transição do mockup: crossfade 400ms + scale 0.98→1. Indicador vertical à esquerda do mockup: 4 traços, o ativo estica e fica laranja (layoutId).
- Moldura do mockup: janela de browser minimalista (3 dots + barra de URL `app.laranja.site`) — dá contexto sem chrome pesado.
- **Mobile:** vira carrossel horizontal com scroll-snap; blocos de texto viram legendas abaixo de cada slide.

### 4.6 Como funciona (3 passos)

- Header centralizado (aqui sim): eyebrow "COMO FUNCIONA" + h2 "Do cadastro ao primeiro PIX em **minutos**."
- 3 colunas conectadas por linha SVG horizontal (desktop) / vertical (mobile) que se desenha com o scroll (`pathLength` scrub). Dots nos passos acendem (fill laranja) quando a linha os alcança.
- Passos: **1. Crie sua conta** (e-mail e senha, sem papelada pra começar) → **2. Gere sua cobrança** (QR, link ou API) → **3. Receba na hora** (liquidação instantânea, saque protegido).
- Número do passo: Sora 64px, `color: transparent`, `-webkit-text-stroke: 1px rgba(255,106,0,0.35)` — número vazado, presença sem peso. Sem card em volta: texto direto no fundo, respiro máximo.

### 4.7 Escala no Telegram (tom direto do manual)

Seção-manifesto, a mais "quente" da página. Fundo: `--lp-bg-deep` em gradiente radial + glow contido no teto de opacidade.

- Grid `1fr / 1fr`. Esquerda: eyebrow "PARA QUEM OPERA DE VERDADE" + h2 estilo manual com chevron laranja: **"Escala no Telegram."** + bullets com check laranja:
  - Bots de venda com entrega automática
  - Fluxos e funis prontos no painel
  - Cobrança direto no chat, PIX na hora
  - Sem envio de documentos para começar
- CTA: "Quero começar" (pill gradient).
- Direita: mockup de telefone (reaproveitar/adaptar `PaymentPhoneMockup`) mostrando conversa de bot Telegram: mensagem do bot com botões inline "Pagar R$ 49,90", QR chegando, confirmação "✓ Pagamento aprovado". Mensagens entram com stagger no viewport (como chat de verdade).
- Tema claro: fundo vira `#FFF4EA→#F7F6F4` suave — mantém o "calor" da seção sem escuridão.

### 4.8 API para desenvolvedores

- Grid `0.85fr / 1.15fr`. Esquerda: eyebrow "API DE REVENDA" + h2 "Integre em **minutos**, não em semanas." + 3 bullets (REST + webhooks HMAC; sandbox; docs completas) + CTA ghost "Ler documentação →" (`/docs`).
- Direita: janela de terminal/editor glass: barra com 3 dots + tabs **Criar cobrança | Webhook | Consultar status**. Conteúdo: `curl`/JSON real da API (buscar payloads reais em `/docs` na implementação — código fake genérico é proibido).
- Syntax highlight mínimo manual (3 cores: strings em laranja claro, keys em `--lp-text`, resto `--lp-text-muted`) — sem lib de highlight, tema-aware.
- Botão copy no canto (ícone → check verde 1.5s). Tabs com indicador layoutId. Badge "200 OK" verde no rodapé da janela com a resposta.
- Tema claro: janela de código PERMANECE escura (`#0A0A0C`) — código sobre fundo claro perde identidade; janela escura vira ponto focal elegante no tema claro.

### 4.9 Segurança

- Header à esquerda + layout assimétrico: 1 card grande (7 col) + coluna com 3 cards menores (5 col).
- Card grande — **Chave de segurança de saques**: ilustração de fluxo: dinheiro → escudo com fingerprint → conta; linha do fluxo se desenha no viewport. Texto: só quem tem a chave move o dinheiro.
- Cards menores: **2FA** (ícone KeyRound) · **Webhooks assinados HMAC** (ícone Webhook, monospace `sha256=...` truncado como detalhe) · **Monitoramento antifraude** (ícone atividade).
- Estética: ícones stroke laranja 1.5px soltos; borda accent SÓ no card grande. Fundo da seção: `--lp-bg-deep` sutil no dark.
- Micro-copy de fecho, 13px, centralizada: "Infraestrutura monitorada 24/7. Seus fundos, suas regras."

### 4.10 Simulador de taxas (mantido, redesenhado)

- Manter a lógica atual (`calcularTaxaPublicaFn`) — só re-skin.
- Card glass único e largo (max-w-3xl centralizado), borda accent permanente (é O card-destaque da página, estilo "card de preço" do manual).
- Dentro: h3 "Simule sua taxa" + input de valor grande (Sora, 28px, prefixo R$, tabular) + resultado em 3 linhas: Você cobra / Taxa / **Você recebe** (destaque, laranja no valor, count-up animado a cada mudança com debounce 400ms).
- Abaixo do card: linha comparativa discreta: "Concorrentes cobram 4–8% por transação. Aqui é taxa única." — 14px, muted, sem tabela de comparação (agressividade na medida).
- Estados: skeleton shimmer durante fetch; erro → mensagem inline discreta, nunca toast.

### 4.11 FAQ + Integrações

**Integrações (topo da seção):**
- Faixa de cards pequenos horizontais (pill-cards glass, ícone + nome): Telegram, WhatsApp, API REST, Webhooks, Checkout, Links. 2 fileiras em desktop, scroll-snap horizontal no mobile.
- Hover: ícone ganha cor laranja + lift 2px.

**FAQ (accordion):**
- max-w-2xl centralizado, 8 perguntas. Sem cards: itens separados por borda inferior `--lp-border` (linhas, não caixas — mais editorial).
- Perguntas (respostas verificadas contra o produto real na implementação): Preciso enviar documentos? · Quanto custa? · Quando o dinheiro cai? · Como funciona o saque protegido? · Posso integrar com meu bot? · Tem API? · Funciona para nicho hot? · Como falo com o suporte?
- Interação: pergunta 16px/500; chevron rotate; resposta com AnimatePresence height. Apenas 1 aberto por vez.
- Schema.org `FAQPage` em JSON-LD para SEO.

### 4.12 CTA final + Footer

**CTA final:**
- Centralizado, `py-32`. Fundo: grid sutil mascarado + UM glow central no teto de opacidade + silhueta da laranja em stroke quase invisível atrás do texto.
- H2 display: "O futuro dos pagamentos é mais **laranja**." (frase-assinatura do manual).
- Sub 1 linha + CTA único grande: "Criar conta grátis →". SEM segundo CTA aqui — momento de decisão, uma escolha só.
- Micro-linha abaixo: "Leva menos de 2 minutos. Cancele quando quiser." 13px muted.

**Footer:**
- Borda superior `--lp-border`, fundo `--lp-bg`.
- 4 colunas desktop: **Marca** (logo + tagline 1 linha + toggle tema) · **Produto** (Recursos, API, Taxas, Segurança) · **Empresa** (Docs, Suporte/Ajuda) · **Legal** (Termos → `/termos`, Privacidade → `/privacidade`).
- Linha final: "© 2026 LaranjaPay. Todos os direitos reservados." + ícone da laranja 20px em `--lp-text-faint`.
- Mobile: 2 colunas, marca em cima full-width.

---

## 5. Responsividade

Breakpoints Tailwind padrão. Comportamentos-chave:

| Viewport | Ajustes |
|---|---|
| `<640px` | Hero empilha (texto → composição); bento 1 col; showcase vira carrossel snap; como-funciona linha vertical; Telegram empilha (phone abaixo); API janela de código com `overflow-x: auto`; footer 2 col |
| `640–1024px` | Bento 2 col (spans recalculados 6/6); showcase mantém sticky se altura ≥ 700px, senão carrossel; satélites do hero: só 1 |
| `>1024px` | Layout completo conforme specs |

- Touch: todas as áreas clicáveis ≥ 44×44px. Marquee e carrosséis com `touch-action: pan-x`.
- Nunca esconder conteúdo no mobile — reorganizar.

## 6. Acessibilidade

- Contraste AA mínimo em todo texto (por isso `#F26200` no light para texto laranja pequeno).
- `prefers-reduced-motion` global (seção 3.1).
- Foco visível: `outline: 2px solid var(--lp-orange); outline-offset: 2px` em todo interativo — nunca `outline: none` seco.
- Landmarks semânticos: `header/nav/main/section[aria-labelledby]/footer`. Headings em ordem (1 h1, h2 por seção).
- Accordion: `aria-expanded`, `aria-controls`; tabs da API: pattern `role=tablist` com setas.
- Marquee: `aria-hidden` na cópia duplicada.
- Imagens/mockups decorativos: `aria-hidden="true"`; logo com `alt="LaranjaPay"`.

## 7. Performance

- Zero libs novas de animação/UI (framer-motion + lucide já existem). Fontes: se adicionar Sora, `font-display: swap` + preload do woff2 + subset latin.
- Mockups em JSX/SVG (não imagens) → tema-aware e ~0 peso de rede.
- `content-visibility: auto` nas seções abaixo do fold.
- Animações só via transform/opacity/filter; `will-change` apenas nos floats do hero.
- LCP alvo: h1 do hero (texto) — sem imagem bloqueante acima do fold.
- Lighthouse alvo: Performance ≥ 90 mobile, ≥ 95 desktop; CLS < 0.05 (reservar espaço dos mockups com aspect-ratio).

## 8. SEO / Meta

- Manter meta atual de `index.tsx` (title/description/og) — revisar description para citar taxa única R$ 0,50.
- `og-image.png` já existe (1.2MB — comprimir para <300KB na implementação).
- JSON-LD: `Organization` + `FAQPage`.
- Âncoras das seções: `#recursos`, `#produto`, `#como-funciona`, `#telegram`, `#api`, `#seguranca`, `#taxas`, `#faq`, `#cta`.

## 9. Arquitetura de arquivos

```
src/components/landing-v2/
  LandingV2.tsx            — composição das seções (só orquestra, ~80 linhas)
  tokens.css               — CSS vars das duas paletas (importado no root ou via tailwind plugin)
  Navbar.tsx
  Hero.tsx
  HeroMockup.tsx           — dashboard fake + cards satélite
  TrustMarquee.tsx
  FeaturesBento.tsx
  ProductShowcase.tsx      — sticky tour + 4 telas fake (DashboardScreen, ExtratoScreen, LinkScreen, RelatoriosScreen)
  HowItWorks.tsx
  TelegramSection.tsx      — reaproveita/adapta PaymentPhoneMockup
  ApiSection.tsx
  SecuritySection.tsx
  FeeSimulator.tsx         — re-skin do simulador atual (mesma server fn)
  FaqIntegrations.tsx
  FinalCta.tsx
  Footer.tsx
  Reveal.tsx               — v2 com blur + stagger
  primitives.tsx           — GlassCard, Eyebrow, SectionHeader, GradientText, CtaButton
```
- Cada seção autocontida: recebe zero props (ou tema via CSS vars), pode ser testada isolada.
- `index.tsx` troca `<LandingPage/>` → `<LandingV2/>`. Landing antiga fica no repo até validação, depois é removida.

## 10. Conteúdo/Copy — inventário completo

Headlines finais por seção (obedecendo: curtas, 1 destaque, máx 2 níveis):

| Seção | Eyebrow | Headline (destaque em laranja) |
|---|---|---|
| Hero | GATEWAY DE PAGAMENTOS PIX | Receba e envie **PIX** com taxa única. |
| Recursos | RECURSOS | Tudo que sua operação precisa. **Nada** que atrapalha. |
| Showcase | O PAINEL | Um painel que trabalha **por você**. |
| Como funciona | COMO FUNCIONA | Do cadastro ao primeiro PIX em **minutos**. |
| Telegram | PARA QUEM OPERA DE VERDADE | Escala no **Telegram**. |
| API | API DE REVENDA | Integre em **minutos**, não em semanas. |
| Segurança | SEGURANÇA | Seu dinheiro sai **só** quando você manda. |
| Simulador | TAXAS | Taxa única de **R$ 0,50**. Simule. |
| FAQ | DÚVIDAS | Perguntas **frequentes**. |
| CTA | — | O futuro dos pagamentos é mais **laranja**. |

## 11. Tema claro — diretrizes específicas (não é inversão)

1. Fundo off-white quente `#F7F6F4`; seções alternam com branco puro em cards, nunca no fundo.
2. Profundidade = sombra dupla suave (nunca borda forte); glow teto 0.07 e sempre pêssego (`#FFF4EA`), nunca laranja saturado.
3. Código/API: janela permanece escura (ponto focal).
4. Texto laranja pequeno usa `#F26200` (contraste AA).
5. Grid de fundo: `rgba(7,16,20,0.03)`.
6. Mockups: telas fake têm variante clara própria (fundo branco, bordas cinza) — nunca dashboard escuro flutuando em página clara (exceto a janela de código, decisão deliberada).
7. Marca d'água da laranja: `rgba(255,106,0,0.05)` — mesma disciplina do dark.

## 12. Anti-Genérico — lista de proibições (checklist de review)

1. ❌ Glow acima dos tetos (0.12 dark / 0.07 light) ou mais de 1 glow por seção.
2. ❌ Glow/gradiente pulsando em loop.
3. ❌ Ícone dentro de quadradinho arredondado colorido (assinatura nº 1 de landing de IA).
4. ❌ Três cards idênticos centralizados repetidos em N seções.
5. ❌ Headline animada letra por letra.
6. ❌ Emoji em headline ou card.
7. ❌ Screenshot real do painel como imagem (mockups são JSX tema-aware).
8. ❌ Depoimentos/logos/números inventados. Toda prova é capacidade real do produto.
9. ❌ `hover:scale-105` em card (lift máximo 3px; scale só em CTA, 1.02).
10. ❌ Gradiente roxo/azul/rosa. Paleta é laranja + neutros + verde funcional (sucesso) apenas.
11. ❌ Seções com fundo chapado alternando cores berrantes. Zebra é `#050505` ↔ `#0A0A0C`.
12. ❌ Texto centralizado em TODAS as seções (só Como funciona, Simulador e CTA final centralizam).
13. ❌ Borda laranja em todos os cards ao mesmo tempo (1 destaque por seção).
14. ❌ Código fake `console.log("hello")` na seção de API — payloads reais da API.
15. ❌ `blur-3xl` laranja como "decoração" solta em cantos aleatórios.

---

## 13. Critérios de aceite

- [ ] 12 seções implementadas conforme specs, nas duas paletas.
- [ ] Troca de tema instantânea sem flash, persistida (useTheme atual).
- [ ] Checklist Anti-Genérico (seção 12) passa em review visual.
- [ ] `prefers-reduced-motion` respeitado em 100% das animações.
- [ ] Lighthouse mobile ≥ 90 perf, ≥ 95 a11y; CLS < 0.05.
- [ ] Simulador de taxas funcional (mesma server fn), com estados de loading/erro.
- [ ] Responsivo verificado em 375px, 768px, 1024px, 1440px.
- [ ] Nenhuma dependência nova além de (eventualmente) a fonte Sora.

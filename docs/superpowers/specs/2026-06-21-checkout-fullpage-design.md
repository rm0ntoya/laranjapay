# Checkout Full-Page (estilo Mercado Pago) — Design

> Evolui o checkout público `/pay/$slug` do card estreito `max-w-md` para um layout full-page de 2 colunas com painel "Detalhes do pagamento" persistente, no padrão de gateways sérios (Mercado Pago). Sucede o redesign anterior (5 zonas em card único) e consome os primitivos de UI já criados. Backend permanece PIX-only.

## Problema

O checkout atual (`src/routes/pay.$slug.tsx`) é um card único `max-w-md` centralizado — tudo (header, método, formulário, resumo, CTA) empilhado dentro de uma "caixinha" estreita no meio de uma tela vazia. Resultado: parece um formulário contido numa seleção, não a página de pagamento de um gateway profissional. Referência do que se quer (Mercado Pago): página inteira, 2 colunas — conteúdo de pagamento à esquerda, painel "Detalhes do pagamento" (vendedor, item, total) fixo à direita.

## Objetivo

Transformar `/pay/$slug` num layout full-page de 2 colunas que ocupa a tela, com um painel de resumo do pagamento persistente (sticky) à direita, dando aparência de gateway sério. Manter 100% da lógica atual (estado, mutation, polling, validação `canSubmit`, estados QR/pago/erro/indisponível) — só a composição visual/layout muda.

**Fora de escopo:** nenhum método de pagamento novo (cartão, boleto, conta) — PIX-only mantido; a aba de método "Pix" continua sozinha. Nenhuma mudança em schema/service/server-function/domínio. Nenhuma mudança na lógica de preço/cupom/validação. Telas de erro (`Centered`: não encontrado/pausado/expirado/esgotado) mantêm o formato centralizado atual (não são tela de conversão).

## Arquitetura

Mudança confinada a `src/routes/pay.$slug.tsx`. Toda a lógica de `CheckoutPage` (hooks, `criar` mutation, `pollStatus`, `canSubmit`/`nameOk`/`emailOk`/`cpfOk`/`amountOk`, `displayValue`, early returns de loading/erro) permanece **idêntica** — só a árvore JSX do `return` principal e os sub-componentes mudam. Consome os primitivos já criados (`Field`, `Input`, `Button`) onde couber, mantendo as cores dinâmicas do link (`view.primaryColor`/`accentColor`) via `style` inline (o CTA e a aba usam a cor do link, não o token de marca, pois cada link tem sua cor).

### Layout

```
┌─────────────────────────────────────────────────────────────┐
│  bg-muted/30, min-h-dvh, py-8                                │
│  ┌───────────────────────────────────────────────────────┐  │
│  │ max-w-5xl mx-auto, grid lg:grid-cols-[1fr_360px] gap-6│  │
│  │ ┌─────────────────────────┐  ┌──────────────────────┐ │  │
│  │ │ ESQUERDA (conteúdo)     │  │ DIREITA (sticky)     │ │  │
│  │ │ card rounded-3xl        │  │ "Detalhes do         │ │  │
│  │ │  - ProductHeader        │  │  pagamento"          │ │  │
│  │ │  - PaymentMethodTab Pix │  │  - selo vendedor     │ │  │
│  │ │  - formulário (Field)   │  │  - item + valor      │ │  │
│  │ │  - CTA Pagar com Pix    │  │  - divisor           │ │  │
│  │ │ (ou bloco QR/pago)      │  │  - Total (destaque)  │ │  │
│  │ └─────────────────────────┘  │  - selo segurança    │ │  │
│  │                              │ lg:sticky lg:top-8    │ │  │
│  │                              └──────────────────────┘ │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

- **Container:** `min-h-dvh bg-muted/30 py-8 px-4`, conteúdo em `mx-auto max-w-5xl`, grid `grid-cols-1 lg:grid-cols-[1fr_360px] gap-6`.
- **Coluna esquerda (conteúdo de pagamento):** card `rounded-3xl border border-border bg-card shadow-elevated overflow-hidden`. Contém `ProductHeader` (banner + título + descrição), `PaymentMethodTab` (aba "Pix"), e:
  - estado **formulário**: campos (nome/email/CPF/valor-aberto/cupom) com `Field` + `Input`, mensagem de erro, CTA "Pagar com Pix" (full-width, cor do link, `py-4 font-bold`).
  - estado **result** (QR): aba Pix + instrução + QR image + bloco copia-e-cola + botão "Copiar código PIX" + "Aguardando pagamento".
  - estado **paid**: ícone de sucesso + mensagem.
- **Coluna direita (`PaymentDetailsPanel`, novo):** `lg:sticky lg:top-8 h-fit`. Card `rounded-3xl border border-border bg-card p-6`:
  - **Selo do vendedor:** ícone cadeado/loja em pill + título do link (`view.title`) — linha de "quem está cobrando".
  - **Bloco "Detalhes do pagamento":** label da seção; linha "Link de pagamento" (ou `view.title`) à esquerda + `displayValue` à direita; se `view.feeMode === "pass"`, linha extra "Taxa de processamento — somada no Pix" em muted; divisor; linha **Total** em `text-lg font-bold` + `displayValue`.
  - **Selo de segurança:** `ShieldCheck` + "Pagamento 100% seguro e criptografado via LaranjaPay" no rodapé do painel.
- **Mobile (`< lg`):** colunas empilham; o `PaymentDetailsPanel` aparece **primeiro** (topo) via `order` (`order-first lg:order-none` no painel, ou grid com painel antes e reordenação em desktop) — usuário vê o valor/total antes de preencher; formulário abaixo.

### Sub-componentes (locais, em `pay.$slug.tsx`)

- `ProductHeader({ banner, title, description })` — mantido (já existe), pode ganhar leve ajuste de padding para o novo card.
- `PaymentMethodTab({ primary })` — mantido (já existe).
- `PaymentDetailsPanel({ title, displayValue, feeMode, primary })` — **novo**. Renderiza o painel direito (selo vendedor + detalhes + total + segurança). `SummaryBox` atual é absorvido por ele e removido.
- `Centered` — mantido sem mudança (telas de indisponibilidade).

### Estados (lógica idêntica)

- **Formulário / QR / pago / erro de submissão:** mesma lógica condicional (`paid ? ... : result ? ... : form`), só recomposta dentro da coluna esquerda. O `PaymentDetailsPanel` (direita) renderiza em todos os estados não-terminais (formulário e QR); no estado **paid**, o painel pode simplificar para só o total pago + selo (ou manter — decisão de implementação: manter o painel visível dá continuidade visual).
- **Loading / link inválido / pausado / expirado / esgotado:** inalterados (early returns com spinner / `Centered`).

## Cores

CTA, aba "Pix" e ícone de sucesso continuam usando a **cor do link** (`view.primaryColor`) via `style` inline — cada link tem sua identidade. Estrutura/cards/textos usam tokens (`border-border`, `bg-card`, `text-foreground`, `text-muted-foreground`, `bg-muted/30`). Nenhuma cor hardcoded nova.

## Testes

Rota sem suite automatizada (gap conhecido, consistente com redesigns anteriores). Verificação: `npx tsc --noEmit` limpo + Playwright manual cobrindo:
- Desktop: 2 colunas, painel "Detalhes do pagamento" sticky à direita, total correto por `priceMode` (fixed/open/product→offer).
- Mobile: colunas empilham, painel no topo.
- Estados: formulário → submit → QR (aba Pix + QR + copiar) → pago; erro de submissão exibido.
- `priceMode open`: painel mostra "Você escolhe" até digitar; `feeMode pass`: linha de taxa aparece.

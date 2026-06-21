# Redesign Visual do Checkout (PIX) — Design

> Spec independente da iniciativa "Checkout Completo" (não numerada na sequência das 4 specs originais — é melhoria visual pontual, não bloqueia nem depende delas). Sem relação com a futura spec de arquitetura Product/Offer (decisão separada, ainda não brainstormada).

## Objetivo

O checkout público (`/pay/$slug`) hoje funciona corretamente (PIX via BSPay, campos tri-state nome/email/CPF — ver spec "Campos Coletados no Checkout"), mas o visual é simples demais: inputs só com placeholder (sem label fixa), preço solto sem estrutura de resumo, sem sinalização visual de "método de pagamento" (mesmo só tendo PIX). Resultado: aparência de protótipo, não de checkout profissional (referência negativa: comparado a Kiwify/Hotmart, que têm labels fixas, aba de método, resumo de valores, selo de segurança mais robusto).

**Fora de escopo:** nenhum método de pagamento novo (cartão, boleto). Nenhuma mudança de schema, service, ou lógica de negócio. Nenhuma mudança na arquitetura Product/Offer (decisão de arquitetura separada, ainda não brainstormada — fica para spec própria). Nenhum teste automatizado novo para esta rota (gap conhecido, documentado anteriormente; segue sem cobertura automatizada, verificação manual via dev server/Playwright).

## Arquitetura

Mudança 100% confinada a `src/routes/pay.$slug.tsx`. Zero alteração em schema, services, server functions ou domínio. `CheckoutView` (já existente, retornado por `getCheckoutFn`) já contém todos os dados necessários: `title`, `description`, `bannerAssetId`, `primaryColor`, `accentColor`, `priceMode`, `amountCents`, `fields.{name,email,cpf}`, `feeMode`.

Extrai 3 sub-componentes locais (definidos no mesmo arquivo, não exportados, sem criar pasta de design system nova — escopo pequeno não justifica):
- `ProductHeader` — banner + título + descrição
- `PaymentMethodTab` — aba visual "Pix" (decorativa, sem estado — não há método pra trocar)
- `SummaryBox` — linha "Produto ... R$ X" + linha "Total ... R$ X"

Lógica de estado (`payerName`, `payerEmail`, `payerCpf`, `amount`, `coupon`, `result`, `paid`, `criar` mutation, `canSubmit`) permanece **idêntica** — é puramente uma re-composição visual em volta da mesma lógica.

## Estrutura visual (5 zonas, ordem de cima para baixo)

1. **`ProductHeader`** — banner (mantém `bannerAssetId` ou gradiente `primaryColor`→`accentColor` como hoje), título com mais peso tipográfico, descrição abaixo.
2. **`PaymentMethodTab`** — uma aba só, rotulada "Pix", estilo visual de aba ativa (borda/fundo destacado com `primaryColor`). Não funcional (não há outras abas) — existe só para parear com a expectativa visual de quem já viu Kiwify/Hotmart.
3. **Formulário** — cada input ganha **label fixa acima** (não desaparece ao digitar, ao contrário do placeholder-only atual). Mantém asterisco/sufixo "obrigatório"/"opcional" já implementado (Task 6 da spec de campos). Mesma renderização condicional por `view.fields.X !== "off"`.
4. **`SummaryBox`** — box com borda separando o formulário do CTA, mostrando:
   - Linha "Produto" + valor (título do link + preço formatado, ou "Você escolhe" se `priceMode === "open"` e campo vazio, ou o valor digitado já formatado)
   - Linha "Total" + mesmo valor (sem subtotal/desconto detalhado nesta spec — cupom já aplica no backend, mas a UI não recalcula/exibe o valor com desconto antes de submeter, pois isso exigiria uma chamada ao backend para pré-visualizar; **fora de escopo**, mantém comportamento atual onde o desconto só se reflete no valor final pós-submissão)
5. **CTA + selo de segurança** — botão mantém `primaryColor` como cor de fundo, mais robusto visualmente (padding/sombra). Footer de segurança com ícone + texto, mais destacado que a linha atual de 11px.

## Estados existentes (sem mudança de lógica, só de estilo)

- **Formulário** (estado padrão): as 5 zonas acima.
- **QR gerado** (`result` presente, `!paid`): mantém zonas 1-2 (header + aba), substitui zona 3-5 pelo bloco de QR/código PIX/botão copiar — re-estilizado para a mesma linguagem visual (bordas, espaçamento, tipografia consistentes com o formulário).
- **Pago** (`paid === true`): mantém zona 1, ícone de sucesso + mensagem — re-estilizado, sem mudança de conteúdo.
- **Erro de submissão** (`criar.isError`): mensagem de erro mantém posição atual (acima do botão), só ajusta estilo para combinar com a nova linguagem visual.
- **Link inválido/pausado/expirado/esgotado** (`Centered` component): mantém como está — fora do escopo desta spec (não é a tela principal de conversão).

## Responsividade

Mantém `max-w-md` como container principal (mobile-first, já é o padrão do checkout atual) — Kiwify/Hotmart também usam single-column estreito mesmo em desktop para checkout. Sem breakpoint novo.

## Testes

Sem suite automatizada nova (rota sem testes automatizados, gap conhecido e documentado em spec anterior). Verificação: `npm run dev` + Playwright manual, navegando para um link de teste com todos os 3 campos em modos variados (off/optional/required), confirmando:
- Labels fixas renderizam corretamente por modo
- `SummaryBox` mostra valor correto para `priceMode` fixed/open/product
- Fluxo de QR/pago/erro mantém funcionamento idêntico ao atual
- `npx tsc --noEmit` sem erros novos

# Kit de Primitivos de UI — Design

> Spec de fundação visual. Re-skina os primitivos shadcn existentes para a linguagem visual real do LaranjaPay, adiciona padrões compostos que faltam, e migra 3 telas-vitrine. Pré-requisito do plano Product/Offer (`2026-06-21-product-offer-architecture.md`), que será reescrito para consumir estes primitivos. Independente do redesign do checkout (já em produção).

## Problema

O projeto tem uma biblioteca shadcn/ui completa em `src/components/ui/` (~50 componentes), mas o app **quase não a usa**: só 9 arquivos importam de `@/components/ui/`, e majoritariamente loaders. As 3 telas-chave (`app.index.tsx`, `app.links.index.tsx`, `app.produtos.tsx`) têm **zero** imports de `ui/` — usam `<input>`/`<button>`/`<div>` cru com Tailwind inline, repetido e inconsistente entre telas.

A causa: os primitivos shadcn são **default sem marca** (`rounded-md`, `h-9`, `shadow` genérico, foco `ring-1` fino), enquanto as telas bem-feitas (ex. `pay.$slug.tsx` pós-redesign, `LinkEditor.tsx`) usam a linguagem real do produto — `rounded-xl`/`rounded-2xl`, `py-3`, `bg-gradient-brand`, `shadow-elevated`/`shadow-soft`, foco mais presente. Resultado: cada tela reinventa o mesmo botão/input com pequenas variações → aparência "genérica / feita por IA".

O design system de tokens **já é forte e não-genérico**: marca Laranja em oklch (`--lp-orange` etc.), fonte display Sora + corpo Inter, dark mode completo, utilitários `bg-gradient-brand`/`shadow-elevated`/`shadow-soft` (`src/styles.css`). O problema é exclusivamente a **camada de componentes**, não os tokens.

## Objetivo

Eliminar o `<input>`/`<button>`/`<div>` cru das telas-chave, estabelecendo uma camada de componentes que (a) encarna a linguagem visual do LaranjaPay por padrão, (b) é consistente entre telas, (c) atende acessibilidade (toque ≥44px, foco visível, label fixa + erro por campo). Provar o padrão em 3 telas-vitrine e deixar a base pronta para o Product/Offer e passes futuros.

**Fora de escopo:** as outras ~19 telas (`app.cripto.*`, `app.enviar`, `app.transferir`, `app.config.seguranca`, `app.relatorios`, `app.contatos`, `app.receber`, `app.api*`, KYC, docs, etc.) — passes futuros, uma leva por vez. Não criar libs novas (só tokens existentes + `lucide-react` + `class-variance-authority`, já presentes). Não tocar nos tokens oklch / `styles.css` (já corretos). Não redesenhar o checkout (`pay.$slug.tsx`) — já feito. Não migrar `TransferModals.tsx`/`app.transferir`/`app.enviar` (alto risco, volume grande — passe próprio).

## Arquitetura

Duas frentes, ambas em `src/components/ui/`:

1. **Re-skin in-place** de 6 primitivos existentes (`button.tsx`, `input.tsx`, `textarea.tsx`, `badge.tsx`, `label.tsx`, e o trigger de `select.tsx`). Mudança só de classes Tailwind dentro dos componentes — assinatura/exports inalterados. Afeta só ~9 consumidores atuais (baixo risco; nenhum deles é tela crítica de pagamento).
2. **4 componentes compostos novos** (`field.tsx`, `empty-state.tsx`, `page-header.tsx`, `stat-card.tsx`), exportados nomeados, construídos sobre os primitivos re-skinados e os tokens.

Depois, **migração** de 3 telas (`app.index.tsx`, `app.links.index.tsx`, `app.produtos.tsx`) para consumir os componentes — troca de elementos crus pelos componentes, comportamento idêntico.

### Linguagem visual (valores exatos, derivados das telas boas atuais)

| Aspecto | Valor | Origem |
|---|---|---|
| Raio input/button | `rounded-xl` | `pay.$slug.tsx`, `LinkEditor.tsx` |
| Raio card | `rounded-2xl` | idem |
| Altura input/button | `h-11` (`px-4 py-3 text-sm`) | toque ≥44px (a11y) + `py-3` das telas |
| Botão brand | `bg-gradient-brand text-primary-foreground shadow-soft hover:shadow-elevated active:scale-[0.98] transition` | utilitário `bg-gradient-brand` + `AppShell`/`app.produtos` |
| Foco | `focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background` | reforça o `ring-1` genérico atual |
| Borda input | `border border-border bg-background` | `pay.$slug.tsx` |
| Badge pill suave | `bg-{semantic}/12 text-{semantic} border-transparent rounded-full px-2.5 py-0.5 text-xs font-semibold` | padrão fintech (21st ref) |
| Valor numérico | `tabular-nums tracking-tight` | 21st ref + `number-tabular` (a11y) |

Todas as cores via tokens (`--primary`, `--success`, `--warning`, `--destructive`, `--muted-foreground`, `--border`) — nenhum hex/oklch novo hardcoded.

## Componentes

### Re-skin (assinatura inalterada)

- **`Button`** (`button.tsx`): `buttonVariants` base ganha `rounded-xl`, foco reforçado, `active:scale-[0.98]`. Variante nova **`brand`**: `bg-gradient-brand text-primary-foreground shadow-soft hover:shadow-elevated`. `default` continua `bg-primary` sólido. `size.default` vira `h-11 px-4 py-2.5`; `sm` continua `h-9`; `lg` vira `h-12 px-8`; `icon` vira `h-11 w-11`. Demais variantes (`outline`/`ghost`/`destructive`/`secondary`/`link`) mantidas, só herdam o raio/foco novos.
- **`Input`** (`input.tsx`): `h-9`→`h-11`, `rounded-md`→`rounded-xl`, `bg-transparent`→`bg-background`, foco `ring-1`→`ring-2 ring-ring/40 ring-offset-2`. Texto `text-sm`. Aceita `className` para `tabular-nums` quando necessário (preços/valores).
- **`Textarea`** (`textarea.tsx`): `rounded-md`→`rounded-xl`, `bg-transparent`→`bg-background`, `min-h-[60px]`→`min-h-20`, foco reforçado igual ao Input.
- **`Badge`** (`badge.tsx`): mantém `default`/`secondary`/`destructive`/`outline`; adiciona `success`/`warning`/`neutral` no estilo pill suave (`rounded-full`, `bg-{cor}/12 text-{cor}`). `success` usa `--success`, `warning` usa `--warning`, `neutral` usa `--muted`. `destructive` re-skin para o mesmo estilo suave (`bg-destructive/12 text-destructive`).
- **`Label`** (`label.tsx`): mantém Radix; classe base `text-sm font-medium leading-none text-foreground`.
- **`SelectTrigger`** (`select.tsx`): `h-9`→`h-11`, `rounded-md`→`rounded-xl`, `bg-transparent`→`bg-background`, foco reforçado. Demais subcomponentes do Select (`SelectContent`/`SelectItem` etc.) mantidos — só o trigger muda para casar com Input/Button. (Telas-chave usam `<select>` nativo, não o Radix Select; este re-skin alinha o Radix para quando for usado.)

### Compostos novos

- **`Field`** (`field.tsx`) — wrapper de campo de formulário.
  - Props: `{ label: string; htmlFor?: string; optional?: boolean; error?: string; hint?: string; children: React.ReactNode; className?: string }`.
  - Render: `<div className="space-y-1.5">` contendo `<Label htmlFor={htmlFor}>{label}{optional && <span className="ml-1 font-normal text-muted-foreground">(opcional)</span>}</Label>`, depois `children` (o controle), depois `error` em `text-xs text-destructive` (se presente) OU `hint` em `text-xs text-muted-foreground` (se presente e sem erro). Resolve `input-labels` + `error-placement` (anti-padrões #8) de uma vez.
- **`EmptyState`** (`empty-state.tsx`) — estado vazio.
  - Props: `{ icon: LucideIcon; title: string; description?: string; action?: React.ReactNode; className?: string }`.
  - Render: `<div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">` com ícone em `grid h-12 w-12 place-items-center rounded-2xl bg-muted text-muted-foreground` (ícone `h-6 w-6`), `title` em `text-sm font-semibold text-foreground`, `description` em `text-sm text-muted-foreground` (max-w-sm), e `action` (slot CTA) abaixo se presente.
- **`PageHeader`** (`page-header.tsx`) — cabeçalho de tela.
  - Props: `{ title: string; subtitle?: string; actions?: React.ReactNode; className?: string }`.
  - Render: `<div className="flex items-start justify-between gap-4">` com bloco esquerdo (`title` em `font-display text-2xl font-bold tracking-tight text-foreground`, `subtitle` em `mt-1 text-sm text-muted-foreground`) e `actions` à direita (slot, ex. `<Button variant="brand">`).
- **`StatCard`** (`stat-card.tsx`) — card de métrica.
  - Props: `{ label: string; value: string; delta?: { value: string; direction: 'up' | 'down' }; icon?: LucideIcon; className?: string }`.
  - Render: `<div className="rounded-2xl border border-border bg-card p-5">` com linha topo (`label` em `text-sm text-muted-foreground` + `icon` opcional em `h-5 w-5 text-muted-foreground`), `value` em `mt-2 text-3xl font-bold tabular-nums tracking-tight text-foreground`, e `delta` opcional em `mt-1 inline-flex items-center gap-1 text-xs font-medium` com cor `text-success` (up) ou `text-destructive` (down) e ícone `ArrowUpRight`/`ArrowDownRight` (lucide).

Todos exportados nomeados, em `src/components/ui/<nome>.tsx`. `LucideIcon` importado de `lucide-react` como tipo.

## Migração das 3 telas-vitrine

- **`app.index.tsx`** (dashboard): substitui os blocos de métrica cru por `StatCard`; cabeçalho da página por `PageHeader`. Botões de ação → `Button variant="brand"`. Lógica de dados (queries) intocada.
- **`app.links.index.tsx`**: estado vazio cru → `EmptyState`; botão "Novo link" → `Button variant="brand"`; badge de status do link (ativo/pausado) → `Badge variant="success"`/`"neutral"`. Lista e navegação intocadas.
- **`app.produtos.tsx`**: form de criação → `Field` (label fixa) + `Input`/`Textarea`/`Button brand`; estado vazio → `EmptyState`; topo → `PageHeader`. (Esta tela será novamente tocada pelo plano Product/Offer — a migração aqui usa a versão atual do arquivo; o plano Product/Offer, reescrito, parte da versão migrada.)

Migração = troca visual; nenhuma mudança de query, mutation, estado ou rota.

## Integração com o plano Product/Offer

O plano `docs/superpowers/plans/2026-06-21-product-offer-architecture.md` (pendente, ainda não executado) tem suas tasks de UI (4 e 5) escritas com Tailwind cru. Após esta spec, **as tasks 4 e 5 daquele plano serão reescritas** para consumir `Field`/`EmptyState`/`PageHeader`/`Button brand`/`Select` re-skinado. Ordem de execução: **primeiro** o plano desta spec (primitivos + 3 telas), **depois** o Product/Offer sobre a base nova. Evita construir telas cruas e refazer.

## Testes

- **Re-skin (6 primitivos):** sem teste novo — mudança puramente visual, e shadcn não tem teste hoje no projeto. Verificação por `npx tsc --noEmit` (assinaturas inalteradas) + Playwright manual nas telas migradas.
- **Compostos novos (4):** teste leve com `@testing-library/react` + `jsdom` (já instalados, ver `LinkEditor.test.tsx`), 1 arquivo por composto:
  - `field.test.tsx`: renderiza label; mostra `(opcional)` quando `optional`; renderiza `error` quando presente; renderiza `hint` quando presente e sem erro; `error` tem precedência sobre `hint`.
  - `empty-state.test.tsx`: renderiza title/description; renderiza `action` quando presente; não renderiza bloco de action quando ausente.
  - `page-header.test.tsx`: renderiza title/subtitle; renderiza `actions` quando presente.
  - `stat-card.test.tsx`: renderiza label/value; renderiza delta up com cor de sucesso; renderiza delta down com cor destrutiva; omite delta quando ausente.
- **Telas migradas (3):** suite completa (`npm test`) continua passando (sem regressão de lógica) + Playwright manual confirmando paridade visual/comportamental.

## Verificação visual

Após a migração, comparar via Playwright (dev server) as 3 telas:
- Dashboard: `StatCard`s alinhados em grid, valores `tabular-nums`, `PageHeader` com Sora.
- Links: `EmptyState` quando sem links; `Badge` de status; `Button brand` com gradiente + sombra elevada no hover.
- Produtos: `Field` com label fixa acima do input (não placeholder-only); `EmptyState` quando vazio.
- `npx tsc --noEmit` sem erros novos; `npm test` verde.

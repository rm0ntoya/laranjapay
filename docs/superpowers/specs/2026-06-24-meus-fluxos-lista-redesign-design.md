# Redesign visual da lista "Meus Fluxos" — design

Data: 2026-06-24

## Contexto

`/app/meus-fluxos` (lista) hoje é um `PageHeader` simples + form de criar em card cru + lista de `<Link>` com ícone fixo e texto de status crú (`f.status as string`, sem cor/badge). Sem banner, sem resumo, sem diferenciação visual por status. Segue o mesmo padrão genérico que o editor tinha antes do redesign (`05db5d6`) — agora aplicado à lista, reusando a mesma linguagem visual já estabelecida (`saque-automatico.tsx`, e o editor já redesenhado).

## Mudanças

### 1. Banner hero

Substitui `PageHeader` cru por banner com `rounded-2xl border border-border bg-card p-6`, círculo decorativo `bg-gradient-brand` em blur (`opacity-[0.12]`), ícone `Workflow` em `bg-lp-orange/15 text-lp-orange-light`, título "Meus Fluxos" + subtítulo explicativo — igual ao banner de saque-automático.

### 2. Tira de stats

3 mini-cards lado a lado (`grid grid-cols-3 gap-3`) abaixo do banner: Total de funis, Ativos (`text-success`), Rascunhos (`text-muted-foreground`). Calculados client-side a partir de `funnels` (sem chamada nova de backend). Cada mini-card: `rounded-xl border border-border bg-card p-4`, número grande (`text-2xl font-bold`) + label pequeno.

### 3. Form de criar funil

Mesmo card, mas com header com ícone (`PlusCircle` + "Novo funil") em vez de só o input solto.

### 4. Cards da lista

Cada funil ganha um card mais rico: ícone do funil em círculo colorido (cor por status — verde p/ active, cinza p/ draft/paused/archived), nome em destaque, **badge de status colorido** (reaproveita o mesmo componente de badge usado no editor, se foi extraído; senão replica o mesmo span estilizado), contagem de planos configurados (`config.plans.length` já vem no objeto, sem novo fetch) como texto auxiliar pequeno. Hover com leve elevação (`hover:border-lp-orange-light/40 hover:shadow-soft transition`), mantém o `ChevronRight`.

### 5. Empty state

Mantém `EmptyState` existente, sem mudança (já está ok visualmente).

## Identidade visual (reaproveitada)

Mesmos tokens do redesign do editor: `bg-gradient-brand`, `bg-lp-orange/15`, `text-lp-orange-light`, `bg-success/15`, `text-success`, `shadow-soft`, `rounded-2xl`/`rounded-xl`.

## Escopo

Zero mudança de dados/backend — `listFunnelsFn`/`createFunnelFn` já retornam tudo necessário (`name`, `status`, `configJson.plans`). Puramente visual/markup na rota `app.meus-fluxos.index.tsx`. Se precisar de um componente de badge de status reutilizável entre lista e editor, extrair `FunnelStatusBadge.tsx` em `@/components/funnels/shared/`.

## Testes

Visual, sem mudança de comportamento — verificação via `tsc --noEmit` + build.

# Redesign visual do editor de funil — design

Data: 2026-06-24

## Contexto

O editor de funil (`/app/meus-fluxos/$funnelId`) foi construído via SDD focado em fechar a lógica (12 abas, runtime, PIX, jobs) — o resultado funciona mas visualmente é genérico: `<select>` nativo pro status, pílulas de aba sem ícone, `ToggleCard` com `<Switch>` cru, listas de planos/sequências em divs soltas sem hierarquia. O resto do app já passou por um redesign "dark navy/slate profissional" (commit `01102c7`, página de referência `src/routes/app.saque-automatico.tsx`): banner com círculo decorativo em blur, headers de seção com ícone + label, switch animado customizado, chips de aviso coloridos, footer de ação fixo com gradiente. O editor de funil nunca recebeu esse tratamento.

Objetivo: aplicar a mesma linguagem visual já estabelecida e aprovada no resto do produto — não inventar uma nova, para manter consistência — elevando o editor de funil ao mesmo padrão "dashboard profissional".

## Escopo

Foco no que tem maior alcance visual por menor esforço: o **shell do editor** (header, navegação de abas, barra de salvar) e os **componentes compartilhados** (`ToggleCard`, `MoneyInput`, `DeliverySelector`) usados por todas as 12 abas — redesenhar esses eleva a aparência de todo o editor sem precisar tocar individualmente em cada aba. Em seguida, um polimento leve nos contêineres de seção dentro de cada aba (trocar `div.rounded-2xl border bg-card p-5` cru por um padrão de "seção com ícone" consistente).

**Fora de escopo:** mudar comportamento/lógica de qualquer aba, adicionar campos novos, mudar o `FunnelConfig`/backend. Isso é puramente visual (CSS/markup), zero mudança de contrato de dados.

## Mudanças

### 1. `FunnelHeader.tsx` — banner com identidade visual

Troca o `<select>` nativo cru por um banner estilo saque-automático: ícone do funil em destaque (`Workflow` do lucide, em `bg-lp-orange/15 text-lp-orange-light`), nome do funil como título, status como **badge colorido** (não select) ao lado — verde para `active`, cinza para `draft`/`paused`/`archived` — com um botão "Alterar status" que abre um pequeno menu/dropdown estilizado (reaproveitando `DropdownMenu` de `@/components/ui/dropdown-menu` se existir, senão um popover simples) em vez do `<select>` nativo. Círculo decorativo em blur no canto, igual ao banner de saque-automático.

### 2. `FunnelTabs.tsx` — navegação com ícones

Cada uma das 12 abas ganha um ícone do lucide-react coerente com seu conteúdo (Bots→`Bot`, Boas-vindas→`MessageCircle`, Planos→`Package`, Upsell→`TrendingUp`, Downsell→`TrendingDown`, Order Bump→`PlusCircle`, Packs→`Box`, Pagamentos→`QrCode`, Assinatura→`Repeat`, Top Assinantes→`Trophy`, Conversões→`BarChart3`, Botões→`MousePointerClick`). Pílula ativa usa `bg-gradient-brand` (não `bg-primary` plano) com texto branco; inativa usa `text-muted-foreground hover:bg-muted` como hoje. Mantém scroll horizontal em mobile.

### 3. `FunnelSaveBar.tsx` — footer de ação fixo

Reformula para bater com o footer de saque-automático: barra com fundo `bg-card`/borda, texto de status à esquerda ("Alterações não salvas" em âmbar quando `dirty`, ou "Tudo salvo" em verde quando não), botão "Salvar Configuração" à direita com `bg-gradient-brand`, `hover:scale-[1.01]`, ícone `Save`. Mantém `sticky` no topo como hoje (já funciona bem para um editor longo).

### 4. `ToggleCard.tsx` — switch animado customizado

Troca o `<Switch>` de `@/components/ui/switch` (atualmente um componente radix genérico) pelo padrão de switch animado customizado usado em saque-automático (`role="switch"`, `bg-gradient-brand` quando ligado, bolinha branca com `translate-x`, `shadow-soft`). Mantém a mesma prop API (`enabled`, `onToggle`) — zero mudança de uso nos 12 arquivos de aba que já consomem `ToggleCard`.

### 5. `MoneyInput.tsx` — visual de input grande

Eleva o input de valor pro mesmo tratamento do campo "Valor gatilho" de saque-automático: `h-14`, `text-2xl font-bold tabular-nums`, prefixo "R$" grande à esquerda, foco com anel laranja (`focus:ring-lp-orange-light/30`). Mantém a mesma prop API (`valueCents`, `onChange`, `hint`).

### 6. Seções dentro das abas — header com ícone (polimento leve)

Os blocos `<div className="rounded-2xl border border-border bg-card p-5">` que aparecem repetidos em cada aba (ex.: "Bots vinculados", "Mídias", "Planos") ganham um header padrão: ícone pequeno (`text-lp-orange-light`) + label em `text-sm font-semibold`, igual ao padrão `<Zap className="h-4 w-4 text-lp-orange-light" /><h3>` de saque-automático. Isso é uma extração de um pequeno componente `FunnelSectionCard.tsx` (`{icon, title, children}`) em `@/components/funnels/shared/`, usado para envolver as seções já existentes — sem mudar a lógica interna de cada aba, só o wrapper visual.

## Identidade visual (reaproveitada, não nova)

```
Laranja: var(--lp-orange) / var(--lp-orange-light)
Gradiente: var(--gradient-brand)
Verde sucesso: var(--success)
Âmbar aviso: var(--warning)
Cards: bg-card, border-border, rounded-2xl
Sombra: shadow-soft
```

Nenhuma cor nova — tudo já existe como CSS var no tema atual.

## Testes

Componentes puramente visuais (sem mudança de prop API ou lógica) — não exigem teste novo. Verificação: `npx tsc --noEmit` limpo + smoke visual (`npm run dev`, abrir `/app/meus-fluxos/$funnelId`, conferir as 12 abas renderizam e os toggles/inputs continuam funcionais).

## Fora de escopo

- Mudar qualquer aba estrutural ou de conteúdo (campos, validação, lógica).
- Adicionar gráficos/animações novas além do que já existe no resto do app.
- Mini App preview, upload real de mídia — já são gaps conhecidos do plano funcional, não deste redesign.

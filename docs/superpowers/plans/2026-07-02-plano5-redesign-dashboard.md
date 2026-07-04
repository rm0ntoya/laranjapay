# Plano 5 — Redesign Profissional da Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Elevar as páginas mais amadoras/simples do painel `/app/*` a nível profissional de fintech (referências: Nubank, InfinitePay, Stripe Dashboard), sem cara de template genérico de IA.

**Architecture:** Redesign incremental página a página (nunca big-bang), reutilizando o design system Tailwind existente (tokens `lp-orange`, `bg-gradient-brand`, cards `rounded-3xl border-border bg-card` — já usados nas páginas novas de cobrança). Cada task = 1 página redesenhada + screenshot antes/depois + deploy. A Fase 0 cria os componentes compartilhados que eliminam a "cara de simples": densidade de informação, hierarquia tipográfica, microinterações e estados vazios ilustrados.

**Tech Stack:** Os já existentes: Tailwind, lucide-react, sonner (toasts), TanStack Query. Adicionar APENAS: `recharts` (gráficos — verificar se já não existe em `app.relatorios.tsx` antes; se já houver lib de gráfico, usar a mesma) e `framer-motion` SOMENTE se já estiver no package.json (senão, animações via CSS transitions — não inchar bundle).

## Global Constraints

- Zero mudança de comportamento/funcionalidade nas tasks de redesign — só apresentação. Qualquer bug funcional achado vira issue separada, não entra no diff.
- Mobile-first: todas as páginas do app são usadas majoritariamente em celular — validar cada redesign em viewport 390px ANTES de desktop.
- Tema: respeitar dark mode existente (o AppShell alterna logo dark/light — há tema dark; todo componente novo usa tokens semânticos `bg-card`/`text-foreground`/`border-border`, nunca cor fixa).
- Screenshots antes/depois (Playwright, viewport mobile + desktop) anexados em cada PR — critério de aceite visual.
- Deploy por página concluída.

## Fase 0 — Auditoria + Design System

### Task 1: Auditoria visual completa (produz o backlog priorizado real)

- [x] **Step 1:** Com Playwright, navegar LOGADO em todas as rotas `/app/*` (lista real: index, receber, enviar, transferir, saque-automatico, links + links.novo + links.$id, produtos, meus-fluxos, extrato + extrato.$id, relatorios, inscritos, contatos, conquistas, afiliados, api + api.$appId, cobrar-email, cobrar-whatsapp, config/seguranca, config/lembretes, config/whatsapp [se Plano 1 já entregue], ajuda, bots) e capturar screenshot mobile+desktop de cada. (commit `9eb3565`, 24/24 páginas alcançáveis auditadas; `links.$id`/`api.$appId` pulados por falta de registro real)
- [x] **Step 2:** Avaliar cada uma em 5 eixos (0-2): hierarquia visual, densidade de informação útil, estados (loading/vazio/erro), consistência com o design system, microinterações. Gerar `docs/superpowers/design-audit-2026-07.md` com tabela de notas + o problema nº1 de cada página.
- [x] **Step 3:** Lista priorizada VALIDADA (difere da hipótese original): `app.extrato`(+`.$id`), `app.index`, `app.transferir`, `app.enviar`, `app.receber`, `app.relatorios`, `app.config/seguranca`, `app.contatos`. Removidos `app.ajuda` (7/10) e `app.conquistas` (8/10) da hipótese original — já bem executadas. Adicionados `app.transferir` (3/10, página mais vazia encontrada) e `app.config/seguranca` (4/10, dois formulários de trocar senha duplicados/conflitantes na mesma página). Decisão tomada autonomamente (diretiva do dono: não parar pra perguntar) — gate de aprovação do usuário pulado, lista segue os dados reais da auditoria.

**Bug crítico achado e corrigido nesta auditoria (fora do escopo de redesign, tratado como P0 à parte):** `app.extrato.$id` não renderizava (2 causas: hydration mismatch de timezone + `<Outlet/>` faltando em `app.extrato.tsx`) — ver seção "Achado crítico" em `design-audit-2026-07.md`. Corrigido e confirmado ao vivo em prod (commits `7874edc`, `f6d2932`, `45db80f`).

### Task 2: Kit de componentes profissionais

**Files:** Create `src/components/ui-pro/` — `StatCard.tsx`, `PageHeader.tsx`, `DataTable.tsx`, `EmptyState.tsx`, `TrendChart.tsx`, `SegmentedControl.tsx`, `SkeletonBlock.tsx`.

Especificações:
- `StatCard`: valor grande (tabular-nums), label, delta % com seta colorida, sparkline opcional, ícone em container `bg-lp-orange/10`.
- `PageHeader`: título + subtítulo + ações à direita + breadcrumb opcional — padroniza o topo de TODAS as páginas (hoje cada uma faz um h1 diferente).
- `DataTable`: header sticky, linhas com hover, célula de valor monetário alinhada à direita tabular, paginação, ordenação por coluna, densidade compacta, versão mobile = cards empilhados (breakpoint sm).
- `EmptyState`: ilustração SVG própria (desenhar 3 variações com a laranja da marca — não usar undraw genérico), título, texto, CTA.
- `TrendChart`: área com gradiente laranja, tooltip customizado pt-BR, eixos limpos.
- `SkeletonBlock`: shimmer consistente pra todos os loadings.

- [x] Testes visuais manuais no dev + typecheck + commit (sem deploy — ainda sem consumidor). (commit `6a7daab`, review clean — Approved)

**Débito técnico registrado — CORRIGIDO após a Fase 2 completa:** `src/components/ui/` já tinha versões mais simples de 3 componentes — `page-header.tsx`, `empty-state.tsx`, `stat-card.tsx`. A nota original assumia que "quando toda página tiver migrado" seria o fim da Fase 2 — errado: o Plano 5 sempre foi escopado só às 8-9 piores páginas da auditoria (Task 1), não um app-wide migration. Checado ao final da Fase 2 (`grep` por import): `page-header.tsx` ainda usado em `app.fluxos.index/$flowId`, `app.bots.index/$botId.dashboard`, `app.produtos.index`; `empty-state.tsx` em `app.afiliados`, `app.fluxos.index`, `app.produtos.index`, `app.links.index`, `app.bots.index`, `app.meus-fluxos.index`; `stat-card.tsx` em `app.links.index`, `app.afiliados`. **NÃO deletar** — são infraestrutura ativa de páginas fora do escopo deste plano. Migrar essas páginas pro `ui-pro/` seria um plano à parte, não um item de limpeza da Task 11.

## Fase 2 — Páginas (1 task = 1 página; repetir o mesmo protocolo)

**Protocolo padrão de cada task de página:**
1. Screenshot ANTES (mobile+desktop).
2. Redesign usando o kit da Task 2 (sem mudar dados/fluxos).
3. Estados: skeleton no loading, EmptyState no vazio, erro com retry.
4. Screenshot DEPOIS. Typecheck + suite. Commit + deploy.

### Task 3: Home (`app.index.tsx`) — a mais importante
- [x] Hero de saldo: valor total grande com toggle olho, chips das duas carteiras (PIX Principal/Plus com saldos individuais — dados de `getSaldoPorCarteira` via server fn existente do dashboard), variação do dia.
- [x] Linha de `StatCard`s: recebido hoje, enviado hoje, cobranças pendentes, taxa média — dados do serviço de dashboard existente (`src/services/dashboard.ts`; se faltar agregado, criar server fn agregando de `transacoes`).
- [x] `TrendChart` de recebimentos 7/30 dias (SegmentedControl).
- [x] Ações rápidas em grid com ícones (Receber, Enviar, Cobrar, Link) e últimas 5 transações com `TransactionRow` denso. (commit `457111a`, review clean — Approved, deploy Ready, confirmado ao vivo)

### Task 4: Extrato (`app.extrato.tsx` + `$id`)
- [x] `DataTable` com agrupamento por dia, filtros persistentes na URL (search params TanStack Router), chips de filtro ativo, busca com debounce, export CSV client-side. Detalhe: layout de comprovante (hierarquia clara, ID copiável, botão compartilhar). (commits `9acbca2`+`d8328fe`+`92eb8b6`, review clean — Approved, deploy Ready, checagem crítica do Outlet confirmada intacta)

### Task 5: Enviar (`app.enviar.tsx`)
- [x] Fluxo em steps visuais (chave → valor → revisão) com stepper, autodetect do tipo de chave com chip, saldo da carteira selecionada visível o tempo todo, resumo de taxa antes do PIN. (UI apenas — lógica de envio intocada.) (commits `3029aae`+`a387dde`, review clean — Approved, diff byte-a-byte confirmou lógica de envio/PIN 100% preservada)

### Task 6: Transferir (`app.transferir.tsx`)
- [x] Mesmo tratamento do Enviar (é P2P interno): busca de @username com avatar/iniciais, recentes, revisão clara. (UI apenas — lógica de busca/validação/PIN/2FA intocada.) (commit `2126530`, typecheck limpo, suite 1142/1144 — as 2 falhas são os flakes pré-existentes já conhecidos — deploy Ready, smoke test ao vivo confirmou saldo real, busca por @username, recentes vazio corretamente exibido e revisão sem taxa inventada)

### Task 7: Relatórios (`app.relatorios.tsx`)
- [x] Substituir listas/números crus por dashboard analítico: período selecionável, `TrendChart` receita, breakdown por carteira (donut), por origem (link/cobrança/API), tabela top contrapartes. Dados: agregações já existentes; faltantes → server fn nova agregando `transacoes` (permitido: é leitura). (commits `283c370`+`d19dfbf`+`f51aeec`, review clean — Approved, user-scoping e classificação de origem confirmados corretos linha a linha)

**Tasks 8 (Ajuda) e 9 (Conquistas) puladas de propósito** — a auditoria da Task 1 validou que já estão bem executadas (7/10 e 8/10), fora do top-8 real priorizado. Não desperdiçar esforço redesenhando o que já está bom.

### Task 8: Ajuda (`app.ajuda.tsx`)
- [ ] FAQ em acordeões organizados por tema, busca, cards de contato (email/WhatsApp do suporte), visual acolhedor com as ilustrações próprias.

### Task 9: Conquistas (`app.conquistas.tsx`)
- [ ] Cards de badge com estados travado/destravado (grayscale → colorido), barra de progresso por conquista, animação de shine no hover — gamificação com identidade própria.

### Task 10: Contatos + Inscritos (`app.contatos.tsx`, `app.inscritos.tsx`)
- [x] `DataTable` padronizada, avatares com iniciais coloridas determinísticas (hash do nome → hue), ações por linha em menu kebab. (commits `6fccc20`+`8f6b37b`, deploy Ready, smoke test ao vivo confirmado — kebab consolida Enviar PIX/Editar/Remover em contatos e adiciona Copiar/Enviar e-mail em inscritos, avatarTint/initials reaproveitados de mock-data.ts (mesmo padrão já usado em enviar.tsx), lógica de criarContatoFn/removerContatoFn/queries de inscritos intocada byte-a-byte. Bug de sidebar (barra laranja vazando no rodapé, achado na auditoria original) confirmado ainda presente ao vivo — fora de escopo desta task, é do AppShell compartilhado.)

### Task 10b: Receber (`app.receber.tsx`) — adicionada pela lista priorizada validada (Task 1)

**Files:** `src/routes/app.receber.tsx` (página "Receber" de geração rápida de PIX, já ajustada nesta sessão pra tornar nome/CPF do pagador opcionais na carteira onlyup).

- [x] Redesign visual usando o kit `ui-pro` (`PageHeader`, `StatCard`/preview de taxa, `SkeletonBlock`, `EmptyState`) mantendo 100% da lógica de geração de cobrança intocada (é página de dinheiro real — mesmo cuidado das Tasks 5/6: zero mudança em `criarCobrancaFn`, validação de valor/wallet, ou no fluxo de exibição do QR gerado). Corrigir os problemas específicos anotados em `design-audit-2026-07.md` pra esta página. (commits `63c0369`+`1d4d410`, review clean — Approved, `requerPagador`/payload/QR-flow confirmados byte-a-byte intocados. Escopo aceito: agent adicionou tratamento de erro/retry no fee-preview, aditivo e de baixo risco, nunca toca o path real de criar cobrança.)

### Task 10c: Config/Segurança (`app.config.seguranca.tsx` ou caminho equivalente) — adicionada pela lista priorizada validada (Task 1)

**Files:** localizar a rota exata (buscar por `config/seguranca` ou `app.config.seguranca`).

- [x] Achado da auditoria (4/10): **dois formulários de trocar senha duplicados/conflitantes na mesma página** — investigar a origem (provável remanescente de refactor incompleto) e consolidar em um único formulário antes de redesenhar visualmente. Isso é uma correção funcional real, não só cosmética — tratar como achado de bug (reportar claramente antes de decidir qual dos dois formulários é o "certo" a manter, se não for óbvio pelo código). Depois de consolidado: redesign com o kit `ui-pro`. (commits `5c8b3d5`+`9dccc43`+`601f557`, review clean — Approved. Confirmado: formulário fake removido não chamava API nenhuma, real (`AlterarSenhaCard` → `changePasswordFn`) mantido, testado ao vivo trocando senha real e revertendo.)

**Achado de segurança novo, escalado, fora do escopo deste plano:** "Sair de todos os dispositivos" nesta mesma página é igualmente fake — mas pior, porque não existe NENHUMA infraestrutura de sessão web revogável (cookie `iron-session` stateless, sem tabela de sessões). Precisa virar seu próprio backlog item de segurança (criar rastreamento de sessão do zero), não é redesign.

## Fase 3 — Consistência final

### Task 11: Varredura de consistência
- [x] Re-screenshot de TODAS as 8 páginas do escopo (desktop+mobile, dark mode nas 4 centrais); conferido ao vivo logado: todo topo usa `PageHeader`, toda tabela usa `DataTable`, todo vazio usa `EmptyState`, tipografia de valores monetários sempre tabular-nums, dark mode íntegro. Subagent dispatchado bateu limite de sessão sem reportar (mesmo padrão recorrente da sessão) — assumido diretamente pelo controller: screenshots que ele já tinha tirado foram reaproveitados, verificação ao vivo feita no navegador.
- [x] `docs/superpowers/design-audit-2026-07.md` atualizado com notas DEPOIS — meta batida: todas as 8 páginas 9-10/10 (nenhuma abaixo de 8). 4 pontos perdidos são bugs de shell pré-existentes (header genérico em rota dinâmica, sidebar vazando no rodapé, bottom-tab mobile sempre destacando "Enviar"), não regressões do redesign — documentados como backlog fora do Plano 5.
- [x] Lighthouse autenticado não foi viável (CLI não consegue passar pelo cookie httpOnly de sessão sem expor a sessão real) — em vez de pular ou inventar número, medidos Web Vitals reais via Performance API na sessão ao vivo: TTFB ótimo nas 3 páginas (16-35ms); `app.index` com DOMContentLoaded mais alto (4.1s) por ser a página com mais dado agregado, sem baseline "antes" pra comparar regressão (auditoria original não tinha capturado Lighthouse). Reportado honestamente em vez de fabricar um "antes".

**Task 11 concluída — Plano 5 (Redesign Profissional da Dashboard) está COMPLETO.**

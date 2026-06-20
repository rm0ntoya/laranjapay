# Metas & Conquistas (Gamificação) — Design

**Data:** 2026-06-20
**Status:** Aprovado (aguardando plano)
**Inspiração:** BSPay "Premiações" (placas de marco de volume) + Duolingo (badges/progresso).

## Decisões fechadas

1. **Métrica:** `totalRecebidoCents` = soma de `transacoes` `direcao='cash_in'` em estado concluído (vida toda, BRL). Só cresce.
2. **Marcos:** `0 → 10k → 100k → 500k → 1M → 5M → 10M` (R$).
3. **Conquistas:** marcos de volume (6 placas) + conquistas de ação.
4. **Header:** widget de meta (ao lado do toggle de tema) + novo **ícone de perfil** (avatar com dropdown).
5. **Aba "Conquistas":** rota `/app/conquistas` + item no menu lateral, estilo Duolingo.
6. **Sem migration** — tudo derivado das transações/flags existentes.

## 1. Métrica, marcos e registry

### Estado (derivado, sem nova tabela)
Server fn agrega de `transacoes` (e flags de verificação):
- `totalRecebidoCents`: `SUM(valor_base_cents)` onde `direcao='cash_in'` e `estado` concluído.
- `numRecebimentos`: `COUNT` dos mesmos.
- `temPrimeiraCobranca`, `temVendaLink`, `temPrimeiroSaque`: existência de transações relevantes.
- `contaVerificada`: `emailVerified && kycStatus==='approved'`.

### Marcos (`src/lib/achievements/tiers.ts`)
```
TIERS_CENTS = [0, 1_000_000, 10_000_000, 50_000_000, 100_000_000, 500_000_000, 1_000_000_000]
// 0, 10k, 100k, 500k, 1M, 5M, 10M (em centavos)
```
Helpers: `tierAtual(total)`, `proximoTier(total)`, `progressoPct(total)` (0–100 dentro da faixa atual).

### Registry de conquistas (`src/lib/achievements/registry.ts`)
Config-driven. Cada item: `{ id, titulo, descricao, icone, tipo: 'volume'|'acao', check(stats): { desbloqueada, progresso? } }`.
- **Volume (6):** placas 10k, 100k, 500k, 1M, 5M, 10M → desbloqueada quando `totalRecebidoCents >= marco`; `progresso` = pct até o marco.
- **Ação:** `conta_verificada`, `primeira_cobranca`, `venda_link`, `primeiro_saque`, `10_transacoes`, `100_transacoes`, `1000_transacoes` (estas com `progresso` = count/meta).

### Tipos do stats (`AchievementStats`)
```ts
interface AchievementStats {
  totalRecebidoCents: number;
  numRecebimentos: number;
  temPrimeiraCobranca: boolean;
  temVendaLink: boolean;
  temPrimeiroSaque: boolean;
  contaVerificada: boolean;
}
```

## 2. Server function

`getAchievementsFn` (GET) → resolve `userId`, monta `AchievementStats`, avalia tiers + registry, retorna:
```ts
{
  totalRecebidoCents: number;
  tierAtualCents: number;
  proximoTierCents: number | null;   // null se no topo
  progressoPct: number;              // 0-100 até o próximo
  conquistas: Array<{ id; titulo; descricao; icone; tipo; desbloqueada: boolean; progressoPct?: number; progressoLabel?: string }>;
  totalDesbloqueadas: number;
  totalConquistas: number;
}
```

## 3. Header (AppShell)

- **Widget de meta** (à esquerda do toggle de tema): pílula com ícone troféu + label do nível + mini barra + `%`. Colapsa para anel circular de progresso no mobile. Clique → `/app/conquistas`. Preenchimento animado (framer-motion).
- **Ícone de perfil** (novo, à direita): avatar circular com iniciais (cor de marca). Clique abre dropdown: nome + email no topo, itens **Conquistas**, **Segurança** (`/app/config/seguranca`), **Sair** (logout).
- Dados via `useQuery(['achievements'], getAchievementsFn)`.

## 4. Página `/app/conquistas`

Nova rota file-based + item no menu lateral (`Conquistas`, ícone `Trophy`).
- **Hero:** nível atual grande + total recebido + barra rumo ao próximo marco (banner escuro com glow laranja).
- **Marcos de volume:** grade de 6 placas. Desbloqueada = colorida/dourada com brilho; bloqueada = cinza + cadeado + "faltam R$X"; placa atual com barra.
- **Conquistas de ação:** grade de badges. Desbloqueada colorida; bloqueada cinza com dica; badges com progresso (ex. "47/100") mostram mini barra.
- **Contador:** "X de Y conquistas desbloqueadas".
- Animação de entrada com stagger; placas desbloqueadas com leve shine/pulse.
- Tokens do design system (`bg-card`, `bg-gradient-brand`, `text-foreground`...).

## Componentes

- `src/lib/achievements/tiers.ts` — marcos + helpers (testável puro).
- `src/lib/achievements/registry.ts` — registry + `check` (testável puro).
- `src/lib/api/achievements.functions.ts` — `getAchievementsFn`.
- `src/services/achievements.ts` — monta `AchievementStats` do DB (queries agregadas).
- `src/components/app/MetaWidget.tsx` — pílula/anel de progresso do header.
- `src/components/app/ProfileMenu.tsx` — avatar + dropdown.
- `src/components/app/AchievementCard.tsx` — placa/badge reutilizável.
- `src/routes/app.conquistas.tsx` — página.
- `AppShell.tsx` — monta MetaWidget + ProfileMenu no header; item de nav.

## Testes

- `tiers.test.ts`: `tierAtual`/`proximoTier`/`progressoPct` em faixas (0, 9999, 10k, 1M, 10M+).
- `registry.test.ts`: cada conquista desbloqueia na condição certa; progresso de count correto.
- `achievements.service.test.ts` (DB): agrega `totalRecebidoCents`/counts corretos a partir de transações; ignora estados não-concluídos.

## Não-objetivos (YAGNI)

- Sem streak diário.
- Sem volume cripto nos marcos (só BRL recebido).
- Sem nova tabela — estado derivado.
- Sem notificações push de conquista (pode vir depois; por ora só a UI).

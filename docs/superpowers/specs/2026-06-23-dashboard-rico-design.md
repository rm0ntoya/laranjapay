# Dashboard mais rica — design

Data: 2026-06-23

## Contexto

Home (`src/routes/app.index.tsx`) hoje tem: card de saldo, 4 quick actions (Receber/Enviar/Criar link/Extrato), 4 stat cards, mini gráfico de barras (7 dias, divs manuais), bloco "Saldos por moeda" desativado (`EmBreveOverlay`, resquício da era multi-moeda já removida), e atividade recente.

Objetivo: enriquecer com mais métricas reais, gráfico de verdade (recharts, já é dependência do bundle) e um atalho de saque rápido.

## Mudanças

### 1. Gráfico de fluxo diário → recharts

`DailyFlow` em `app.index.tsx` troca a renderização manual (divs com `style={{height}}`) por `<BarChart>` do recharts. Mesmo `reportData` (7 dias, `{ dia, entradas, saidas }`) já retornado por `getDashboardFn` — nenhuma mudança de backend aqui. Cores via tokens do tema (`var(--success)` / `var(--lp-orange)`), tooltip customizado usando `var(--card)`/`var(--border)`/`var(--foreground)` pra funcionar em claro e escuro sem hardcode.

### 2. Widget de Saque Automático (substitui bloco morto)

`getDashboardFn` (`src/lib/api/dashboard.functions.ts`) ganha um campo novo no retorno:

```ts
autoWithdraw: {
  enabled: boolean;
  thresholdCents: number;
  pixKey: string;
  pixKeyType: string;
  recipientName: string;
  recipientDocument: string | null;
  lastRunAt: Date | null;
} | null
```

Preenchido chamando `getAutoWithdrawal(db, userId)` (já existe em `src/services/auto-withdrawal.ts`), sem query nova de schema.

Novo componente `AutoWithdrawWidget` (`src/components/app/AutoWithdrawWidget.tsx`) substitui o bloco `EmBreveOverlay` de "Saldos por moeda" em `app.index.tsx`. Três estados visuais:

- **Sem config** (`autoWithdraw === null`): CTA "Configure seu saque automático" com link para `/app/saque-automatico`.
- **Ativo**: badge verde "Ativo", mostra gatilho (`formatBRL(thresholdCents/100)`), chave PIX mascarada, "última execução: há Xh" (ou "nunca executado" se `lastRunAt` null) e botão "Configurar".
- **Inativo** (config existe, `enabled: false`): badge cinza "Inativo", mesmo CTA de configurar/ativar.

### 3. Botão "Sacar agora"

Quinto quick action na home, ao lado dos 4 existentes. Estado:

- **Disabled** (cinza, `title="Configure sua chave PIX primeiro"`) se `autoWithdraw === null` — sem config salva não há pra onde sacar.
- **Habilitado** se existe config (independente de `enabled`, pois a chave PIX já está cadastrada) — abre `SacarAgoraModal`.

`SacarAgoraModal` (novo, em `src/components/app/TransferModals.tsx` junto dos outros modais de transferência, reaproveitando `SecurityKeypad` e padrão visual do modal de Enviar):

- Campo único: valor em BRL.
- `SecurityKeypad` (PIN de 6 dígitos), igual ao fluxo de Enviar.
- Campo TOTP se 2FA do usuário estiver ativo (mesmo padrão condicional já usado em Enviar).
- Sem campos de chave PIX/destinatário — vêm prontos de `autoWithdraw` (pixKey, pixKeyType, recipientName, recipientDocument).
- Submit chama `criarEnvioFn` (já existe, `src/lib/api/envio.functions.ts`) passando:
  ```ts
  {
    valorReais: <digitado>,
    pixKey: autoWithdraw.pixKey,
    pixKeyType: autoWithdraw.pixKeyType,
    recipientName: autoWithdraw.recipientName,
    recipientDocument: autoWithdraw.recipientDocument ?? undefined,
    securityKey: <pin digitado>,
    totpToken: <se 2FA ativo>,
    idempotencyKey: crypto.randomUUID(),
  }
  ```
- Nenhum endpoint novo de backend. `criarEnvioFn` já valida PIN, 2FA, rate limit, saldo suficiente e dispara o PIX via `criarEnvio` service.

## Erros e validação

- Valor > saldo disponível: validação client-side antes de submeter (mesma UX do Enviar); back rejeita via `DomainError` no ledger se passar.
- Valor abaixo do mínimo de sweep (R$1, `MIN_SWEEP_CENTS`): validação client-side espelhando a constante.
- PIN incorreto / rate limit / 2FA inválido: mesmo tratamento de erro já existente em `criarEnvioFn` — mensagem da `DomainError` exibida no modal.
- `autoWithdraw === null`: botão "Sacar agora" fica disabled, nenhuma chamada condicional é feita.
- Falha geral de carregamento da dashboard: já tratado pelo loader do TanStack Router (sem mudança).

## Testes

- `dashboard.functions.test.ts`: cobre `autoWithdraw` retornando `null` e retornando preenchido (ativo e inativo).
- `AutoWithdrawWidget`: teste de render para os 3 estados (sem config / ativo / inativo).
- `SacarAgoraModal`: teste verifica que o payload montado pra `criarEnvioFn` usa exatamente os dados de `autoWithdraw` (pixKey/recipientName/etc) + valor digitado — não duplica os testes já existentes de `criarEnvioFn`/`criarEnvio`.
- Sem E2E novo: fluxo de PIN/2FA já cobertto via testes existentes do Enviar.

## Fora de escopo

- Personalização/reordenação de seção da dashboard.
- Seletor de período (7d/30d) no gráfico — fica fixo em 7 dias como hoje.
- Endpoint dedicado de saque manual — decidido reusar `criarEnvioFn`.

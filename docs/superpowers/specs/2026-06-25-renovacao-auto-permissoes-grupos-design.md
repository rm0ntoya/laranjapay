# Renovação automática + testar permissões + lista de grupos do bot — design

Data: 2026-06-25

## Contexto

3 capacidades pendentes (1 já confirmada pronta — auto-fetch de username/nome do bot ao cadastrar token já funciona via `criarBot`→`getMe()`, exibido em `BotsTab.tsx`, nada a fazer):

1. **Renovação automática de assinatura** — hoje só existe recompra manual (cliente manda `/start` de novo). `cfg.subscription.renewalDiscountEnabled`/`.renewalDiscountPercentage` e `.renewalDelivery`/`.renewalSpecificDeliveryEnabled` já existem no schema e na UI (`SubscriptionTab.tsx`) mas **nunca são lidos por nenhum serviço** — campos mortos.
2. **Botão "Testar permissões do bot"** — confirmar antes de depender disso (auto-kick, invite link) se o bot é admin de um grupo/canal específico.
3. **Lista de grupos do bot + atualizar** — Telegram Bot API não tem endpoint pra enumerar grupos que o bot está. Só dá pra saber via evento `my_chat_member` (que o Telegram manda quando o bot é adicionado/promovido/removido de um chat). Decisão confirmada com o usuário: rastrear esse evento numa tabela; "Atualizar" reconsulta o status atual dos grupos JÁ conhecidos (não descobre grupo novo que nunca mandou esse evento).

## 1. Renovação automática

### Runtime

`sendSubscriptionReminder` (`funnel-jobs.service.ts`, existente) — ao enviar o lembrete, adiciona um botão **"Renovar agora"** (`value: renew:<subscriptionId>`) na mensagem. Se `cfg.subscription.renewalDiscountEnabled`, o texto do botão mostra o desconto (ex.: "Renovar agora (-10%)").

Novo callback `renew:<subscriptionId>` em `funnel-runtime.service.ts`:
1. Carrega a assinatura + o plano (`findPlanById`).
2. Calcula o preço: `plan.priceCents`, com desconto via `applyDiscount` se `renewalDiscountEnabled` (reaproveita `@/domain/funnel/cart`).
3. `criarCarrinho` com `source: 'renewal'` (já existe no enum `saleSource` e em `SaleItem.type`), `planId`.
4. `gerarPix` + `sendPaymentGenerated`.
5. Loga `subscription.renewal_offered`.

Quando essa venda for paga, `fulfillPaidSale`/`criarOuRenovar` (já existentes, sem mudança) já estendem a assinatura corretamente — o encadeamento de pagamento → renovação real já funciona, só faltava o ponto de entrada (o botão).

Se `cfg.subscription.renewalSpecificDeliveryEnabled`, a entrega pós-pagamento dessa venda de renovação usa `cfg.subscription.renewalDelivery` em vez do `plan.delivery` padrão — pequeno ajuste em `funnel-fulfillment.service.ts`: se `updated.source === 'renewal'` e `renewalSpecificDeliveryEnabled`, entrega via `renewalDelivery`; senão cai no `plan.delivery` de sempre.

## 2. Botão "Testar permissões do bot"

### TelegramClient

Novo método `getChatMember(chatId: string, userId: string): Promise<{status: string; canInviteUsers?: boolean; canRestrictMembers?: boolean}>` (Bot API `getChatMember`), implementado em `real.ts`/`mock.ts`.

### Server function

`testarPermissaoGrupoFn({funnelId, chatId})` — resolve o bot vinculado ao funil (`cfg.bots.linkedBotIds[0]`, primeiro bot vinculado — limitação documentada: se o funil tiver mais de um bot vinculado, testa só com o primeiro), chama `tg.getChatMember(chatId, bot.telegramBotId)`, retorna `{isAdmin: status === 'administrator', canInviteUsers, canRestrictMembers}`.

### UI

`DeliverySelector.tsx`: botão "Testar permissões" ao lado do campo chat_id (visível quando `value.type` é grupo/canal e `value.chatId` não vazio). Mostra resultado inline: ✅ "Bot é admin, pode convidar e remover membros" ou ⚠️ com o que falta.

## 3. Lista de grupos do bot

### Schema

Nova tabela `telegram_bot_chats`:
```ts
telegram_bot_chats {
  id: uuid
  bot_id: uuid (FK telegram_bots)
  chat_id: text
  chat_title: text | null
  chat_type: 'group' | 'supergroup' | 'channel'
  status: 'member' | 'administrator' | 'left' | 'kicked'
  can_invite_users: boolean | null
  can_restrict_members: boolean | null
  last_seen_at: timestamptz
  created_at: timestamptz
}
```
Unique em `(bot_id, chat_id)` — upsert por esse par.

### Captura via webhook

`setWebhook` (`real.ts`) passa a incluir `"my_chat_member"` em `allowed_updates`. `handleFunnelWebhook` (`funnel-webhook.service.ts`) ganha um branch ANTES do `normalizeUpdate` (que não entende esse update type): se `raw.my_chat_member` existir, chama `upsertBotChat(db, botId, raw.my_chat_member)` e retorna 200 — não passa pelo `handleFunnelEvent` (não é conversa de cliente, é status administrativo do bot).

### Serviço

`src/services/telegram-bot-chats.service.ts`:
- `upsertBotChat(db, botId, rawMyChatMember)` — extrai chat id/title/type/status/permissões do payload, insere ou atualiza por `(botId, chatId)`.
- `listarChatsDoBot(db, userId, botId)` — lista os chats conhecidos (valida ownership do bot).
- `atualizarChatsDoBot(db, tg, userId, botId)` — para cada chat conhecido, chama `tg.getChatMember(chatId, bot.telegramBotId)` e atualiza `status`/permissões/`last_seen_at`. Não descobre chat novo.

### UI

`BotsTab.tsx`: cada bot ganha uma lista expansível "Grupos/canais" com os chats conhecidos (título, tipo, status com badge colorido) + botão "Atualizar" (chama `atualizarChatsDoBot`).

## Testes

- Renovação: callback `renew:<id>` cria venda `source='renewal'` com desconto aplicado quando habilitado; entrega usa `renewalDelivery` quando `renewalSpecificDeliveryEnabled`.
- Testar permissões: `getChatMember` retorna admin/não-admin corretamente; server fn resolve o bot certo do funil.
- Lista de grupos: `upsertBotChat` insere/atualiza por `(botId,chatId)`; `atualizarChatsDoBot` atualiza status sem duplicar linha; webhook com `my_chat_member` não dispara `handleFunnelEvent`.

## Fora de escopo

- Descobrir grupos que o bot nunca recebeu update (limitação da Bot API, sem solução).
- Testar permissões pra funil com múltiplos bots vinculados escolhendo qual usar na UI (usa o primeiro, documentado).
- Renovação automática SEM intervenção do cliente (cobrança recorrente real) — continua sendo "cliente clica em renovar", não débito automático.

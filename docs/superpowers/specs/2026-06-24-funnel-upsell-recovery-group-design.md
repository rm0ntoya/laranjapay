# Planos Upsell exclusivos + Downsell com loop + Gestor de grupo (auto-kick) — design

Data: 2026-06-24

## Contexto

Três extensões pedidas ao funnel builder, decisões já fechadas com o usuário:

1. **Planos upsell exclusivos**: plano cadastrado numa categoria separada, nunca aparece em "Escolha seu plano" (`show_plans`), só é oferecido via sequência de Upsell/Downsell.
2. **Loop de recuperação com limite**: Downsell Geral hoje dispara uma sequência finita de mensagens com delay fixo; precisa poder repetir a cada X horas até N vezes (não infinito).
3. **Gestor de grupo com auto-kick**: bot gera link de convite exclusivo (uso único) ao confirmar pagamento de um plano com duração (ex.: 7 dias), e remove o membro automaticamente quando a assinatura expira. Exige o bot ser admin do grupo/canal — UI precisa avisar isso claramente.

## 1. Planos upsell exclusivos

### Schema/config

Novo array no `FunnelConfig`: `upsellPlans: PlanConfig[]` (mesmo shape de `PlanConfig`, reaproveitado — sem tipo novo). Limite de 10 (igual a `plans`), validado no Zod (`FunnelConfigSchema`).

### Runtime

`planIds: string[]` dentro de `OfferSequenceConfig` (já usado por Upsell e Downsell) passa a resolver buscando em **`cfg.plans` OU `cfg.upsellPlans`** (helper `findPlanById(cfg, id)` que tenta os dois arrays). `show_plans` continua iterando só `cfg.plans` — `upsellPlans` nunca aparece ali. O restante do fluxo (gerar carrinho, PIX, entrega) é idêntico pois usa o mesmo `PlanConfig`.

### UI

Nova sub-seção "Planos exclusivos de upsell" dentro da aba **Upsell** (não uma aba nova) — reaproveita a mesma UI de cadastro de plano já existente em `PlansTab.tsx` (extrair um componente `PlanEditorList` reutilizável entre `PlansTab` e a nova sub-seção, já que a lógica de adicionar/remover/editar plano é idêntica, só a chave do array (`plans` vs `upsellPlans`) muda).

## 2. Downsell Geral com loop de repetição

### Schema/config

`OfferSequenceConfig` ganha 2 campos opcionais (com default `null`/`0` = sem repetição, compatível com sequências existentes):
```ts
repeatEveryHours: number | null;   // null = não repete
repeatMaxTimes: number;            // 0 = sem repetição (default); ignorado se repeatEveryHours=null
```
Validado no Zod: `repeatEveryHours` inteiro ≥1 ou null; `repeatMaxTimes` inteiro 0-20.

### Runtime/jobs

Em `funnel-jobs.service.ts`, ao processar um job `downsell_general`: além de enviar a sequência (comportamento atual), se `seq.repeatEveryHours` está setado e `payload.repeatCount` (default 0) `< seq.repeatMaxTimes` **e** o contato ainda não tem nenhuma venda paga neste funil (reconfirma antes de reagendar — evita repetir pra quem comprou entre o agendamento e o disparo), agenda um NOVO job `downsell_general` com `scheduledAt = now + repeatEveryHours*3600000` e `payload: {sequenceId, repeatCount: repeatCount+1}`. Se o contato já comprou, não reagenda (o `cancelJobs` do pagamento já cobre o caso comum; esta é uma segunda guarda no momento do disparo).

### UI

Campos "Repetir a cada (horas)" + "Repetir até (vezes)" exibidos só na sub-aba **Geral** do `DownsellTab.tsx` (não em PIX Gerado, por escopo do pedido original).

## 3. Gestor de grupo com auto-kick

### Telegram Bot API — métodos novos no `TelegramClient`

```ts
createInviteLink(chatId: string, opts?: { memberLimit?: number; expireUnixSeconds?: number }): Promise<{ inviteLink: string }>;
kickMember(chatId: string, telegramUserId: string): Promise<void>; // banChatMember + unbanChatMember (kick sem ban permanente — permite re-entrar se comprar de novo)
```
Implementados em `src/lib/telegram/real.ts` (chamadas reais `createChatInviteLink`/`banChatMember`+`unbanChatMember`) e `src/lib/telegram/mock.ts` (determinístico, registra a chamada para teste).

### Entrega (delivery) com link exclusivo

`entregar()` (`funnel-delivery.service.ts`), no case `telegram_group`/`telegram_channel`: se `delivery.chatId` está setado, gera um link de convite **novo, de uso único** (`memberLimit: 1`) via `tg.createInviteLink(delivery.chatId, {memberLimit: 1})` em vez de mandar o `inviteLink` estático configurado — link exclusivo por compra, antifraude (ninguém mais consegue usar o mesmo link). Se `createInviteLink` falhar (bot sem permissão de admin), cai no fallback do `inviteLink`/`chatId` estático atual com um aviso no log (`console.error`), sem quebrar a entrega.

### Auto-kick na expiração

`processarExpiracao` (`funnel-subscription.service.ts`): quando `kickFromGroup` está habilitado, em vez de só logar o evento, busca o **plano** da assinatura (`subscription.planId` → `funnel.configJson.plans.find(...)`), e se `plan.delivery?.type` é `telegram_group`/`telegram_channel` e tem `chatId`, chama `tg.kickMember(plan.delivery.chatId, contact.telegramUserId)`. Continua logando o evento (sucesso ou falha, capturado em try/catch por ação — uma ação falhando não impede as outras nem a mensagem de expiração).

### UI — aviso de permissão

`DeliverySelector.tsx`: quando `value.type` é `telegram_group` ou `telegram_channel`, exibir um chip de aviso (mesmo padrão visual dos chips de aviso já usados em saque-automático): *"O bot precisa ser administrador deste grupo/canal com permissão de remover membros e criar links de convite, senão a entrega e a remoção automática falham."*

## Testes

- Planos upsell: teste que `show_plans` nunca lista `upsellPlans`; teste que uma sequência de upsell com `planIds` apontando pra um `upsellPlans[i]` resolve corretamente no `iniciarCobranca`-equivalente do upsell.
- Loop de downsell: teste que um job processado com `repeatEveryHours` setado e `repeatCount < repeatMaxTimes` agenda o próximo; teste que não agenda se o contato já tem venda paga; teste que não agenda se `repeatCount >= repeatMaxTimes`.
- Gestor de grupo: teste de `entregar()` chamando `createInviteLink` com `memberLimit:1` (mock); teste de `processarExpiracao` chamando `kickMember` com o `chatId` do plano + `telegramUserId` do contato quando `kickFromGroup` habilitado; teste de fallback quando `createInviteLink` lança (mock rejeita) — entrega ainda manda o `inviteLink` estático sem quebrar.

## Fora de escopo

- Loop de repetição na sub-aba "PIX Gerado" do Downsell (só Geral, por pedido explícito).
- Renovação automática de assinatura ao expirar (já existe fluxo de renovação manual via plano recorrente comprado de novo — não é alterado aqui).
- UI de "testar permissões do bot" (botão que verifica se o bot é admin de fato) — fica como follow-up, o aviso estático já cobre o caso imediato.

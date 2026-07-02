# LaranjaPay Telegram Funnel Builder — Redirecionamento Arquitetural

> **Instrução direta para o Claude Code:** ignore e descontinue completamente o plano anterior baseado em **nós, conectores, canvas visual, React Flow e grafo de execução**.  
> A nova direção do produto é um **painel linear de funil Telegram estilo SharkBot**, com abas fixas de configuração: **Bots, Boas-vindas, Planos, Upsell, Downsell, Order Bump, Packs, Pagamentos, Assinatura, Top Assinantes, Conversões e Botões**.

---

## 1. Contexto da mudança

O plano anterior tratava o produto como um **workflow builder visual**, onde o usuário montaria automações conectando blocos como:

```txt
/start → Enviar mensagem → Criar PIX → Aguardar pagamento → Entregar acesso
```

Esse modelo deve ser abandonado porque:

- é mais complexo para o usuário final;
- exige canvas, drag-and-drop, edges, handles e validação de grafo;
- aumenta muito a complexidade do backend;
- deixa o produto mais parecido com uma ferramenta técnica, não com uma plataforma de venda pronta;
- dificulta o MVP e aumenta o risco de bugs em produção.

A nova proposta é um **funnel builder linear e opinativo**, onde o sistema já conhece a jornada do cliente e o usuário apenas configura cada etapa por abas.

---

## 2. Nova definição do produto

Construir um módulo chamado **Meus Fluxos**, onde o usuário pode criar um fluxo de venda para Telegram.

Ao abrir um fluxo, a tela deve ser organizada em abas horizontais, cada uma representando uma etapa do funil:

```txt
Bots
Boas-vindas
Planos
Upsell
Downsell
Order Bump
Packs
Pagamentos
Assinatura
Top Assinantes
Conversões
Botões
```

O usuário **não deve conectar nada manualmente**.  
A ordem de execução será controlada pelo backend através de uma **state machine linear**, baseada em eventos do Telegram, cobranças PIX, webhooks e jobs agendados.

---

## 3. O que deve ser removido ou ignorado do plano anterior

Desconsiderar completamente qualquer implementação baseada em:

```txt
- React Flow
- @xyflow/react
- FlowCanvas
- NodePalette
- NodeConfigPanel
- FlowNode
- FlowEdge
- nodes_json
- edges_json
- node executors
- executor registry por tipo de nó
- conexões entre blocos
- handles
- validação de grafo
- canvas drag-and-drop
- fluxo visual por nós
- publish baseado em versão de grafo
```

Se esses arquivos ou conceitos já existirem no projeto, tratar como **deprecated** e migrar para a nova arquitetura.

---

## 4. Nova jornada fixa do funil

O funil deve seguir uma ordem linear padrão:

```txt
/start
→ Boas-vindas
→ Exibição de planos
→ Order Bump inicial opcional
→ Geração de PIX
→ Mensagem de pagamento
→ Confirmação automática via webhook
→ Entrega do produto
→ Upsell opcional
→ Downsell opcional para abandono
→ Renovação/assinatura opcional
→ Ranking/top assinantes opcional
```

O backend deve decidir o próximo passo com base em eventos, por exemplo:

```txt
EVENT: telegram.start
ACTION:
- criar ou atualizar lead
- enviar mensagem de boas-vindas
- exibir CTA de planos
- agendar downsell geral, se ativo

EVENT: plan.selected
ACTION:
- carregar plano
- verificar order bump inicial
- se ativo, exibir order bump
- se não, gerar PIX

EVENT: order_bump.accepted
ACTION:
- adicionar item ao carrinho
- gerar PIX com plano + bump

EVENT: payment.created
ACTION:
- enviar QR Code/copia-e-cola conforme template
- agendar downsell de PIX gerado, se ativo

EVENT: payment.approved
ACTION:
- marcar venda como paga
- entregar produto principal
- entregar order bump, se houver
- criar assinatura, se plano for recorrente
- agendar upsell, se ativo

EVENT: payment.expired
ACTION:
- marcar cobrança como expirada/abandonada
- disparar sequência de recuperação, se configurada
```

---

## 5. Arquitetura recomendada

### 5.1 Conceito técnico

Trocar o antigo **graph engine** por um **funnel runtime engine**.

O runtime deve ser:

```txt
- event-driven
- multi-tenant
- idempotente
- baseado em configuração JSON
- integrado ao Telegram Bot API
- integrado ao sistema PIX existente
- orientado a estados do lead/venda
```

### 5.2 Entidades principais

Usar uma modelagem mais direta, sem grafo:

```txt
telegram_bots
telegram_contacts
funnels
funnel_bots
funnel_events
funnel_sales
funnel_deliveries
funnel_jobs
```

Para acelerar o MVP, grande parte da configuração pode ficar em `funnels.config_json`, usando Zod para validação.

---

## 6. Schema sugerido

### 6.1 `funnels`

Tabela principal do fluxo/funil.

```ts
funnels {
  id: uuid
  user_id: uuid
  name: string
  description: string | null
  status: 'draft' | 'active' | 'paused' | 'archived'
  country: 'BR' | 'GLOBAL'
  config_json: FunnelConfig
  created_at: timestamp
  updated_at: timestamp
}
```

### 6.2 `funnel_bots`

Relaciona bots ao funil.

```ts
funnel_bots {
  id: uuid
  user_id: uuid
  funnel_id: uuid
  bot_id: uuid
  created_at: timestamp
}
```

Regras:

```txt
- um funil pode ter até 5 bots vinculados
- todo bot precisa pertencer ao mesmo user_id do funil
```

### 6.3 `telegram_contacts`

Representa o lead/cliente do Telegram.

```ts
telegram_contacts {
  id: uuid
  user_id: uuid
  bot_id: uuid
  telegram_user_id: string
  chat_id: string
  first_name: string | null
  last_name: string | null
  username: string | null
  language_code: string | null
  email: string | null
  phone: string | null
  state: string | null
  city: string | null
  custom_fields: jsonb
  tags: string[]
  created_at: timestamp
  updated_at: timestamp
}
```

### 6.4 `funnel_sales`

Representa vendas, carrinho, PIX e status.

```ts
funnel_sales {
  id: uuid
  user_id: uuid
  funnel_id: uuid
  bot_id: uuid
  contact_id: uuid
  provider: string
  provider_charge_id: string | null
  status: 'cart' | 'pix_created' | 'paid' | 'expired' | 'cancelled' | 'refunded'
  source: 'main_plan' | 'upsell' | 'downsell' | 'pack' | 'renewal'
  plan_id: string | null
  pack_id: string | null
  items_json: SaleItem[]
  subtotal_cents: integer
  discount_cents: integer
  total_cents: integer
  pix_copy_paste: string | null
  qr_code_url: string | null
  expires_at: timestamp | null
  paid_at: timestamp | null
  created_at: timestamp
  updated_at: timestamp
}
```

### 6.5 `funnel_events`

Log append-only para auditoria e analytics.

```ts
funnel_events {
  id: uuid
  user_id: uuid
  funnel_id: uuid
  bot_id: uuid | null
  contact_id: uuid | null
  sale_id: uuid | null
  type: string
  payload_json: jsonb
  created_at: timestamp
}
```

Tipos de evento sugeridos:

```txt
telegram.start
telegram.message.received
welcome.sent
plans.shown
plan.selected
order_bump.shown
order_bump.accepted
order_bump.refused
payment.created
payment.approved
payment.expired
delivery.completed
upsell.sent
upsell.accepted
downsell.sent
pack.selected
subscription.created
subscription.expiring_soon
subscription.expired
ranking.viewed
```

### 6.6 `funnel_jobs`

Jobs agendados para upsell, downsell e renovação.

```ts
funnel_jobs {
  id: uuid
  user_id: uuid
  funnel_id: uuid
  bot_id: uuid
  contact_id: uuid
  sale_id: uuid | null
  kind: 'upsell' | 'downsell_general' | 'downsell_pix' | 'subscription_reminder' | 'expiration_action'
  scheduled_at: timestamp
  status: 'pending' | 'processing' | 'done' | 'cancelled' | 'failed'
  payload_json: jsonb
  created_at: timestamp
  updated_at: timestamp
}
```

---

## 7. `FunnelConfig` sugerido

A configuração principal deve ficar em JSON validado por Zod.

```ts
export type FunnelConfig = {
  bots: FunnelBotsConfig
  welcome: WelcomeConfig
  plans: PlanConfig[]
  upsell: UpsellConfig
  downsell: DownsellConfig
  orderBump: OrderBumpConfig
  packs: PacksConfig
  payment: PaymentConfig
  subscription: SubscriptionConfig
  ranking: RankingConfig
  buttons: CustomButtonConfig[]
}
```

---

## 8. Aba 1 — Bots

Essa aba configura os bots do Telegram que executam o funil.

### Campos

```ts
type FunnelBotsConfig = {
  linkedBotIds: string[]
  mediaCacheChatId: string | null
  supportUsername: string | null
}
```

### Funcionalidades

```txt
- Vincular até 5 bots ao funil
- Criar bot
- Selecionar bot existente
- Remover bot do funil
- Validar webhook
- Exibir status do bot
- Configurar canal/grupo de cache de mídia
- Configurar @suporte opcional
```

### Regras técnicas

```txt
- Todo bot precisa pertencer ao user_id autenticado
- Nunca retornar token completo para o frontend
- Token sempre criptografado em repouso
- Webhook precisa validar secret
- Um bot pausado não deve processar eventos
```

---

## 9. Aba 2 — Boas-vindas

Primeira experiência após `/start`.

### Configuração

```ts
type WelcomeConfig = {
  media: MediaAsset[]
  message: string
  secondaryEnabled: boolean
  secondaryMessage: string | null
  ctaEnabled: boolean
  ctaText: string
  redirectButtons: RedirectButton[]
  miniApp: MiniAppConfig
}
```

### Campos principais

```txt
- até 3 mídias
- mensagem principal com editor rich-text
- variáveis clicáveis
- mensagem secundária opcional
- botão CTA opcional
- até 3 botões redirect
- mini app opcional
```

### Variáveis

```txt
{nome}
{email}
{telefone}
{estado}
{uf}
{cidade}
{localizacao}
{saudacao}
{bot.nome}
{bot.username}
```

### Mini App

```ts
type MiniAppConfig = {
  enabled: boolean
  template: string | null
  telegramButtonText: string
  headerPhoto: MediaAsset | null
  groupName: string
  personaName: string
  fakeMembersCount: number
  fakeOnlineCount: number
  finalButtonText: string
  lockedFooterMessage: string
  chatMessages: MiniAppChatMessage[]
}
```

O Mini App deve ser genérico e reutilizável para prévias, comunidades privadas, clubes VIP, cursos, mentorias ou conteúdos digitais.

---

## 10. Aba 3 — Planos

Configuração dos produtos principais.

### Estrutura

```ts
type PlanConfig = {
  id: string
  name: string
  priceCents: number
  duration: 'single' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'lifetime'
  buttonColor: 'default' | 'blue' | 'green' | 'red'
  deliveryMode: 'default' | 'custom'
  delivery: DeliveryConfig | null
  customOrderBump: OrderBumpOfferConfig | null
}
```

### Regras

```txt
- máximo de 10 planos por funil
- preço sempre em centavos
- não usar float no backend
- cada plano pode usar entrega padrão ou entrega própria
- cada plano pode ter order bump personalizado
```

### Variação de preço

```ts
type PriceVariationConfig = {
  enabled: boolean
  amountCents: number
  direction: 'random' | 'increase' | 'decrease'
}
```

Uso:

```txt
Permite gerar preço único por cliente, dificultando compartilhamento de PIX e ajudando na conciliação antifraude.
```

---

## 11. Aba 4 — Upsell

Oferta pós-compra.

### Estrutura

```ts
type UpsellConfig = {
  enabled: boolean
  defaultDelivery: DeliveryConfig | null
  sequences: OfferSequenceConfig[]
}
```

```ts
type OfferSequenceConfig = {
  id: string
  enabled: boolean
  media: MediaAsset[]
  delayMinutes: number
  discountType: 'percentage' | 'fixed'
  discountValue: number
  message: string
  planIds: string[]
  acceptButtonText: string
  refuseButtonText: string
  hideRefuseButton: boolean
  delivery: DeliveryConfig | null
}
```

### Regras

```txt
- máximo de 20 sequências
- só dispara após pagamento aprovado
- cada sequência pode ter delay
- se o cliente aceitar, gerar novo PIX
- se pagar, entregar oferta
- registrar eventos de envio, aceite e pagamento
```

---

## 12. Aba 5 — Downsell

Recuperação de não compradores.

### Estrutura

```ts
type DownsellConfig = {
  enabled: boolean
  defaultDelivery: DeliveryConfig | null
  generalSequences: OfferSequenceConfig[]
  pixGeneratedSequences: OfferSequenceConfig[]
}
```

### Sub-abas

```txt
Geral:
- disparado para lead que deu /start e não comprou

PIX Gerado:
- disparado para lead que gerou PIX mas não pagou
```

### Regras

```txt
- máximo de 20 sequências por sub-aba
- downsell geral é agendado após /start
- downsell pix é agendado após cobrança criada
- se pagamento for aprovado antes do job, cancelar jobs pendentes relacionados
```

---

## 13. Aba 6 — Order Bump

Oferta adicional antes do pagamento.

### Estrutura

```ts
type OrderBumpConfig = {
  reuseInitialIn: {
    upsell: boolean
    downsell: boolean
    packs: boolean
  }
  initial: OrderBumpOfferConfig
  upsell: OrderBumpOfferConfig
  downsell: OrderBumpOfferConfig
  packs: OrderBumpOfferConfig
}
```

```ts
type OrderBumpOfferConfig = {
  enabled: boolean
  name: string
  priceCents: number
  description: string
  ctaMessage: string | null
  acceptButtonText: string
  refuseButtonText: string
  media: MediaAsset[]
  delivery: DeliveryConfig | null
}
```

### Lógica

```txt
Cliente seleciona plano
→ verificar order bump inicial
→ se ativo, exibir oferta
→ se aceitar, adicionar item ao carrinho
→ se recusar, seguir sem o item adicional
→ gerar PIX com total final
```

---

## 14. Aba 7 — Packs

Venda de produtos avulsos.

### Estrutura

```ts
type PacksConfig = {
  enabled: boolean
  items: PackConfig[]
}
```

```ts
type PackConfig = {
  id: string
  enabled: boolean
  name: string
  priceCents: number
  description: string
  media: MediaAsset[]
  delivery: DeliveryConfig
  buttonText: string
}
```

### Regras

```txt
- máximo de 20 packs
- pack não precisa de assinatura
- pagamento e entrega seguem o mesmo fluxo de PIX
```

---

## 15. Aba 8 — Pagamentos

Configuração visual da cobrança PIX enviada no Telegram.

### Estrutura

```ts
type PaymentConfig = {
  generated: PaymentGeneratedTemplate
  approved: PaymentApprovedTemplate
}
```

```ts
type PaymentGeneratedTemplate = {
  layout: 'default' | 'compact' | 'plan_confirmation' | 'pix_code_only'
  showQrCode: boolean
  pixCodeSameMessage: boolean
  textBeforeQrCode: string
  textBeforePixCode: string
  verifyStatusButtonEnabled: boolean
  verifyStatusButtonText: string
  copyCodeButtonEnabled: boolean
  copyCodeButtonText: string
  media: MediaAsset[]
}
```

```ts
type PaymentApprovedTemplate = {
  message: string
  media: MediaAsset[]
  accessButtonEnabled: boolean
  accessButtonText: string
}
```

### Requisitos de UI

```txt
- preview ao vivo no lado direito
- simular visual de mensagem no Telegram
- mostrar QR Code, código copia-e-cola e botões
- alternar entre Pagamento Gerado e Pagamento Aprovado
```

---

## 16. Aba 9 — Assinatura

Renovação e expiração de planos recorrentes.

### Estrutura

```ts
type SubscriptionConfig = {
  renewalSpecificDeliveryEnabled: boolean
  renewalDelivery: DeliveryConfig | null

  remindersBeforeExpirationEnabled: boolean
  reminderDays: number[]
  reminderMedia: MediaAsset | null
  reminderMessage: string

  expirationDayNotificationsEnabled: boolean
  expirationDayTimes: string[]

  expirationMessageEnabled: boolean
  expirationMedia: MediaAsset | null
  expirationMessage: string

  renewalDiscountEnabled: boolean
  renewalDiscountPercentage: number

  expirationActions: {
    kickFromGroup: boolean
    removeVipStatus: boolean
    markAsNonVip: boolean
  }
}
```

### Regras

```txt
- notificações antes de expirar ficam ligadas por padrão
- permitir dias: 14, 7, 5, 3, 2, 1 e 0
- permitir horários específicos no dia da expiração
- executar ações ao expirar via jobs
```

---

## 17. Aba 10 — Top Assinantes

Ranking/gamificação.

### Estrutura

```ts
type RankingConfig = {
  enabled: boolean
  title: string
  criteria: 'amount_spent' | 'purchase_count' | 'subscription_time'
  period: 'daily' | 'weekly' | 'monthly' | 'all_time'
  limit: 3 | 5 | 10
  messageTemplate: string
}
```

### Regras

```txt
- calcular ranking a partir de vendas pagas
- exibir ranking por botão customizado
- registrar evento ranking.viewed
```

---

## 18. Aba 11 — Conversões

Dashboard analítico do funil.

### Métricas

```txt
- leads
- cliques em planos
- PIX gerados
- PIX pagos
- taxa de conversão
- receita total
- ticket médio
- receita de order bump
- receita de upsell
- receita de downsell
- receita de packs
- assinaturas ativas
- assinaturas expiradas
```

### Filtros

```txt
- hoje
- ontem
- últimos 7 dias
- últimos 30 dias
- mês atual
- período personalizado
```

### Implementação

Criar queries agregadas baseadas em:

```txt
funnel_events
funnel_sales
telegram_contacts
subscriptions
```

---

## 19. Aba 12 — Botões

Botões customizados reutilizáveis.

### Estrutura

```ts
type CustomButtonConfig = {
  id: string
  enabled: boolean
  text: string
  action:
    | 'show_plans'
    | 'show_packs'
    | 'show_ranking'
    | 'support'
    | 'external_url'
    | 'renew_subscription'
    | 'check_payment_status'
  url: string | null
}
```

---

## 20. Tipos compartilhados

```ts
type MediaAsset = {
  id: string
  type: 'image' | 'video' | 'audio' | 'document'
  url: string
  telegramFileId?: string | null
  caption?: string | null
}
```

```ts
type RedirectButton = {
  id: string
  text: string
  url: string
}
```

```ts
type DeliveryConfig = {
  type: 'telegram_group' | 'telegram_channel' | 'external_link' | 'message' | 'media'
  chatId?: string | null
  inviteLink?: string | null
  externalUrl?: string | null
  message?: string | null
  media?: MediaAsset[]
}
```

```ts
type SaleItem = {
  id: string
  type: 'plan' | 'order_bump' | 'upsell' | 'downsell' | 'pack' | 'renewal'
  name: string
  priceCents: number
  quantity: number
}
```

---

## 21. Backend — serviços recomendados

Criar serviços separados por domínio:

```txt
src/services/funnels/funnel.service.ts
src/services/funnels/funnel-config.service.ts
src/services/funnels/funnel-runtime.service.ts
src/services/funnels/funnel-events.service.ts
src/services/funnels/funnel-sales.service.ts
src/services/funnels/funnel-jobs.service.ts
src/services/funnels/funnel-delivery.service.ts
src/services/funnels/funnel-analytics.service.ts
src/services/telegram/telegram-bot.service.ts
src/services/telegram/telegram-webhook.service.ts
```

### Responsabilidades

#### `funnel.service.ts`

```txt
- criar funil
- listar funis do usuário
- obter funil
- duplicar funil
- pausar funil
- arquivar funil
- atualizar nome/status
```

#### `funnel-config.service.ts`

```txt
- validar config_json com Zod
- aplicar defaults
- atualizar aba específica
- impedir limites excedidos
- garantir compatibilidade de versão de config
```

#### `funnel-runtime.service.ts`

```txt
- processar /start
- processar callback buttons
- processar escolha de plano
- processar aceite/recusa de order bump
- processar aceite/recusa de upsell/downsell
- gerar carrinho
- criar cobrança PIX
- enviar mensagens via Telegram
```

#### `funnel-sales.service.ts`

```txt
- criar sale/cart
- calcular total em centavos
- aplicar desconto
- aplicar variação de preço
- vincular cobrança PIX
- atualizar status por webhook
- garantir idempotência
```

#### `funnel-jobs.service.ts`

```txt
- agendar upsell
- agendar downsell
- agendar notificações de assinatura
- cancelar jobs quando pagamento for aprovado
- processar jobs pendentes via cron
```

#### `funnel-delivery.service.ts`

```txt
- entregar link
- enviar mensagem personalizada
- enviar mídia
- gerar invite link
- adicionar/remover usuário de grupo se aplicável
```

#### `funnel-analytics.service.ts`

```txt
- métricas de conversão
- receita por origem
- top assinantes
- funil por etapa
```

---

## 22. Server functions / API routes

### Server functions autenticadas

```txt
createFunnelFn
listFunnelsFn
getFunnelFn
updateFunnelConfigFn
updateFunnelStatusFn
duplicateFunnelFn
deleteFunnelFn
getFunnelAnalyticsFn
```

### API routes públicas/seguras

```txt
POST /api/telegram/webhook/:botId/:secret
POST /api/payments/webhook/:provider
POST /api/cron/funnel-jobs
GET  /api/telegram/mini-app/:funnelId
```

### Regras

```txt
- rotas públicas precisam validar secret/token
- server functions precisam usar authMiddleware
- toda query precisa filtrar por userId
- nunca confiar em funnelId vindo do frontend sem validar owner
```

---

## 23. Frontend — estrutura sugerida

### Rotas

```txt
src/routes/app.meus-fluxos.index.tsx
src/routes/app.meus-fluxos.$funnelId.tsx
```

### Componentes

```txt
src/components/funnels/FunnelHeader.tsx
src/components/funnels/FunnelTabs.tsx
src/components/funnels/FunnelSaveBar.tsx

src/components/funnels/tabs/BotsTab.tsx
src/components/funnels/tabs/WelcomeTab.tsx
src/components/funnels/tabs/PlansTab.tsx
src/components/funnels/tabs/UpsellTab.tsx
src/components/funnels/tabs/DownsellTab.tsx
src/components/funnels/tabs/OrderBumpTab.tsx
src/components/funnels/tabs/PacksTab.tsx
src/components/funnels/tabs/PaymentTab.tsx
src/components/funnels/tabs/SubscriptionTab.tsx
src/components/funnels/tabs/RankingTab.tsx
src/components/funnels/tabs/ConversionsTab.tsx
src/components/funnels/tabs/ButtonsTab.tsx

src/components/funnels/shared/MediaUploader.tsx
src/components/funnels/shared/RichTextEditor.tsx
src/components/funnels/shared/VariablePicker.tsx
src/components/funnels/shared/DeliverySelector.tsx
src/components/funnels/shared/TelegramPreview.tsx
src/components/funnels/shared/ToggleCard.tsx
src/components/funnels/shared/MoneyInput.tsx
```

---

## 24. UX/UI desejada

A interface deve seguir o estilo dark premium da LaranjaPay.

### Visual

```txt
- fundo escuro grafite/navy
- cards em cinza escuro
- bordas suaves
- tipografia limpa
- destaque laranja
- navegação horizontal por abas
- botão "Salvar Configuração" no topo
- toggles para recursos opcionais
- campos aparecem somente quando toggles estão ativos
- preview do Telegram no lado direito quando fizer sentido
```

### Identidade visual

```txt
Laranja principal: #FF6A00
Branco: #FFFFFF
Grafite: #0B0F14
Cinza card: #111827
Cinza borda: #1F2937
Verde sucesso: #22C55E
Vermelho erro: #EF4444
Azul info: #3B82F6
```

---

## 25. Segurança e multi-tenancy

Regras obrigatórias:

```txt
- todo dado precisa ter user_id
- toda leitura/escrita precisa validar owner
- bot token criptografado com AES-256-GCM
- nunca retornar token completo ao frontend
- webhooks precisam validar secret
- callbacks do Telegram precisam validar bot/funnel/contact
- valores monetários sempre em centavos inteiros
- não usar float em regra financeira
- logs de eventos precisam ser append-only
- operações de pagamento precisam ser idempotentes
```

---

## 26. Idempotência

Operações críticas precisam ser idempotentes:

```txt
- recebimento de webhook PIX
- confirmação de pagamento
- entrega do produto
- envio de upsell
- envio de downsell
- criação de assinatura
- ação de expiração
```

Estratégias:

```txt
- usar provider_charge_id como chave externa
- checar status atual antes de aplicar transição
- impedir entrega duplicada
- jobs devem usar status pending/processing/done
- eventos podem ter dedupe_key quando necessário
```

---

## 27. Validação com Zod

Criar schemas Zod para:

```txt
FunnelConfigSchema
WelcomeConfigSchema
PlanConfigSchema
UpsellConfigSchema
DownsellConfigSchema
OrderBumpConfigSchema
PacksConfigSchema
PaymentConfigSchema
SubscriptionConfigSchema
RankingConfigSchema
CustomButtonConfigSchema
DeliveryConfigSchema
MediaAssetSchema
```

O backend deve validar a configuração antes de salvar.

---

## 28. Estratégia de implementação em fases

### Fase 1 — Fundação

```txt
- criar schema funnels
- criar config_json com Zod
- criar CRUD de funis
- criar tela Meus Fluxos
- criar tela de edição com abas
- implementar aba Bots
- implementar aba Boas-vindas
- implementar aba Planos
```

### Fase 2 — Venda PIX

```txt
- implementar runtime de /start
- exibir boas-vindas
- exibir planos
- gerar cobrança PIX
- enviar mensagem de pagamento
- processar webhook de pagamento aprovado
- entregar produto
```

### Fase 3 — Otimização de venda

```txt
- implementar Order Bump
- implementar Upsell
- implementar Downsell Geral
- implementar Downsell PIX Gerado
- implementar jobs agendados
```

### Fase 4 — Produtos avançados

```txt
- implementar Packs
- implementar Assinatura/Renovação
- implementar ações de expiração
- implementar Top Assinantes
```

### Fase 5 — Analytics

```txt
- implementar Conversões
- receita por origem
- taxa de conversão
- ranking de assinantes
- filtros por período
```

---

## 29. Critérios de aceite do novo MVP

O MVP será considerado pronto quando:

```txt
- usuário consegue criar um funil
- usuário consegue vincular um bot
- usuário consegue configurar mensagem de boas-vindas
- usuário consegue cadastrar planos
- cliente consegue dar /start no bot
- bot envia boas-vindas
- cliente consegue escolher plano
- sistema gera PIX
- bot envia QR Code/copia-e-cola
- webhook confirma pagamento
- sistema entrega acesso automaticamente
- painel mostra leads, PIX gerados, PIX pagos e receita
```

---

## 30. Observação final para o Claude Code

Não tente adaptar o modelo de nós para parecer abas.

A mudança é estrutural.

O produto agora deve ser pensado como:

```txt
Configuração de funil linear + runtime event-driven + estado de venda/lead
```

E não como:

```txt
Workflow visual + grafo + executores de nó
```

Priorize simplicidade, clareza para o usuário final, segurança financeira, idempotência e velocidade de entrega do MVP.

---

## 31. Resumo em uma frase

Substituir completamente o antigo Flow Builder por nós por um **Telegram Funnel Builder linear estilo SharkBot**, com abas fixas de configuração, runtime event-driven, config JSON validada por Zod, integração PIX, Telegram Bot API, jobs agendados, analytics e multi-tenancy seguro.

export type MediaAsset = {
  id: string;
  type: "image" | "video" | "audio" | "voice" | "video_note" | "document";
  url: string;
  telegramFileId?: string | null;
  caption?: string | null;
};

export type RedirectButton = { id: string; text: string; url: string };

export type DeliveryConfig = {
  type: "telegram_group" | "telegram_channel" | "external_link" | "message" | "media";
  chatId?: string | null;
  inviteLink?: string | null;
  externalUrl?: string | null;
  message?: string | null;
  media?: MediaAsset[];
};

export type SaleItemType = "plan" | "order_bump" | "upsell" | "downsell" | "pack" | "renewal";
export type SaleItem = {
  id: string;
  type: SaleItemType;
  name: string;
  priceCents: number;
  quantity: number;
};

// ---- Aba Bots
export type FunnelBotsConfig = {
  linkedBotIds: string[];
  mediaCacheChatId: string | null;
  supportUsername: string | null;
};

// ---- Aba Boas-vindas
export type MiniAppChatMessage = {
  id: string;
  author: string;
  text: string;
  avatarUrl?: string | null;
};
export type MiniAppConfig = {
  enabled: boolean;
  template: string | null;
  telegramButtonText: string;
  headerPhoto: MediaAsset | null;
  groupName: string;
  personaName: string;
  fakeMembersCount: number;
  fakeOnlineCount: number;
  finalButtonText: string;
  lockedFooterMessage: string;
  chatMessages: MiniAppChatMessage[];
};
export type WelcomeConfig = {
  media: MediaAsset[];
  message: string;
  secondaryEnabled: boolean;
  secondaryMessage: string | null;
  ctaEnabled: boolean;
  ctaText: string;
  redirectButtons: RedirectButton[];
  miniApp: MiniAppConfig;
};

// ---- Aba Planos
export type PriceVariationConfig = {
  enabled: boolean;
  amountCents: number;
  direction: "random" | "increase" | "decrease";
};
export type OrderBumpOfferConfig = {
  enabled: boolean;
  name: string;
  priceCents: number;
  description: string;
  ctaMessage: string | null;
  acceptButtonText: string;
  refuseButtonText: string;
  media: MediaAsset[];
  delivery: DeliveryConfig | null;
};
export type PlanConfig = {
  id: string;
  name: string;
  priceCents: number;
  duration:
    | "single"
    | "daily"
    | "weekly"
    | "monthly"
    | "quarterly"
    | "semiannual"
    | "annual"
    | "lifetime";
  buttonColor: "default" | "blue" | "green" | "red";
  deliveryMode: "default" | "custom";
  delivery: DeliveryConfig | null;
  customOrderBump: OrderBumpOfferConfig | null;
  priceVariation: PriceVariationConfig;
};

// ---- Abas Upsell/Downsell (sequências de oferta)
export type OfferSequenceConfig = {
  id: string;
  enabled: boolean;
  media: MediaAsset[];
  delayMinutes: number;
  discountType: "percentage" | "fixed";
  discountValue: number;
  message: string;
  planIds: string[];
  acceptButtonText: string;
  refuseButtonText: string;
  hideRefuseButton: boolean;
  delivery: DeliveryConfig | null;
  repeatEveryHours: number | null;
  repeatMaxTimes: number;
};
export type UpsellConfig = {
  enabled: boolean;
  defaultDelivery: DeliveryConfig | null;
  sequences: OfferSequenceConfig[];
};
export type DownsellConfig = {
  enabled: boolean;
  defaultDelivery: DeliveryConfig | null;
  generalSequences: OfferSequenceConfig[];
  pixGeneratedSequences: OfferSequenceConfig[];
};

// ---- Aba Order Bump
export type OrderBumpConfig = {
  reuseInitialIn: { upsell: boolean; downsell: boolean; packs: boolean };
  initial: OrderBumpOfferConfig;
  upsell: OrderBumpOfferConfig;
  downsell: OrderBumpOfferConfig;
  packs: OrderBumpOfferConfig;
};

// ---- Aba Packs
export type PackConfig = {
  id: string;
  enabled: boolean;
  name: string;
  priceCents: number;
  description: string;
  media: MediaAsset[];
  delivery: DeliveryConfig;
  buttonText: string;
};
export type PacksConfig = { enabled: boolean; items: PackConfig[] };

// ---- Aba Pagamentos
export type PaymentGeneratedTemplate = {
  layout: "default" | "compact" | "plan_confirmation" | "pix_code_only";
  showQrCode: boolean;
  pixCodeSameMessage: boolean;
  textBeforeQrCode: string;
  textBeforePixCode: string;
  verifyStatusButtonEnabled: boolean;
  verifyStatusButtonText: string;
  copyCodeButtonEnabled: boolean;
  copyCodeButtonText: string;
  media: MediaAsset[];
};
export type PaymentApprovedTemplate = {
  message: string;
  media: MediaAsset[];
  accessButtonEnabled: boolean;
  accessButtonText: string;
};
export type PaymentConfig = {
  generated: PaymentGeneratedTemplate;
  approved: PaymentApprovedTemplate;
};

// ---- Aba Assinatura
export type SubscriptionConfig = {
  renewalSpecificDeliveryEnabled: boolean;
  renewalDelivery: DeliveryConfig | null;
  remindersBeforeExpirationEnabled: boolean;
  reminderDays: number[];
  reminderMedia: MediaAsset | null;
  reminderMessage: string;
  expirationDayNotificationsEnabled: boolean;
  expirationDayTimes: string[];
  expirationMessageEnabled: boolean;
  expirationMedia: MediaAsset | null;
  expirationMessage: string;
  renewalDiscountEnabled: boolean;
  renewalDiscountPercentage: number;
  expirationActions: { kickFromGroup: boolean; removeVipStatus: boolean; markAsNonVip: boolean };
};

// ---- Aba Top Assinantes
export type RankingConfig = {
  enabled: boolean;
  title: string;
  criteria: "amount_spent" | "purchase_count" | "subscription_time";
  period: "daily" | "weekly" | "monthly" | "all_time";
  limit: 3 | 5 | 10;
  messageTemplate: string;
};

// ---- Aba Botões
export type CustomButtonAction =
  | "show_plans"
  | "show_packs"
  | "show_ranking"
  | "support"
  | "external_url"
  | "renew_subscription"
  | "check_payment_status";
export type CustomButtonConfig = {
  id: string;
  enabled: boolean;
  text: string;
  action: CustomButtonAction;
  url: string | null;
};

// ---- Aba Modo IA
export type AiModeConfig = {
  name: string;
  personality: string;
  model: string;
  autoRetryEnabled: boolean;
};

// ---- Raiz
export type FunnelConfig = {
  version: 1;
  bots: FunnelBotsConfig;
  welcome: WelcomeConfig;
  plans: PlanConfig[];
  upsellPlans: PlanConfig[];
  upsell: UpsellConfig;
  downsell: DownsellConfig;
  orderBump: OrderBumpConfig;
  packs: PacksConfig;
  payment: PaymentConfig;
  subscription: SubscriptionConfig;
  ranking: RankingConfig;
  buttons: CustomButtonConfig[];
  aiMode: AiModeConfig;
};

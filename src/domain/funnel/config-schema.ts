import { z } from "zod";
import type { FunnelConfig, OfferSequenceConfig } from "./config-types";

const cents = z.number().int().min(0);

export const MediaAssetSchema = z.object({
  id: z.string(),
  type: z.enum(["image", "video", "audio", "voice", "video_note", "document"]),
  url: z.string(),
  telegramFileId: z.string().nullable().optional(),
  caption: z.string().nullable().optional(),
});

export const DeliveryConfigSchema = z.object({
  type: z.enum(["telegram_group", "telegram_channel", "external_link", "message", "media"]),
  chatId: z.string().nullable().optional(),
  inviteLink: z.string().nullable().optional(),
  externalUrl: z.string().nullable().optional(),
  message: z.string().nullable().optional(),
  media: z.array(MediaAssetSchema).optional(),
});

const RedirectButtonSchema = z.object({
  id: z.string(),
  text: z.string().max(64),
  url: z.string(),
});

export const FunnelBotsConfigSchema = z.object({
  linkedBotIds: z.array(z.string()).max(5),
  mediaCacheChatId: z.string().nullable(),
  supportUsername: z.string().nullable(),
});

const MiniAppChatMessageSchema = z.object({
  id: z.string(),
  author: z.string(),
  text: z.string(),
  avatarUrl: z.string().nullable().optional(),
});
const MiniAppConfigSchema = z.object({
  enabled: z.boolean(),
  template: z.string().nullable(),
  telegramButtonText: z.string().max(64),
  headerPhoto: MediaAssetSchema.nullable(),
  groupName: z.string().max(120),
  personaName: z.string().max(120),
  fakeMembersCount: z.number().int().min(0),
  fakeOnlineCount: z.number().int().min(0),
  finalButtonText: z.string().max(64),
  lockedFooterMessage: z.string().max(500),
  chatMessages: z.array(MiniAppChatMessageSchema).max(50),
});
export const WelcomeConfigSchema = z.object({
  media: z.array(MediaAssetSchema).max(3),
  message: z.string().max(4096),
  secondaryEnabled: z.boolean(),
  secondaryMessage: z.string().max(4096).nullable(),
  ctaEnabled: z.boolean(),
  ctaText: z.string().max(64),
  redirectButtons: z.array(RedirectButtonSchema).max(3),
  miniApp: MiniAppConfigSchema,
});

const PriceVariationConfigSchema = z.object({
  enabled: z.boolean(),
  amountCents: cents,
  direction: z.enum(["random", "increase", "decrease"]),
});
const OrderBumpOfferConfigSchema = z.object({
  enabled: z.boolean(),
  name: z.string().max(120),
  priceCents: cents,
  description: z.string().max(2048),
  ctaMessage: z.string().max(2048).nullable(),
  acceptButtonText: z.string().max(64),
  refuseButtonText: z.string().max(64),
  media: z.array(MediaAssetSchema).max(3),
  delivery: DeliveryConfigSchema.nullable(),
});
export const PlanConfigSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  priceCents: cents,
  duration: z.enum([
    "single",
    "daily",
    "weekly",
    "monthly",
    "quarterly",
    "semiannual",
    "annual",
    "lifetime",
  ]),
  buttonColor: z.enum(["default", "blue", "green", "red"]),
  deliveryMode: z.enum(["default", "custom"]),
  delivery: DeliveryConfigSchema.nullable(),
  customOrderBump: OrderBumpOfferConfigSchema.nullable(),
  priceVariation: PriceVariationConfigSchema,
});

const OfferSequenceConfigSchema = z.object({
  id: z.string(),
  enabled: z.boolean(),
  media: z.array(MediaAssetSchema).max(3),
  delayMinutes: z.number().int().min(0).max(43200),
  discountType: z.enum(["percentage", "fixed"]),
  discountValue: z.number().int().min(0),
  message: z.string().max(4096),
  planIds: z.array(z.string()),
  acceptButtonText: z.string().max(64),
  refuseButtonText: z.string().max(64),
  hideRefuseButton: z.boolean(),
  delivery: DeliveryConfigSchema.nullable(),
  repeatEveryHours: z.number().int().min(1).nullable(),
  repeatMaxTimes: z.number().int().min(0).max(20),
});
export const UpsellConfigSchema = z.object({
  enabled: z.boolean(),
  defaultDelivery: DeliveryConfigSchema.nullable(),
  sequences: z.array(OfferSequenceConfigSchema).max(20),
});
export const DownsellConfigSchema = z.object({
  enabled: z.boolean(),
  defaultDelivery: DeliveryConfigSchema.nullable(),
  generalSequences: z.array(OfferSequenceConfigSchema).max(20),
  pixGeneratedSequences: z.array(OfferSequenceConfigSchema).max(20),
});

export const OrderBumpConfigSchema = z.object({
  reuseInitialIn: z.object({ upsell: z.boolean(), downsell: z.boolean(), packs: z.boolean() }),
  initial: OrderBumpOfferConfigSchema,
  upsell: OrderBumpOfferConfigSchema,
  downsell: OrderBumpOfferConfigSchema,
  packs: OrderBumpOfferConfigSchema,
});

const PackConfigSchema = z.object({
  id: z.string(),
  enabled: z.boolean(),
  name: z.string().max(120),
  priceCents: cents,
  description: z.string().max(2048),
  media: z.array(MediaAssetSchema).max(3),
  delivery: DeliveryConfigSchema,
  buttonText: z.string().max(64),
});
export const PacksConfigSchema = z.object({
  enabled: z.boolean(),
  items: z.array(PackConfigSchema).max(20),
});

const PaymentGeneratedTemplateSchema = z.object({
  layout: z.enum(["default", "compact", "plan_confirmation", "pix_code_only"]),
  showQrCode: z.boolean(),
  pixCodeSameMessage: z.boolean(),
  textBeforeQrCode: z.string().max(2048),
  textBeforePixCode: z.string().max(2048),
  verifyStatusButtonEnabled: z.boolean(),
  verifyStatusButtonText: z.string().max(64),
  copyCodeButtonEnabled: z.boolean(),
  copyCodeButtonText: z.string().max(64),
  media: z.array(MediaAssetSchema).max(3),
});
const PaymentApprovedTemplateSchema = z.object({
  message: z.string().max(4096),
  media: z.array(MediaAssetSchema).max(3),
  accessButtonEnabled: z.boolean(),
  accessButtonText: z.string().max(64),
});
export const PaymentConfigSchema = z.object({
  generated: PaymentGeneratedTemplateSchema,
  approved: PaymentApprovedTemplateSchema,
});

const REMINDER_DAYS = [14, 7, 5, 3, 2, 1, 0] as const;
export const SubscriptionConfigSchema = z.object({
  renewalSpecificDeliveryEnabled: z.boolean(),
  renewalDelivery: DeliveryConfigSchema.nullable(),
  remindersBeforeExpirationEnabled: z.boolean(),
  reminderDays: z.array(
    z
      .number()
      .int()
      .refine((d) => (REMINDER_DAYS as readonly number[]).includes(d), "dia de lembrete inválido"),
  ),
  reminderMedia: MediaAssetSchema.nullable(),
  reminderMessage: z.string().max(4096),
  expirationDayNotificationsEnabled: z.boolean(),
  expirationDayTimes: z.array(z.string().regex(/^\d{2}:\d{2}$/)),
  expirationMessageEnabled: z.boolean(),
  expirationMedia: MediaAssetSchema.nullable(),
  expirationMessage: z.string().max(4096),
  renewalDiscountEnabled: z.boolean(),
  renewalDiscountPercentage: z.number().int().min(0).max(100),
  expirationActions: z.object({
    kickFromGroup: z.boolean(),
    removeVipStatus: z.boolean(),
    markAsNonVip: z.boolean(),
  }),
});

export const RankingConfigSchema = z.object({
  enabled: z.boolean(),
  title: z.string().max(120),
  criteria: z.enum(["amount_spent", "purchase_count", "subscription_time"]),
  period: z.enum(["daily", "weekly", "monthly", "all_time"]),
  limit: z.union([z.literal(3), z.literal(5), z.literal(10)]),
  messageTemplate: z.string().max(4096),
});

export const CustomButtonConfigSchema = z.object({
  id: z.string(),
  enabled: z.boolean(),
  text: z.string().max(64),
  action: z.enum([
    "show_plans",
    "show_packs",
    "show_ranking",
    "support",
    "external_url",
    "renew_subscription",
    "check_payment_status",
  ]),
  url: z.string().nullable(),
});

export const AiModeConfigSchema = z.object({
  name: z.string().max(60),
  personality: z.string().max(2000),
  model: z.string().max(120),
  autoRetryEnabled: z.boolean(),
});

export const FunnelConfigSchema: z.ZodType<FunnelConfig> = z.object({
  version: z.literal(1),
  bots: FunnelBotsConfigSchema,
  welcome: WelcomeConfigSchema,
  plans: z.array(PlanConfigSchema).max(10),
  upsellPlans: z.array(PlanConfigSchema).max(10),
  upsell: UpsellConfigSchema,
  downsell: DownsellConfigSchema,
  orderBump: OrderBumpConfigSchema,
  packs: PacksConfigSchema,
  payment: PaymentConfigSchema,
  subscription: SubscriptionConfigSchema,
  ranking: RankingConfigSchema,
  buttons: z.array(CustomButtonConfigSchema).max(50),
  aiMode: AiModeConfigSchema,
});

function defaultOrderBumpOffer() {
  return {
    enabled: false,
    name: "",
    priceCents: 0,
    description: "",
    ctaMessage: null,
    acceptButtonText: "Adicionar",
    refuseButtonText: "Não, obrigado",
    media: [],
    delivery: null,
  };
}

export function defaultFunnelConfig(): FunnelConfig {
  return {
    version: 1,
    bots: { linkedBotIds: [], mediaCacheChatId: null, supportUsername: null },
    welcome: {
      media: [],
      message: "Olá {nome}! Bem-vindo. 👋",
      secondaryEnabled: false,
      secondaryMessage: null,
      ctaEnabled: true,
      ctaText: "Ver planos",
      redirectButtons: [],
      miniApp: {
        enabled: false,
        template: null,
        telegramButtonText: "Abrir",
        headerPhoto: null,
        groupName: "",
        personaName: "",
        fakeMembersCount: 0,
        fakeOnlineCount: 0,
        finalButtonText: "Entrar",
        lockedFooterMessage: "",
        chatMessages: [],
      },
    },
    plans: [],
    upsellPlans: [],
    upsell: { enabled: false, defaultDelivery: null, sequences: [] },
    downsell: {
      enabled: false,
      defaultDelivery: null,
      generalSequences: [],
      pixGeneratedSequences: [],
    },
    orderBump: {
      reuseInitialIn: { upsell: false, downsell: false, packs: false },
      initial: defaultOrderBumpOffer(),
      upsell: defaultOrderBumpOffer(),
      downsell: defaultOrderBumpOffer(),
      packs: defaultOrderBumpOffer(),
    },
    packs: { enabled: false, items: [] },
    payment: {
      generated: {
        layout: "default",
        showQrCode: true,
        pixCodeSameMessage: false,
        textBeforeQrCode: "Escaneie o QR Code para pagar:",
        textBeforePixCode: "Ou copie o código PIX:",
        verifyStatusButtonEnabled: true,
        verifyStatusButtonText: "Já paguei",
        copyCodeButtonEnabled: true,
        copyCodeButtonText: "Copiar código",
        media: [],
      },
      approved: {
        message: "Pagamento aprovado! ✅ Seu acesso está liberado.",
        media: [],
        accessButtonEnabled: true,
        accessButtonText: "Acessar",
      },
    },
    subscription: {
      renewalSpecificDeliveryEnabled: false,
      renewalDelivery: null,
      remindersBeforeExpirationEnabled: true,
      reminderDays: [7, 3, 1],
      reminderMedia: null,
      reminderMessage: "Sua assinatura vence em breve. Renove para não perder o acesso.",
      expirationDayNotificationsEnabled: false,
      expirationDayTimes: [],
      expirationMessageEnabled: false,
      expirationMedia: null,
      expirationMessage: "Sua assinatura expirou.",
      renewalDiscountEnabled: false,
      renewalDiscountPercentage: 0,
      expirationActions: { kickFromGroup: false, removeVipStatus: false, markAsNonVip: false },
    },
    ranking: {
      enabled: false,
      title: "Top Assinantes",
      criteria: "amount_spent",
      period: "monthly",
      limit: 5,
      messageTemplate: "🏆 Top Assinantes:\n{ranking}",
    },
    buttons: [],
    aiMode: {
      name: "",
      personality: "",
      model: "qwen/qwen3-coder:free",
      autoRetryEnabled: false,
    },
  };
}

/** Converte issues do Zod em texto legível pro usuário (ex.: "personality: máximo de 2000
 *  caracteres") — nunca devolve o JSON cru de `error.message`, que vira uma mensagem de erro
 *  ilegível na tela ("too_big... path...") quando propagado até o toast do editor de funil. */
function describeZodIssue(issue: z.ZodIssue): string {
  const field = issue.path.join(".") || "config";
  if (issue.code === "too_big" && issue.type === "string") {
    return `${field}: máximo de ${issue.maximum} caracteres`;
  }
  if (issue.code === "too_small" && issue.type === "string") {
    return `${field}: mínimo de ${issue.minimum} caracteres`;
  }
  return `${field}: ${issue.message}`;
}

export function validateFunnelConfig(
  input: unknown,
): { ok: true; data: FunnelConfig } | { ok: false; error: string } {
  const r = FunnelConfigSchema.safeParse(input);
  if (r.success) return { ok: true, data: r.data };
  return { ok: false, error: r.error.issues.map(describeZodIssue).join("; ") };
}

function normalizeSequence(s: Partial<OfferSequenceConfig>): OfferSequenceConfig {
  return {
    repeatEveryHours: null,
    repeatMaxTimes: 0,
    ...s,
  } as OfferSequenceConfig;
}

/**
 * Backfilla campos que não existiam quando a config foi salva (ex.: `upsellPlans`,
 * `repeatEveryHours`/`repeatMaxTimes`), aplicado sempre que uma config é carregada do banco
 * — sem isso, configs antigas quebram a UI ao acessar campo ausente e falham na validação
 * Zod ao salvar (já que os campos novos não são opcionais no schema).
 */
export function normalizeFunnelConfig(raw: unknown): FunnelConfig {
  const r = (raw ?? {}) as Partial<FunnelConfig>;
  const d = defaultFunnelConfig();
  return {
    ...d,
    ...r,
    plans: r.plans ?? d.plans,
    upsellPlans: r.upsellPlans ?? d.upsellPlans,
    upsell: {
      ...d.upsell,
      ...r.upsell,
      sequences: (r.upsell?.sequences ?? d.upsell.sequences).map(normalizeSequence),
    },
    downsell: {
      ...d.downsell,
      ...r.downsell,
      generalSequences: (r.downsell?.generalSequences ?? d.downsell.generalSequences).map(
        normalizeSequence,
      ),
      pixGeneratedSequences: (
        r.downsell?.pixGeneratedSequences ?? d.downsell.pixGeneratedSequences
      ).map(normalizeSequence),
    },
  };
}

import { describe, it, expect } from "vitest";
import {
  FunnelConfigSchema,
  defaultFunnelConfig,
  validateFunnelConfig,
  normalizeFunnelConfig,
  MediaAssetSchema,
} from "./config-schema";

describe("normalizeFunnelConfig (compatibilidade com configs antigas salvas no banco)", () => {
  it("backfilla upsellPlans ausente (config salva antes do campo existir)", () => {
    const old = defaultFunnelConfig();
    // simula config antiga do banco: sem a chave upsellPlans
    delete (old as Partial<typeof old>).upsellPlans;
    const normalized = normalizeFunnelConfig(old);
    expect(normalized.upsellPlans).toEqual([]);
    expect(FunnelConfigSchema.safeParse(normalized).success).toBe(true);
  });
  it("backfilla repeatEveryHours/repeatMaxTimes ausentes numa sequência antiga", () => {
    const old = defaultFunnelConfig();
    old.downsell.generalSequences = [
      {
        id: "s1",
        enabled: true,
        media: [],
        delayMinutes: 5,
        discountType: "percentage",
        discountValue: 0,
        message: "x",
        planIds: [],
        acceptButtonText: "a",
        refuseButtonText: "b",
        hideRefuseButton: false,
        delivery: null,
      } as unknown as (typeof old.downsell.generalSequences)[number],
    ];
    const normalized = normalizeFunnelConfig(old);
    expect(normalized.downsell.generalSequences[0].repeatEveryHours).toBeNull();
    expect(normalized.downsell.generalSequences[0].repeatMaxTimes).toBe(0);
    expect(FunnelConfigSchema.safeParse(normalized).success).toBe(true);
  });
  it("não altera uma config já completa", () => {
    const cfg = defaultFunnelConfig();
    cfg.upsellPlans = [
      {
        id: "u1",
        name: "VIP",
        priceCents: 1000,
        duration: "monthly",
        buttonColor: "default",
        deliveryMode: "default",
        delivery: null,
        customOrderBump: null,
        priceVariation: { enabled: false, amountCents: 0, direction: "random" },
      },
    ];
    expect(normalizeFunnelConfig(cfg).upsellPlans).toEqual(cfg.upsellPlans);
  });
});

describe("FunnelConfig schema", () => {
  it("defaultFunnelConfig() é válido", () => {
    expect(FunnelConfigSchema.safeParse(defaultFunnelConfig()).success).toBe(true);
  });
  it("rejeita mais de 5 bots vinculados", () => {
    const cfg = defaultFunnelConfig();
    cfg.bots.linkedBotIds = ["a", "b", "c", "d", "e", "f"];
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
  });
  it("rejeita mais de 10 planos", () => {
    const cfg = defaultFunnelConfig();
    cfg.plans = Array.from({ length: 11 }, (_, i) => ({
      id: `p${i}`,
      name: "X",
      priceCents: 1000,
      duration: "monthly" as const,
      buttonColor: "default" as const,
      deliveryMode: "default" as const,
      delivery: null,
      customOrderBump: null,
      priceVariation: { enabled: false, amountCents: 0, direction: "random" as const },
    }));
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
  });
  it("plano com preço negativo é inválido", () => {
    const cfg = defaultFunnelConfig();
    cfg.plans = [
      {
        id: "p",
        name: "X",
        priceCents: -1,
        duration: "monthly",
        buttonColor: "default",
        deliveryMode: "default",
        delivery: null,
        customOrderBump: null,
        priceVariation: { enabled: false, amountCents: 0, direction: "random" },
      },
    ];
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
  });
  it("reminderDays só aceita valores permitidos", () => {
    const cfg = defaultFunnelConfig();
    cfg.subscription.reminderDays = [7, 99];
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
  });
  it("validateFunnelConfig retorna ok=false com erro legível p/ input inválido", () => {
    const r = validateFunnelConfig({ version: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      // Nunca o JSON cru do Zod (ex.: '[{"code":"too_big",...}]') — precisa ser texto legível.
      expect(r.error).not.toMatch(/^\[?\{"code"/);
    }
  });
  it("validateFunnelConfig traduz too_big de string pra mensagem legível (ex.: personality > 2000)", () => {
    const cfg = { ...defaultFunnelConfig(), aiMode: { ...defaultFunnelConfig().aiMode, personality: "x".repeat(2001) } };
    const r = validateFunnelConfig(cfg);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toBe("aiMode.personality: máximo de 2000 caracteres");
    }
  });
  it("defaultFunnelConfig() inclui upsellPlans vazio e válido", () => {
    const cfg = defaultFunnelConfig();
    expect(cfg.upsellPlans).toEqual([]);
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(true);
  });
  it("rejeita mais de 10 upsellPlans", () => {
    const cfg = defaultFunnelConfig();
    cfg.upsellPlans = Array.from({ length: 11 }, (_, i) => ({
      id: `up${i}`,
      name: "X",
      priceCents: 1000,
      duration: "monthly" as const,
      buttonColor: "default" as const,
      deliveryMode: "default" as const,
      delivery: null,
      customOrderBump: null,
      priceVariation: { enabled: false, amountCents: 0, direction: "random" as const },
    }));
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
  });
  it("rejeita repeatEveryHours invalido (<=0) quando setado", () => {
    const cfg = defaultFunnelConfig();
    cfg.downsell.generalSequences = [
      {
        id: "s1",
        enabled: true,
        media: [],
        delayMinutes: 5,
        discountType: "percentage",
        discountValue: 0,
        message: "x",
        planIds: [],
        acceptButtonText: "a",
        refuseButtonText: "b",
        hideRefuseButton: false,
        delivery: null,
        repeatEveryHours: 0,
        repeatMaxTimes: 3,
      },
    ];
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
  });
  it("aceita repeatEveryHours null com repeatMaxTimes 0 (default, sem repeticao)", () => {
    const cfg = defaultFunnelConfig();
    cfg.downsell.generalSequences = [
      {
        id: "s1",
        enabled: true,
        media: [],
        delayMinutes: 5,
        discountType: "percentage",
        discountValue: 0,
        message: "x",
        planIds: [],
        acceptButtonText: "a",
        refuseButtonText: "b",
        hideRefuseButton: false,
        delivery: null,
        repeatEveryHours: null,
        repeatMaxTimes: 0,
      },
    ];
    expect(FunnelConfigSchema.safeParse(cfg).success).toBe(true);
  });
  it("MediaAssetSchema aceita os 6 tipos de mídia", () => {
    const types = ["image", "video", "audio", "voice", "video_note", "document"] as const;
    for (const type of types) {
      const r = MediaAssetSchema.safeParse({ id: "m1", type, url: "https://x.com/a" });
      expect(r.success).toBe(true);
    }
  });
});

describe("AiModeConfig", () => {
  it("default nasce desligado, com modelo grátis recomendado", () => {
    const cfg = defaultFunnelConfig();
    expect(cfg.aiMode).toEqual({
      name: '', personality: '', model: 'qwen/qwen3-coder:free', autoRetryEnabled: false,
    });
  });

  it("normalizeFunnelConfig preserva default de aiMode para config antiga sem essa chave", () => {
    const antiga = { ...defaultFunnelConfig() } as Record<string, unknown>;
    delete antiga.aiMode;
    const normalizado = normalizeFunnelConfig(antiga);
    expect(normalizado.aiMode.model).toBe('qwen/qwen3-coder:free');
  });

  it("validateFunnelConfig aceita aiMode customizado", () => {
    const cfg = { ...defaultFunnelConfig(), aiMode: { name: 'Bia', personality: 'simpática', model: 'deepseek/deepseek-v4-flash', autoRetryEnabled: true } };
    const r = validateFunnelConfig(cfg);
    expect(r.ok).toBe(true);
  });
});

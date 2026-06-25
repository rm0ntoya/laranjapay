import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, telegramContacts, funnelJobs, funnelSubscriptions } from "@/db/schema";
import { encryptSecret } from "@/lib/crypto/secret-box";
import { createMockTelegram } from "@/lib/telegram/mock";
import { criarFunnel } from "./funnel.service";
import { atualizarConfig } from "./funnel-config.service";
import { defaultFunnelConfig } from "@/domain/funnel/config-schema";
import { durationToMs, criarOuRenovar, processarExpiracao } from "./funnel-subscription.service";

const DAY = 86_400_000;
const contactTelegramUserId = "1";

const sharedMock = createMockTelegram();
vi.mock("@/lib/telegram/client", () => ({ telegramFor: () => sharedMock }));

let userId: string;
let funnelId: string;
let botId: string;
let contactId: string;

beforeAll(async () => {
  await ensureMigrated();
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 4).toString("base64");
  process.env.TELEGRAM_FAKE = "1";
});

beforeEach(async () => {
  await truncateAll();
  sharedMock.kicked.length = 0;
  sharedMock.sent.length = 0;
  sharedMock.kickMember = async (chatId: string, telegramUserId: string) => {
    sharedMock.kicked.push({ chatId, telegramUserId });
  };
  const { user } = await createUser();
  userId = user.id;
  funnelId = (await criarFunnel(testDb, { userId, name: "F" })).id;
  const [b] = await testDb
    .insert(telegramBots)
    .values({
      userId,
      name: "B",
      tokenEncrypted: encryptSecret("1:TOK"),
      tokenMask: "****0",
      webhookSecret: "s",
    })
    .returning();
  botId = b.id;
  const [c] = await testDb
    .insert(telegramContacts)
    .values({ userId, botId, telegramUserId: contactTelegramUserId, chatId: "1" })
    .returning();
  contactId = c.id;
  const cfg = defaultFunnelConfig();
  cfg.subscription.remindersBeforeExpirationEnabled = true;
  cfg.subscription.reminderDays = [3, 1];
  await atualizarConfig(testDb, userId, funnelId, cfg);
});

describe("durationToMs", () => {
  it("monthly ≈ 30 dias em ms", () => {
    expect(durationToMs("monthly")).toBe(30 * DAY);
  });
  it("lifetime e single → null (não recorrente)", () => {
    expect(durationToMs("lifetime")).toBeNull();
    expect(durationToMs("single")).toBeNull();
  });
  it("demais períodos", () => {
    expect(durationToMs("daily")).toBe(DAY);
    expect(durationToMs("weekly")).toBe(7 * DAY);
    expect(durationToMs("quarterly")).toBe(90 * DAY);
    expect(durationToMs("semiannual")).toBe(180 * DAY);
    expect(durationToMs("annual")).toBe(365 * DAY);
  });
});

describe("criarOuRenovar", () => {
  it("monthly: cria assinatura com currentPeriodEnd ≈ now+30d e agenda lembretes + expiração", async () => {
    const before = Date.now();
    const sub = await criarOuRenovar(testDb, {
      userId,
      funnelId,
      contactId,
      planId: "p1",
      duration: "monthly",
    });
    expect(sub).not.toBeNull();
    expect(sub!.status).toBe("active");
    const end = new Date(sub!.currentPeriodEnd).getTime();
    expect(end).toBeGreaterThanOrEqual(before + 30 * DAY - 5000);
    expect(end).toBeLessThanOrEqual(Date.now() + 30 * DAY + 5000);

    const jobs = await testDb.select().from(funnelJobs).where(eq(funnelJobs.contactId, contactId));
    const reminders = jobs.filter((j) => j.kind === "subscription_reminder");
    const expirations = jobs.filter((j) => j.kind === "expiration_action");
    expect(reminders).toHaveLength(2); // reminderDays [3, 1]
    expect(expirations).toHaveLength(1);
    expect((expirations[0].payloadJson as { subscriptionId: string }).subscriptionId).toBe(sub!.id);
  });

  it("renovação empilha sobre o tempo restante (não reseta a partir de now)", async () => {
    const sub1 = await criarOuRenovar(testDb, {
      userId,
      funnelId,
      contactId,
      planId: "p1",
      duration: "monthly",
    });
    const end1 = new Date(sub1!.currentPeriodEnd).getTime();
    const sub2 = await criarOuRenovar(testDb, {
      userId,
      funnelId,
      contactId,
      planId: "p1",
      duration: "monthly",
    });
    expect(sub2!.id).toBe(sub1!.id); // mesma assinatura, estendida
    const end2 = new Date(sub2!.currentPeriodEnd).getTime();
    expect(end2).toBeGreaterThanOrEqual(end1 + 30 * DAY - 5000); // empilhou +30d sobre o fim anterior
  });

  it("lifetime: retorna null e não cria nada", async () => {
    const sub = await criarOuRenovar(testDb, {
      userId,
      funnelId,
      contactId,
      planId: "p1",
      duration: "lifetime",
    });
    expect(sub).toBeNull();
    const subs = await testDb
      .select()
      .from(funnelSubscriptions)
      .where(eq(funnelSubscriptions.contactId, contactId));
    expect(subs).toHaveLength(0);
    const jobs = await testDb.select().from(funnelJobs).where(eq(funnelJobs.contactId, contactId));
    expect(jobs).toHaveLength(0);
  });
});

describe("processarExpiracao", () => {
  it("processarExpiracao chama kickMember quando kickFromGroup habilitado e plano tem grupo configurado", async () => {
    const cfg = defaultFunnelConfig();
    cfg.plans = [
      {
        id: "p1",
        name: "VIP 7 dias",
        priceCents: 4990,
        duration: "weekly",
        buttonColor: "default",
        deliveryMode: "custom",
        delivery: { type: "telegram_group", chatId: "-100777" },
        customOrderBump: null,
        priceVariation: { enabled: false, amountCents: 0, direction: "random" },
      },
    ];
    cfg.subscription.expirationActions = {
      kickFromGroup: true,
      removeVipStatus: false,
      markAsNonVip: false,
    };
    await atualizarConfig(testDb, userId, funnelId, cfg);

    const sub = await criarOuRenovar(testDb, {
      userId,
      funnelId,
      contactId,
      planId: "p1",
      duration: "weekly",
    });
    await processarExpiracao(testDb, sub!.id);

    expect(sharedMock.kicked).toEqual([{ chatId: "-100777", telegramUserId: contactTelegramUserId }]);
  });

  it("processarExpiracao nao quebra se kickMember falhar (best-effort)", async () => {
    const cfg = defaultFunnelConfig();
    cfg.plans = [
      {
        id: "p1",
        name: "VIP",
        priceCents: 4990,
        duration: "weekly",
        buttonColor: "default",
        deliveryMode: "custom",
        delivery: { type: "telegram_group", chatId: "-100777" },
        customOrderBump: null,
        priceVariation: { enabled: false, amountCents: 0, direction: "random" },
      },
    ];
    cfg.subscription.expirationActions = {
      kickFromGroup: true,
      removeVipStatus: false,
      markAsNonVip: false,
    };
    await atualizarConfig(testDb, userId, funnelId, cfg);
    sharedMock.kickMember = async () => {
      throw new Error("sem permissao");
    };

    const sub = await criarOuRenovar(testDb, {
      userId,
      funnelId,
      contactId,
      planId: "p1",
      duration: "weekly",
    });
    await expect(processarExpiracao(testDb, sub!.id)).resolves.not.toThrow();
  });
});

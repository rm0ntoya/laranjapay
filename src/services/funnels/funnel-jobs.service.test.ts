// src/services/funnels/funnel-jobs.service.test.ts
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  telegramBots,
  telegramContacts,
  funnelJobs,
  funnelSubscriptions,
  funnelEvents,
  funnels,
} from "@/db/schema";
import { encryptSecret } from "@/lib/crypto/secret-box";
import { createMockTelegram } from "@/lib/telegram/mock";
import { atualizarConfig } from "./funnel-config.service";
import { defaultFunnelConfig } from "@/domain/funnel/config-schema";
import { criarFunnel, setAiModeEnabled, setAiApiKey } from "./funnel.service";
import { scheduleJob, cancelJobs, processDueJobs } from "./funnel-jobs.service";
import * as openrouter from "@/lib/openrouter/client";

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
  sharedMock.sent.length = 0;
  sharedMock.photos.length = 0;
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
      status: "active",
    })
    .returning();
  botId = b.id;
  const [c] = await testDb
    .insert(telegramContacts)
    .values({ userId, botId, telegramUserId: "1", chatId: "1" })
    .returning();
  contactId = c.id;
});

describe("funnel-jobs.service", () => {
  it("processa um downsell_general já vencido marcando-o done", async () => {
    const past = new Date(Date.now() - 60_000);
    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "downsell_general",
      scheduledAt: past,
    });

    const r = await processDueJobs(testDb);
    expect(r.processed).toBeGreaterThanOrEqual(1);

    const [row] = await testDb.select().from(funnelJobs).where(eq(funnelJobs.contactId, contactId));
    expect(row.status).toBe("done");
  });

  it("cancelJobs cancela pendentes do contato para os kinds dados", async () => {
    const future = new Date(Date.now() + 600_000);
    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "upsell",
      scheduledAt: future,
    });
    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "downsell_general",
      scheduledAt: future,
    });
    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "subscription_reminder",
      scheduledAt: future,
    });

    const count = await cancelJobs(testDb, { contactId, kinds: ["upsell", "downsell_general"] });
    expect(count).toBe(2);

    const rows = await testDb.select().from(funnelJobs).where(eq(funnelJobs.contactId, contactId));
    const cancelled = rows.filter((r) => r.status === "cancelled");
    const stillPending = rows.filter((r) => r.status === "pending");
    expect(cancelled).toHaveLength(2);
    expect(stillPending).toHaveLength(1);
    expect(stillPending[0].kind).toBe("subscription_reminder");
  });

  it("claim atômico: job já done não é reprocessado", async () => {
    const past = new Date(Date.now() - 60_000);
    const job = await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "upsell",
      scheduledAt: past,
    });
    await testDb.update(funnelJobs).set({ status: "done" }).where(eq(funnelJobs.id, job.id));

    const r = await processDueJobs(testDb);
    expect(r.processed).toBe(0);

    const [row] = await testDb.select().from(funnelJobs).where(eq(funnelJobs.id, job.id));
    expect(row.status).toBe("done");
  });

  it("expiration_action vencido chama processarExpiracao e marca a assinatura expired", async () => {
    const [sub] = await testDb
      .insert(funnelSubscriptions)
      .values({
        userId,
        funnelId,
        contactId,
        planId: "p1",
        status: "active",
        currentPeriodEnd: new Date(Date.now() - 60_000),
      })
      .returning();
    const job = await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "expiration_action",
      scheduledAt: new Date(Date.now() - 60_000),
      payload: { subscriptionId: sub.id },
    });

    await processDueJobs(testDb);

    const [updatedSub] = await testDb
      .select()
      .from(funnelSubscriptions)
      .where(eq(funnelSubscriptions.id, sub.id));
    expect(updatedSub.status).toBe("expired");
    const [jobRow] = await testDb.select().from(funnelJobs).where(eq(funnelJobs.id, job.id));
    expect(jobRow.status).toBe("done");
  });

  it("subscription_reminder vencido envia a mensagem e loga subscription.reminder_sent", async () => {
    const cfg = defaultFunnelConfig();
    cfg.subscription.remindersBeforeExpirationEnabled = true;
    cfg.subscription.reminderDays = [3];
    cfg.subscription.reminderMessage = "Sua assinatura vence em {dias} dias, {nome}!";
    await atualizarConfig(testDb, userId, funnelId, cfg);

    const [sub] = await testDb
      .insert(funnelSubscriptions)
      .values({
        userId,
        funnelId,
        contactId,
        planId: "p1",
        status: "active",
        currentPeriodEnd: new Date(Date.now() + 3 * 86_400_000),
      })
      .returning();
    const job = await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "subscription_reminder",
      scheduledAt: new Date(Date.now() - 60_000),
      payload: { subscriptionId: sub.id, day: 3 },
    });

    await processDueJobs(testDb);

    expect(sharedMock.sent.some((m) => m.text.includes("vence em 3 dias"))).toBe(true);
    const events = await testDb
      .select()
      .from(funnelEvents)
      .where(eq(funnelEvents.type, "subscription.reminder_sent"));
    expect(events).toHaveLength(1);
    const [jobRow] = await testDb.select().from(funnelJobs).where(eq(funnelJobs.id, job.id));
    expect(jobRow.status).toBe("done");
  });

  it("downsell_general com repeatEveryHours reagenda se o contato ainda nao comprou", async () => {
    const cfg = defaultFunnelConfig();
    cfg.downsell.generalSequences = [
      {
        id: "seq1",
        enabled: true,
        media: [],
        delayMinutes: 0,
        discountType: "percentage",
        discountValue: 0,
        message: "Volte!",
        planIds: [],
        acceptButtonText: "Sim",
        refuseButtonText: "Não",
        hideRefuseButton: false,
        delivery: null,
        repeatEveryHours: 6,
        repeatMaxTimes: 3,
      },
    ];
    await atualizarConfig(testDb, userId, funnelId, cfg);

    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "downsell_general",
      scheduledAt: new Date(Date.now() - 1000),
      payload: { sequenceId: "seq1", repeatCount: 0 },
    });

    const { processed } = await processDueJobs(testDb);
    expect(processed).toBe(1);

    const pending = await testDb
      .select()
      .from(funnelJobs)
      .where(
        and(
          eq(funnelJobs.contactId, contactId),
          eq(funnelJobs.kind, "downsell_general"),
          eq(funnelJobs.status, "pending"),
        ),
      );
    expect(pending.length).toBe(1);
    expect((pending[0].payloadJson as { repeatCount?: number }).repeatCount).toBe(1);
  });

  it("downsell_general NAO reagenda se repeatCount ja atingiu repeatMaxTimes", async () => {
    const cfg = defaultFunnelConfig();
    cfg.downsell.generalSequences = [
      {
        id: "seq1",
        enabled: true,
        media: [],
        delayMinutes: 0,
        discountType: "percentage",
        discountValue: 0,
        message: "Volte!",
        planIds: [],
        acceptButtonText: "Sim",
        refuseButtonText: "Não",
        hideRefuseButton: false,
        delivery: null,
        repeatEveryHours: 6,
        repeatMaxTimes: 2,
      },
    ];
    await atualizarConfig(testDb, userId, funnelId, cfg);

    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "downsell_general",
      scheduledAt: new Date(Date.now() - 1000),
      payload: { sequenceId: "seq1", repeatCount: 2 },
    });

    await processDueJobs(testDb);

    const pending = await testDb
      .select()
      .from(funnelJobs)
      .where(
        and(
          eq(funnelJobs.contactId, contactId),
          eq(funnelJobs.kind, "downsell_general"),
          eq(funnelJobs.status, "pending"),
        ),
      );
    expect(pending.length).toBe(0);
  });

  it("downsell com Modo IA ativo gera o texto via IA, mantendo o mesmo agendamento", async () => {
    const cfg = defaultFunnelConfig();
    cfg.downsell.generalSequences = [
      {
        id: "seq1",
        enabled: true,
        media: [],
        delayMinutes: 0,
        discountType: "percentage",
        discountValue: 0,
        message: "Volte! (template fixo)",
        planIds: [],
        acceptButtonText: "Sim",
        refuseButtonText: "Não",
        hideRefuseButton: false,
        delivery: null,
        repeatEveryHours: null,
        repeatMaxTimes: 0,
      },
    ];
    await atualizarConfig(testDb, userId, funnelId, cfg);
    await setAiApiKey(testDb, userId, funnelId, "sk-or-fake-key");
    await setAiModeEnabled(testDb, userId, funnelId, true);

    const spy = vi
      .spyOn(openrouter, "chatCompletion")
      .mockResolvedValue({ text: "Ei, ainda dá tempo de garantir seu plano!", toolCalls: [] });

    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "downsell_general",
      scheduledAt: new Date(Date.now() - 1000),
      payload: { sequenceId: "seq1" },
    });

    const r = await processDueJobs(testDb);
    expect(r.processed).toBe(1);

    expect(spy).toHaveBeenCalled();
    expect(
      sharedMock.sent.some((m) => m.text === "Ei, ainda dá tempo de garantir seu plano!"),
    ).toBe(true);
    expect(sharedMock.sent.some((m) => m.text === "Volte! (template fixo)")).toBe(false);
  });

  it("downsell com Modo IA ativo cai no fallback se getFunnelAiApiKey (decrypt da chave) falhar", async () => {
    const cfg = defaultFunnelConfig();
    cfg.downsell.generalSequences = [
      {
        id: "seq1",
        enabled: true,
        media: [],
        delayMinutes: 0,
        discountType: "percentage",
        discountValue: 0,
        message: "Volte! (template fixo)",
        planIds: [],
        acceptButtonText: "Sim",
        refuseButtonText: "Não",
        hideRefuseButton: false,
        delivery: null,
        repeatEveryHours: null,
        repeatMaxTimes: 0,
      },
    ];
    await atualizarConfig(testDb, userId, funnelId, cfg);
    await setAiApiKey(testDb, userId, funnelId, "sk-or-fake-key");
    await setAiModeEnabled(testDb, userId, funnelId, true);

    // Simula ciphertext corrompido (ex.: TOKEN_ENC_KEY rotacionada sem re-encriptar,
    // ou dado truncado/malformado no banco) — decryptSecret real vai jogar
    // "Unsupported state or unable to authenticate data" dentro de getFunnelAiApiKey.
    await testDb
      .update(funnels)
      .set({ aiApiKeyEncrypted: "v1.AAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAA.AAAA" })
      .where(eq(funnels.id, funnelId));

    // spyOn em módulo já espionado por um teste anterior não reseta o histórico de
    // chamadas — limpa explicitamente para essa asserção refletir só este teste.
    const chatSpy = vi.spyOn(openrouter, "chatCompletion");
    chatSpy.mockClear();

    await scheduleJob(testDb, {
      userId,
      funnelId,
      botId,
      contactId,
      kind: "downsell_general",
      scheduledAt: new Date(Date.now() - 1000),
      payload: { sequenceId: "seq1" },
    });

    const r = await processDueJobs(testDb);
    expect(r.processed).toBe(1);

    expect(chatSpy).not.toHaveBeenCalled();
    expect(sharedMock.sent.some((m) => m.text === "Volte! (template fixo)")).toBe(true);
  });
});

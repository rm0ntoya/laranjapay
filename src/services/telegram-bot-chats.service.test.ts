import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots, telegramBotChats } from "@/db/schema";
import { createMockTelegram } from "@/lib/telegram/mock";
import { upsertBotChat, listarChatsDoBot, atualizarChatsDoBot } from "./telegram-bot-chats.service";

let userId: string;
let botId: string;
beforeAll(async () => {
  await ensureMigrated();
});
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser();
  userId = user.id;
  const [b] = await testDb
    .insert(telegramBots)
    .values({ userId, name: "B", tokenEncrypted: "x", tokenMask: "****0", webhookSecret: "s" })
    .returning();
  botId = b.id;
});

describe("telegram-bot-chats.service", () => {
  it("upsertBotChat insere um chat novo e atualiza na segunda chamada (mesmo par botId+chatId)", async () => {
    await upsertBotChat(testDb, botId, {
      chat: { id: -100123, title: "Grupo VIP", type: "supergroup" },
      new_chat_member: { status: "administrator", can_invite_users: true, can_restrict_members: true },
    });
    let rows = await testDb.select().from(telegramBotChats).where(eq(telegramBotChats.botId, botId));
    expect(rows.length).toBe(1);
    expect(rows[0].status).toBe("administrator");

    await upsertBotChat(testDb, botId, {
      chat: { id: -100123, title: "Grupo VIP", type: "supergroup" },
      new_chat_member: { status: "left" },
    });
    rows = await testDb.select().from(telegramBotChats).where(eq(telegramBotChats.botId, botId));
    expect(rows.length).toBe(1); // upsert, não duplica
    expect(rows[0].status).toBe("left");
  });

  it("listarChatsDoBot retorna os chats do bot, valida ownership", async () => {
    await upsertBotChat(testDb, botId, {
      chat: { id: -100123, title: "Grupo VIP", type: "supergroup" },
      new_chat_member: { status: "administrator" },
    });
    const lista = await listarChatsDoBot(testDb, userId, botId);
    expect(lista.length).toBe(1);
    const { user: other } = await createUser();
    await expect(listarChatsDoBot(testDb, other.id, botId)).rejects.toThrow();
  });

  it("atualizarChatsDoBot reconsulta status via getChatMember pros chats conhecidos", async () => {
    await upsertBotChat(testDb, botId, {
      chat: { id: -100123, title: "Grupo VIP", type: "supergroup" },
      new_chat_member: { status: "member" },
    });
    const tg = createMockTelegram();
    await atualizarChatsDoBot(testDb, tg, userId, botId);
    const lista = await listarChatsDoBot(testDb, userId, botId);
    expect(lista[0].status).toBe("administrator"); // mock.getChatMember sempre retorna 'administrator'
  });
});

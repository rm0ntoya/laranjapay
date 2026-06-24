import { describe, it, expect } from "vitest";
import { createMockTelegram } from "@/lib/telegram/mock";
import { sendMessageExecutor } from "./send-message";
import type { ExecutionContext } from "./index";

function ctx(tg = createMockTelegram()): ExecutionContext {
  return {
    db: {} as never,
    tg,
    botId: "b",
    userId: "u",
    flowId: "f",
    executionId: "e",
    contactId: "c",
    chatId: "100",
    variables: { telegram: { first_name: "Ana" } },
  };
}

describe("sendMessageExecutor", () => {
  it("envia texto resolvido e avança", async () => {
    const tg = createMockTelegram();
    const out = await sendMessageExecutor.execute(ctx(tg), {
      text: "Oi {{telegram.first_name}}",
      buttons: [{ label: "Comprar", value: "buy" }],
    });
    expect(tg.sent[0].text).toBe("Oi Ana");
    expect(tg.sent[0].buttons?.[0].value).toBe("buy");
    expect(out).toEqual({ kind: "advance", handle: "next" });
  });
});

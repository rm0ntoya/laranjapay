import { describe, it, expect } from "vitest";
import { createMockTelegram } from "@/lib/telegram/mock";
import { deliverAccessExecutor } from "./deliver-access";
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
    chatId: "3",
    variables: { telegram: { first_name: "Ana" } },
  };
}

describe("deliverAccessExecutor", () => {
  it("envia link fixo e encerra", async () => {
    const tg = createMockTelegram();
    const out = await deliverAccessExecutor.execute(ctx(tg), {
      deliveryType: "fixed_link",
      link: "https://t.me/+abc",
    });
    expect(tg.sent[0].text).toContain("https://t.me/+abc");
    expect(out).toEqual({ kind: "end" });
  });
});

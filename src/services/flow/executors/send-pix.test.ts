import { describe, it, expect } from "vitest";
import { createMockTelegram } from "@/lib/telegram/mock";
import { sendPixExecutor } from "./send-pix";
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
    chatId: "9",
    variables: {
      telegram: { first_name: "Ana" },
      payment: { amount_formatted: "49,90", pix_copy_paste: "PIX-COPIA-COLA" },
    },
  };
}

describe("sendPixExecutor", () => {
  it("envia copia-e-cola com botão Já paguei e avança", async () => {
    const tg = createMockTelegram();
    const out = await sendPixExecutor.execute(ctx(tg), {
      caption: "PIX de R$ {{payment.amount_formatted}}",
      paidButtonLabel: "Já paguei",
    });
    expect(tg.sent[0].text).toContain("PIX-COPIA-COLA");
    expect(tg.sent[0].text).toContain("49,90");
    expect(tg.sent[0].buttons?.[0]).toEqual({ label: "Já paguei", value: "paid_check" });
    expect(out).toEqual({ kind: "advance", handle: "next" });
  });
});

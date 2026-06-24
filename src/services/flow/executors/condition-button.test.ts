import { describe, it, expect } from "vitest";
import { createMockTelegram } from "@/lib/telegram/mock";
import { conditionButtonExecutor } from "./condition-button";
import type { ExecutionContext } from "./index";

const base: ExecutionContext = {
  db: {} as never,
  tg: createMockTelegram(),
  botId: "b",
  userId: "u",
  flowId: "f",
  executionId: "e",
  contactId: "c",
  chatId: "1",
  variables: {},
};

describe("conditionButtonExecutor", () => {
  it("espera quando não há callback", async () => {
    const out = await conditionButtonExecutor.execute(base, {});
    expect(out).toEqual({ kind: "wait", waitingFor: "button", until: null });
  });
  it("avança pelo handle do botão clicado", async () => {
    const out = await conditionButtonExecutor.execute(
      { ...base, inbound: { kind: "callback_query", callbackData: "buy", text: null } },
      {},
    );
    expect(out).toEqual({ kind: "advance", handle: "button_buy" });
  });
});

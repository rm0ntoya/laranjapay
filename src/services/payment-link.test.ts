import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  criarLink,
  listarLinks,
  getLinkById,
  pausarLink,
  ativarLink,
  getCheckoutView,
} from "./payment-link";

describe("payment-link service (CRUD + view)", () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it("cria link fixed e gera slug", async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, {
      userId: user.id,
      title: "Doação",
      priceMode: "fixed",
      amountCents: 5000,
    });
    expect(l.slug).toMatch(/^[0-9a-zA-Z]{12}$/);
    expect(l.amountCents).toBe(5000);
  });

  it("rejeita cor inválida", async () => {
    const { user } = await createUser({});
    await expect(
      criarLink(testDb, {
        userId: user.id,
        title: "x",
        priceMode: "fixed",
        amountCents: 100,
        primaryColor: "red",
      }),
    ).rejects.toThrow();
  });

  it("rejeita fixed sem amount", async () => {
    const { user } = await createUser({});
    await expect(
      criarLink(testDb, { userId: user.id, title: "x", priceMode: "fixed" }),
    ).rejects.toThrow();
  });

  it("listar só do dono", async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({});
    await criarLink(testDb, { userId: a.id, title: "A", priceMode: "fixed", amountCents: 500 });
    expect(await listarLinks(testDb, b.id)).toHaveLength(0);
  });

  it("pausar/ativar", async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, {
      userId: user.id,
      title: "A",
      priceMode: "fixed",
      amountCents: 500,
    });
    await pausarLink(testDb, { userId: user.id, id: l.id });
    expect((await getLinkById(testDb, { userId: user.id, id: l.id }))!.status).toBe("paused");
    await ativarLink(testDb, { userId: user.id, id: l.id });
    expect((await getLinkById(testDb, { userId: user.id, id: l.id }))!.status).toBe("active");
  });

  it("getCheckoutView retorna dados públicos e flags", async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, {
      userId: user.id,
      title: "Produto X",
      priceMode: "fixed",
      amountCents: 5000,
    });
    const v = await getCheckoutView(testDb, l.slug);
    expect(v).not.toBeNull();
    expect(v!.title).toBe("Produto X");
    expect(v!.priceMode).toBe("fixed");
    expect(v!.amountCents).toBe(5000);
    expect(v!.expired).toBe(false);
    expect(v!.paused).toBe(false);
    expect(v!.exhausted).toBe(false);
    // não vaza userId
    expect((v as unknown as Record<string, unknown>).userId).toBeUndefined();
  });

  it("getCheckoutView marca expired", async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, {
      userId: user.id,
      title: "X",
      priceMode: "fixed",
      amountCents: 500,
      expiresAt: new Date(Date.now() - 1000),
    });
    expect((await getCheckoutView(testDb, l.slug))!.expired).toBe(true);
  });

  it("getCheckoutView null para slug inexistente", async () => {
    expect(await getCheckoutView(testDb, "naoexiste00")).toBeNull();
  });

  it("cria link com acceptsCard + maxInstallments e expõe no getCheckoutView", async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, {
      userId: user.id,
      title: "Cartão",
      priceMode: "fixed",
      amountCents: 5000,
      acceptsCard: true,
      maxInstallments: 6,
    });
    expect(l.acceptsCard).toBe(true);
    expect(l.maxInstallments).toBe(6);
    const v = await getCheckoutView(testDb, l.slug);
    expect(v!.acceptsCard).toBe(true);
    expect(v!.maxInstallments).toBe(6);
  });

  it("rejeita maxInstallments fora do intervalo 1-12", async () => {
    const { user } = await createUser({});
    await expect(
      criarLink(testDb, {
        userId: user.id,
        title: "Cartão",
        priceMode: "fixed",
        amountCents: 5000,
        acceptsCard: true,
        maxInstallments: 13,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INSTALLMENTS" });
  });

  it('criarLink persiste maxInstallmentsNoInterest e rejeita > maxInstallments', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await criarLink(testDb, {
      userId: user.id, title: 'Cartão', priceMode: 'fixed', amountCents: 10000,
      wallet: 'asaas', acceptsCard: true, maxInstallments: 6, maxInstallmentsNoInterest: 3,
    });
    expect(link.maxInstallmentsNoInterest).toBe(3);

    await expect(criarLink(testDb, {
      userId: user.id, title: 'Cartão', priceMode: 'fixed', amountCents: 10000,
      wallet: 'asaas', acceptsCard: true, maxInstallments: 6, maxInstallmentsNoInterest: 9,
    })).rejects.toMatchObject({ code: 'INVALID_NO_INTEREST' });
  });

  it('previewCardInstallments: até o limite noInterest=true (buyer paga face); acima paga a mais', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await criarLink(testDb, {
      userId: user.id, title: 'Cartão', priceMode: 'fixed', amountCents: 10000,
      wallet: 'asaas', acceptsCard: true, maxInstallments: 12, maxInstallmentsNoInterest: 3,
    });
    const { previewCardInstallments } = await import('@/services/payment-link');
    const rows = await previewCardInstallments(testDb, { slug: link.slug });
    expect(rows).toHaveLength(12);
    const p1 = rows.find(r => r.installments === 1)!;
    expect(p1.noInterest).toBe(true);
    expect(p1.buyerTotalCents).toBe(10000); // absorve → comprador paga face
    const p9 = rows.find(r => r.installments === 9)!;
    expect(p9.noInterest).toBe(false);
    expect(p9.buyerTotalCents).toBeGreaterThan(10000); // repassa → comprador paga a mais
    expect(p9.perInstallmentCents).toBe(Math.round(p9.buyerTotalCents / 9));
  });
});

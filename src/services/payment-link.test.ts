import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { eq, sql } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { paymentLinks } from "@/db/schema";
import {
  criarLink,
  atualizarLink,
  listarLinks,
  getLinkById,
  pausarLink,
  ativarLink,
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
    const { link: l } = await criarLink(testDb, {
      userId: user.id,
      title: "Doação",
      planos: [{ name: null, priceMode: "fixed", amountCents: 5000, deliveryType: "none" }],
    });
    expect(l.slug).toMatch(/^[0-9a-zA-Z]{12}$/);
  });

  it("cria link com 1 plano default (preço único) quando só 1 plano é passado", async () => {
    const { user } = await createUser({});
    const { link, planos } = await criarLink(testDb, {
      userId: user.id,
      title: "Consultoria",
      checkoutTemplate: "simples",
      planos: [{ name: null, priceMode: "fixed", amountCents: 15000, deliveryType: "none" }],
    });
    expect(link.slug).toMatch(/^[0-9a-zA-Z]{12}$/);
    expect(planos).toHaveLength(1);
    expect(planos[0].isDefault).toBe(true);
    expect(planos[0].name).toBeNull();
  });

  it("rejeita link Vitrine (creator) com 1 plano só", async () => {
    const { user } = await createUser({});
    await expect(
      criarLink(testDb, {
        userId: user.id,
        title: "Pack",
        checkoutTemplate: "creator",
        planos: [{ name: "Único", priceMode: "fixed", amountCents: 5000, deliveryType: "none" }],
      }),
    ).rejects.toMatchObject({ code: "VITRINE_REQUER_MULTIPLOS_PLANOS" });
  });

  it("cria link Vitrine com 3 planos nomeados, cada um com sua própria entrega", async () => {
    const { user } = await createUser({});
    const { planos } = await criarLink(testDb, {
      userId: user.id,
      title: "Conteúdo",
      checkoutTemplate: "creator",
      planos: [
        { name: "Básico", priceMode: "fixed", amountCents: 2900, deliveryType: "none" },
        {
          name: "Premium",
          priceMode: "fixed",
          amountCents: 5900,
          deliveryType: "email_content",
          deliveryContent: "Link do grupo VIP",
        },
        {
          name: "VIP",
          priceMode: "fixed",
          amountCents: 9900,
          deliveryType: "email_content",
          deliveryContent: "Acesso total + chat",
        },
      ],
    });
    expect(planos).toHaveLength(3);
    expect(planos.find((p) => p.name === "Premium")?.deliveryType).toBe("email_content");
    expect(planos.find((p) => p.name === "Básico")?.deliveryType).toBe("none");
  });

  it("rejeita cor inválida", async () => {
    const { user } = await createUser({});
    await expect(
      criarLink(testDb, {
        userId: user.id,
        title: "x",
        planos: [{ name: null, priceMode: "fixed", amountCents: 100, deliveryType: "none" }],
        primaryColor: "red",
      }),
    ).rejects.toThrow();
  });

  it("rejeita fixed sem amount", async () => {
    const { user } = await createUser({});
    await expect(
      criarLink(testDb, {
        userId: user.id,
        title: "x",
        planos: [{ name: null, priceMode: "fixed", deliveryType: "none" }],
      }),
    ).rejects.toThrow();
  });

  it("listar só do dono", async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({});
    await criarLink(testDb, {
      userId: a.id,
      title: "A",
      planos: [{ name: null, priceMode: "fixed", amountCents: 500, deliveryType: "none" }],
    });
    expect(await listarLinks(testDb, b.id)).toHaveLength(0);
  });

  it("pausar/ativar", async () => {
    const { user } = await createUser({});
    const { link: l } = await criarLink(testDb, {
      userId: user.id,
      title: "A",
      planos: [{ name: null, priceMode: "fixed", amountCents: 500, deliveryType: "none" }],
    });
    await pausarLink(testDb, { userId: user.id, id: l.id });
    expect((await getLinkById(testDb, { userId: user.id, id: l.id }))!.link.status).toBe("paused");
    await ativarLink(testDb, { userId: user.id, id: l.id });
    expect((await getLinkById(testDb, { userId: user.id, id: l.id }))!.link.status).toBe("active");
  });

  it("cria link com acceptsCard + maxInstallments", async () => {
    const { user } = await createUser({});
    const { link: l } = await criarLink(testDb, {
      userId: user.id,
      title: "Cartão",
      planos: [{ name: null, priceMode: "fixed", amountCents: 5000, deliveryType: "none" }],
      acceptsCard: true,
      maxInstallments: 6,
    });
    expect(l.acceptsCard).toBe(true);
    expect(l.maxInstallments).toBe(6);
  });

  it("rejeita maxInstallments fora do intervalo 1-12", async () => {
    const { user } = await createUser({});
    await expect(
      criarLink(testDb, {
        userId: user.id,
        title: "Cartão",
        planos: [{ name: null, priceMode: "fixed", amountCents: 5000, deliveryType: "none" }],
        acceptsCard: true,
        maxInstallments: 13,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INSTALLMENTS" });
  });

  it('criarLink persiste maxInstallmentsNoInterest e rejeita > maxInstallments', async () => {
    const { user } = await createUser({ saldo: 0 });
    const { link } = await criarLink(testDb, {
      userId: user.id, title: 'Cartão',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
      wallet: 'asaas', acceptsCard: true, maxInstallments: 6, maxInstallmentsNoInterest: 3,
    });
    expect(link.maxInstallmentsNoInterest).toBe(3);

    await expect(criarLink(testDb, {
      userId: user.id, title: 'Cartão',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
      wallet: 'asaas', acceptsCard: true, maxInstallments: 6, maxInstallmentsNoInterest: 9,
    })).rejects.toMatchObject({ code: 'INVALID_NO_INTEREST' });
  });

  // ── regressão: migration 0078 (backfill fee_mode='absorb' pré-existente) ───────────────────
  //
  // A migration 0077 setou max_installments_no_interest = 1 (novo default) pra TODOS os links
  // existentes na época, inclusive os que já tinham fee_mode='absorb' — nesses, o vendedor
  // sempre absorvia a taxa, em qualquer parcelamento, no comportamento antigo (estático, não
  // ligado a installmentCount). A lógica de checkout desta feature deriva absorb/pass de
  // `installmentCount <= maxInstallmentsNoInterest` e ignora fee_mode — sem o backfill da
  // migration 0078, esses links passariam a repassar a taxa ao comprador em qualquer
  // parcelamento >= 2x, uma mudança de comportamento silenciosa com impacto financeiro real.
  // A migration 0078 eleva max_installments_no_interest = max_installments pra esses links
  // (fee_mode='absorb' AND accepts_card=true), preservando o "absorve sempre" antigo. Links
  // fee_mode='pass' não são afetados (ficam com o default 1, intenção original do plano).
  it('migration 0078: link pré-existente fee_mode=absorb tem maxInstallmentsNoInterest elevado a maxInstallments (preserva comportamento antigo); fee_mode=pass não é afetado', async () => {
    const { user } = await createUser({ saldo: 0 });

    // Simula o estado pós-0077/pré-0078: link absorb criado ANTES desta feature, já com
    // max_installments_no_interest=1 (o default que a 0077 backfilled).
    const { link: absorbLink } = await criarLink(testDb, {
      userId: user.id, title: 'Cartão Absorb',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
      wallet: 'asaas', acceptsCard: true, maxInstallments: 6, maxInstallmentsNoInterest: 1,
    });
    await testDb.execute(sql`UPDATE payment_links SET fee_mode = 'absorb' WHERE id = ${absorbLink.id}`);

    // Link fee_mode=pass, mesmo cenário — não deve ser tocado pelo backfill.
    const { link: passLink } = await criarLink(testDb, {
      userId: user.id, title: 'Cartão Pass',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
      wallet: 'asaas', acceptsCard: true, maxInstallments: 6, maxInstallmentsNoInterest: 1,
    });
    await testDb.execute(sql`UPDATE payment_links SET fee_mode = 'pass' WHERE id = ${passLink.id}`);

    // Aplica exatamente a lógica de backfill da migration 0078.
    await testDb.execute(sql`
      UPDATE payment_links SET max_installments_no_interest = max_installments
      WHERE accepts_card = true AND fee_mode = 'absorb' AND max_installments_no_interest = 1
    `);

    const [absorbAfter] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, absorbLink.id));
    expect(absorbAfter.maxInstallmentsNoInterest).toBe(6); // preserva "absorve sempre"

    const [passAfter] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, passLink.id));
    expect(passAfter.maxInstallmentsNoInterest).toBe(1); // default original, não afetado
  });

  it('cria link com banner/avatar/prévias/tema/campos do Vitrine', async () => {
    const { user } = await createUser({});
    const { link } = await criarLink(testDb, {
      userId: user.id, title: 'Vitrine', checkoutTemplate: 'creator',
      planos: [
        { name: 'A', priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' },
        { name: 'B', priceMode: 'fixed', amountCents: 2000, deliveryType: 'none' },
      ],
      bannerImageUrl: 'https://i.ibb.co/banner.png',
      avatarImageUrl: 'https://i.ibb.co/avatar.png',
      previewImageUrls: ['https://i.ibb.co/1.png', 'https://i.ibb.co/2.png'],
      checkoutTheme: 'light',
      vitrineDisplayName: 'Loja da Ana',
      vitrineRatingLabel: '4.9 ★',
      vitrineContentLabel: '62 conteúdos',
    });
    expect(link.bannerImageUrl).toBe('https://i.ibb.co/banner.png');
    expect(link.avatarImageUrl).toBe('https://i.ibb.co/avatar.png');
    expect(link.checkoutTheme).toBe('light');
    expect(link.vitrineDisplayName).toBe('Loja da Ana');
    expect(link.vitrineRatingLabel).toBe('4.9 ★');
    expect(link.vitrineContentLabel).toBe('62 conteúdos');
  });

  it('rejeita mais de 6 imagens de prévia', async () => {
    const { user } = await createUser({});
    const seven = Array.from({ length: 7 }, (_, i) => `https://i.ibb.co/${i}.png`);
    await expect(criarLink(testDb, {
      userId: user.id, title: 'X', checkoutTemplate: 'simples',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
      previewImageUrls: seven,
    })).rejects.toMatchObject({ code: 'MUITAS_PREVIAS' });
  });

  it('atualizarLink preserva banner/tema existentes quando não enviados', async () => {
    const { user } = await createUser({});
    const { link } = await criarLink(testDb, {
      userId: user.id, title: 'Y', checkoutTemplate: 'simples',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
      bannerImageUrl: 'https://i.ibb.co/banner.png', checkoutTheme: 'light',
    });
    const { link: updated } = await atualizarLink(testDb, { userId: user.id, id: link.id, title: 'Y renomeado' });
    expect(updated.bannerImageUrl).toBe('https://i.ibb.co/banner.png');
    expect(updated.checkoutTheme).toBe('light');
  });
});

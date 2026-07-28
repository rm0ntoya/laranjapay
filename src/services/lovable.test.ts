import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { lovableAccounts, platformSettings, linkPlans, cobrancas, linkPayments } from '@/db/schema';

describe('schema lovable', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lovable_accounts existe e aceita insert mínimo', async () => {
    const [u] = await testDb.execute(sql`
      INSERT INTO users (email, password_hash, full_name, cpf)
      VALUES ('dono@x.com', 'x', 'Dono', '00000000001') RETURNING id
    `).then((r) => r as unknown as { id: string }[]);

    const [row] = await testDb.insert(lovableAccounts).values({
      userId: u.id, email: 'conta@lovable.com', accessDays: 30,
    }).returning();

    expect(row.source).toBe('manual');
    expect(row.status).toBe('active');
    expect(row.lovableUserId).toBeNull();
    expect(row.accessExpiresAt).toBeNull();
  });

  it('platform_settings tem os defaults de Lovable', async () => {
    const [row] = await testDb.insert(platformSettings).values({ id: 'global' }).returning();
    expect(row.lovableFeeBps).toBe(2000);
    expect(row.lovableExtensionUrl).toBe('');
  });

  it('link_plans aceita delivery_type lovable_account com dias de acesso', async () => {
    // o enum precisa aceitar o valor novo; a coluna precisa existir
    const cols = await testDb.execute(sql`
      SELECT column_name FROM information_schema.columns
       WHERE table_name = 'link_plans' AND column_name = 'lovable_access_days'
    `);
    expect((cols as unknown as unknown[]).length).toBe(1);
    expect(linkPlans.lovableAccessDays).toBeDefined();
  });
});

vi.mock('@/lib/lovable/client', () => ({
  adminCreateUser: vi.fn(),
  adminListUsers: vi.fn(),
  adminPatchUser: vi.fn(),
  adminDeleteUser: vi.fn(),
}));

vi.mock('@/lib/email/send', () => ({ sendLovableCredentialEmail: vi.fn() }));

import * as client from '@/lib/lovable/client';
import { sendLovableCredentialEmail } from '@/lib/email/send';
import {
  gerarSenha, criarConta, listarContas, estenderAcesso, desvincularDispositivo, deletarConta,
  provisionarVenda, reenviarProvisionamento, listarLinksLovable,
} from './lovable';
import { DomainError, NotFoundError } from '@/lib/errors';

const LOVABLE_ID = '22222222-2222-2222-2222-222222222222';

function fakeUser(over: Partial<client.LovableUser> = {}): client.LovableUser {
  return {
    id: LOVABLE_ID, email: 'conta@lovable.com', name: 'Conta', isActive: true,
    accessExpiresAt: null, deviceId: null, boundAt: null, lastSeenAt: null, ...over,
  };
}

let cpfSeq = 0;

/** Cria um usuário LaranjaPay e devolve o id. Cada chamada usa um CPF novo (coluna
 *  única) — não dá pra fixar um CPF fixo, os testes criam vários donos por caso. */
async function criarDono(email = 'dono@x.com'): Promise<string> {
  const cpf = String(++cpfSeq).padStart(11, '0');
  const rows = await testDb.execute(sql`
    INSERT INTO users (email, password_hash, full_name, cpf)
    VALUES (${email}, 'x', 'Dono', ${cpf}) RETURNING id
  `);
  return (rows as unknown as { id: string }[])[0].id;
}

describe('services/lovable — contas manuais', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.resetAllMocks(); });

  it('gerarSenha devolve senha de pelo menos 12 caracteres, diferente a cada chamada', () => {
    const a = gerarSenha();
    const b = gerarSenha();
    expect(a.length).toBeGreaterThanOrEqual(12);
    expect(a).not.toBe(b);
  });

  it('criarConta chama a Lambda, grava a posse e devolve a senha uma vez', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser({ accessExpiresAt: new Date('2026-09-01') }));

    const { conta, password } = await criarConta(testDb, {
      userId: dono, email: 'conta@lovable.com', name: 'Conta', accessDays: 30,
    });

    expect(client.adminCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'conta@lovable.com', accessDays: 30 }),
    );
    expect(password.length).toBeGreaterThanOrEqual(12);
    expect(conta.source).toBe('manual');
    expect(conta.status).toBe('active');

    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.userId).toBe(dono);
    expect(row.lovableUserId).toBe(LOVABLE_ID);
    // a senha NUNCA é persistida
    expect(JSON.stringify(row)).not.toContain(password);

    // e-mail de credencial (mesmo template da venda) também sai na criação manual
    expect(sendLovableCredentialEmail).toHaveBeenCalledTimes(1);
    const [to, mailArgs] = vi.mocked(sendLovableCredentialEmail).mock.calls[0];
    expect(to).toBe('conta@lovable.com');
    expect(mailArgs.password).toBe(password);
  });

  it('criarConta não falha se o envio do e-mail der erro (a conta já existe)', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    vi.mocked(sendLovableCredentialEmail).mockRejectedValueOnce(new Error('SMTP fora'));

    const { conta, password } = await criarConta(testDb, {
      userId: dono, email: 'c@l.com', accessDays: 30,
    });

    expect(conta.status).toBe('active');
    expect(password.length).toBeGreaterThanOrEqual(12);
    expect(await testDb.select().from(lovableAccounts)).toHaveLength(1);
  });

  it('criarConta usa a senha informada quando ela vem preenchida', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { password } = await criarConta(testDb, {
      userId: dono, email: 'c@l.com', password: 'minhasenha123', accessDays: null,
    });
    expect(password).toBe('minhasenha123');
    expect(vi.mocked(client.adminCreateUser).mock.calls[0][0].password).toBe('minhasenha123');
  });

  it('criarConta recusa senha curta sem chamar a Lambda', async () => {
    const dono = await criarDono();
    await expect(criarConta(testDb, { userId: dono, email: 'c@l.com', password: 'curta', accessDays: null }))
      .rejects.toBeInstanceOf(DomainError);
    expect(client.adminCreateUser).not.toHaveBeenCalled();
  });

  it('criarConta recusa email inválido sem chamar a Lambda', async () => {
    const dono = await criarDono();
    await expect(criarConta(testDb, { userId: dono, email: 'nao-e-email', accessDays: null }))
      .rejects.toBeInstanceOf(DomainError);
    expect(client.adminCreateUser).not.toHaveBeenCalled();
  });

  it('criarConta não grava nada se a Lambda falhar', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockRejectedValue(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));
    await expect(criarConta(testDb, { userId: dono, email: 'c@l.com', accessDays: null })).rejects.toThrow();
    expect(await testDb.select().from(lovableAccounts)).toHaveLength(0);
  });

  it('listarContas enriquece com o estado remoto e some com contas de outro dono', async () => {
    const dono = await criarDono('a@x.com');
    const outro = await criarDono('b@x.com');
    // a Lambda ecoa o e-mail recebido (ela usa citext) — o mock precisa refletir isso,
    // senão as duas contas colidem no mesmo e-mail fixo.
    vi.mocked(client.adminCreateUser).mockImplementation(async (args) => fakeUser({ email: args.email }));
    await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    await criarConta(testDb, { userId: outro, email: 'dele@l.com', accessDays: 30 });

    vi.mocked(client.adminListUsers).mockResolvedValue([
      fakeUser({ deviceId: 'dev_abc', lastSeenAt: new Date('2026-07-20') }),
    ]);

    const { contas, stale } = await listarContas(testDb, dono);
    expect(contas).toHaveLength(1);
    expect(contas[0].email).toBe('minha@l.com');
    expect(contas[0].deviceBound).toBe(true);
    expect(stale).toBe(false);
  });

  it('listarContas marca stale quando a Lambda está fora, sem estourar', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminListUsers).mockRejectedValue(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));

    const { contas, stale } = await listarContas(testDb, dono);
    expect(stale).toBe(true);
    expect(contas).toHaveLength(1);
    expect(contas[0].deviceBound).toBe(false);
  });

  it('estenderAcesso de conta de outro dono dá NotFoundError e não chama a Lambda', async () => {
    const dono = await criarDono('a@x.com');
    const invasor = await criarDono('b@x.com');
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });

    await expect(estenderAcesso(testDb, { userId: invasor, id: conta.id, accessDays: 90 }))
      .rejects.toBeInstanceOf(NotFoundError);
    expect(client.adminPatchUser).not.toHaveBeenCalled();
  });

  it('estenderAcesso com accessDays null pede vitalício', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminPatchUser).mockResolvedValue(fakeUser({ accessExpiresAt: null }));

    const out = await estenderAcesso(testDb, { userId: dono, id: conta.id, accessDays: null });
    expect(client.adminPatchUser).toHaveBeenCalledWith(LOVABLE_ID, { lifetime: true });
    expect(out.accessExpiresAt).toBeNull();
  });

  it('desvincularDispositivo repassa unbindDevice', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminPatchUser).mockResolvedValue(fakeUser({ deviceId: null }));

    const out = await desvincularDispositivo(testDb, { userId: dono, id: conta.id });
    expect(client.adminPatchUser).toHaveBeenCalledWith(LOVABLE_ID, { unbindDevice: true });
    expect(out.deviceBound).toBe(false);
  });

  it('deletarConta apaga na Lambda e marca deleted localmente (some da lista)', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminListUsers).mockResolvedValue([]);

    await deletarConta(testDb, { userId: dono, id: conta.id });

    expect(client.adminDeleteUser).toHaveBeenCalledWith(LOVABLE_ID);
    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.status).toBe('deleted');
    const { contas } = await listarContas(testDb, dono);
    expect(contas).toHaveLength(0);
  });
});

/** Cria link + plano lovable + link_payment pago e devolve o id do link_payment. */
async function criarVendaPaga(vendedorId: string, email: string | null, dias: number | null) {
  const { criarLink } = await import('./payment-link');
  const { link, planos } = await criarLink(testDb, {
    userId: vendedorId, title: 'Lovable 30 dias', emailFieldMode: 'required',
    planos: [{ name: null, priceMode: 'fixed', amountCents: 10_000, deliveryType: 'lovable_account', lovableAccessDays: dias }],
  });
  const [cob] = await testDb.insert(cobrancas).values({
    userId: vendedorId, valorBaseCents: 10_000, taxaCents: 2_000, liquidoCents: 8_000,
    custoGatewayCents: 0, descricao: 'Lovable', status: 'paid',
    expiresAt: new Date(Date.now() + 3_600_000), paymentLinkId: link.id,
  }).returning();
  const [lp] = await testDb.insert(linkPayments).values({
    paymentLinkId: link.id, cobrancaId: cob.id, planId: planos[0].id,
    payerName: 'Comprador', payerEmail: email, grossAmountCents: 10_000, status: 'paid',
  }).returning();
  return lp.id;
}

describe('services/lovable — provisionamento da venda', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.resetAllMocks(); });

  it('cria a conta, grava a posse no vendedor e manda o email com a senha', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser({ email: 'comprador@x.com', accessExpiresAt: new Date('2026-08-27') }));

    await provisionarVenda(testDb, { linkPaymentId: lpId });

    expect(client.adminCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'comprador@x.com', accessDays: 30 }),
    );
    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.userId).toBe(vendedor);          // dono = VENDEDOR, não o comprador
    expect(row.source).toBe('sale');
    expect(row.status).toBe('active');
    expect(row.linkPaymentId).toBe(lpId);

    const [to, args] = vi.mocked(sendLovableCredentialEmail).mock.calls[0];
    expect(to).toBe('comprador@x.com');
    expect(args.password.length).toBeGreaterThanOrEqual(12);
  });

  it('é idempotente: chamar duas vezes não cria segunda conta nem segundo email', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());

    await provisionarVenda(testDb, { linkPaymentId: lpId });
    await provisionarVenda(testDb, { linkPaymentId: lpId });

    expect(await testDb.select().from(lovableAccounts)).toHaveLength(1);
    expect(client.adminCreateUser).toHaveBeenCalledTimes(1);
    expect(sendLovableCredentialEmail).toHaveBeenCalledTimes(1);
  });

  it('Lambda fora do ar grava failed sem lançar (o pagamento já foi creditado)', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockRejectedValue(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));

    await expect(provisionarVenda(testDb, { linkPaymentId: lpId })).resolves.toBeUndefined();

    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.status).toBe('failed');
    expect(row.lovableUserId).toBeNull();
    expect(row.failureReason).toContain('LOVABLE_UNAVAILABLE');
    expect(sendLovableCredentialEmail).not.toHaveBeenCalled();
  });

  it('sem email do pagador não provisiona e registra o motivo', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, null, 30);

    await provisionarVenda(testDb, { linkPaymentId: lpId });

    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.status).toBe('failed');
    expect(row.failureReason).toContain('sem e-mail');
    expect(client.adminCreateUser).not.toHaveBeenCalled();
  });

  it('cria a conta na Lambda mas falha o email: fica failed com lovableUserId preenchido, e reenviarProvisionamento recupera (delete+recreate)', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser({ email: 'comprador@x.com', accessExpiresAt: new Date('2026-08-27') }));
    vi.mocked(sendLovableCredentialEmail).mockRejectedValueOnce(new Error('SMTP fora do ar'));

    await provisionarVenda(testDb, { linkPaymentId: lpId });

    const [row] = await testDb.select().from(lovableAccounts);
    // a conta EXISTE de verdade na Lambda (create funcionou) — só o email falhou.
    expect(row.status).toBe('failed');
    expect(row.lovableUserId).toBe(LOVABLE_ID);
    expect(row.failureReason).toContain('email');
    expect(await testDb.select().from(lovableAccounts)).toHaveLength(1); // nunca virou 2 linhas

    // reenviarProvisionamento detecta que já existe lovableUserId: apaga e recria.
    vi.mocked(client.adminDeleteUser).mockResolvedValue(undefined);
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser({ id: '33333333-3333-3333-3333-333333333333', email: 'comprador@x.com' }));
    vi.mocked(sendLovableCredentialEmail).mockResolvedValue(undefined as unknown as void);

    const conta = await reenviarProvisionamento(testDb, { userId: vendedor, id: row.id });

    expect(client.adminDeleteUser).toHaveBeenCalledWith(LOVABLE_ID);
    expect(client.adminCreateUser).toHaveBeenCalledTimes(2); // 1x no provisionamento, 1x no reenvio
    expect(conta.status).toBe('active');
    const [recuperado] = await testDb.select().from(lovableAccounts);
    expect(recuperado.status).toBe('active');
    expect(recuperado.lovableUserId).toBe('33333333-3333-3333-3333-333333333333');
  });

  it('reenviarProvisionamento recupera uma linha failed', async () => {
    const vendedor = await criarDono();
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockRejectedValueOnce(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));
    await provisionarVenda(testDb, { linkPaymentId: lpId });
    const [falha] = await testDb.select().from(lovableAccounts);

    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser({ email: 'comprador@x.com' }));
    const conta = await reenviarProvisionamento(testDb, { userId: vendedor, id: falha.id });

    expect(conta.status).toBe('active');
    expect(sendLovableCredentialEmail).toHaveBeenCalledTimes(1);
    expect(await testDb.select().from(lovableAccounts)).toHaveLength(1);
  });

  it('reenviar de conta de outro dono dá NotFoundError', async () => {
    const vendedor = await criarDono('a@x.com');
    const invasor = await criarDono('b@x.com');
    const lpId = await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    vi.mocked(client.adminCreateUser).mockRejectedValue(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));
    await provisionarVenda(testDb, { linkPaymentId: lpId });
    const [falha] = await testDb.select().from(lovableAccounts);

    await expect(reenviarProvisionamento(testDb, { userId: invasor, id: falha.id }))
      .rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('services/lovable — listarLinksLovable', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.resetAllMocks(); });

  it('listarLinksLovable traz só os links de revenda do dono, com vendas e líquido', async () => {
    const vendedor = await criarDono('a@x.com');
    const outro = await criarDono('b@x.com');
    await criarVendaPaga(vendedor, 'comprador@x.com', 30);
    await criarVendaPaga(outro, 'comprador2@x.com', 30);

    const { criarLink } = await import('./payment-link');
    await criarLink(testDb, {
      userId: vendedor, title: 'Produto comum',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 5_000, deliveryType: 'none' }],
    });

    const links = await listarLinksLovable(testDb, vendedor);
    expect(links).toHaveLength(1);
    expect(links[0].accessDays).toBe(30);
    expect(links[0].vendas).toBe(1);
    expect(links[0].recebidoCents).toBe(8_000);
  });
});

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { users, accountSetupTokens, apiApps } from '@/db/schema';
import { createPartnerAccount, validateSetupToken, completeAccountSetup } from './partner-accounts';
import { login } from '@/services/auth';

// CPF válido de teste (dígitos verificadores corretos)
const CPF_OK = '52998224725';

// createApp (chamado por createPartnerAccount) exige APP_ENCRYPTION_KEY no ambiente
// para cifrar a signingKey — mesmo padrão de src/services/api-apps.test.ts.
const ENC_KEY = 'a'.repeat(64); // 32 bytes hex

describe('createPartnerAccount', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  async function setupPartner() {
    const { user } = await createUser({});
    await testDb.update(users).set({ partnerEnabled: true }).where(eq(users.id, user.id));
    return user;
  }

  it('cria conta com kyc pending, app com credenciais e token de setup', async () => {
    const partner = await setupPartner();
    const r = await createPartnerAccount(testDb, {
      partnerUserId: partner.id, email: 'novo@ex.com', cpf: CPF_OK, fullName: 'Novo Cliente',
    });
    expect(r.app.clientId).toBeTruthy();
    expect(r.app.clientSecret).toBeTruthy();
    const [u] = await testDb.select().from(users).where(eq(users.id, r.userId));
    expect(u.kycStatus).toBe('pending');
    expect(u.createdByPartnerId).toBe(partner.id);
    expect(u.emailVerified).toBe(false);
    const toks = await testDb.select().from(accountSetupTokens).where(eq(accountSetupTokens.userId, r.userId));
    expect(toks).toHaveLength(1);
    const apps = await testDb.select().from(apiApps).where(eq(apiApps.userId, r.userId));
    expect(apps).toHaveLength(1);
  });

  it('rejeita email/cpf duplicado', async () => {
    const partner = await setupPartner();
    await createPartnerAccount(testDb, { partnerUserId: partner.id, email: 'dup@ex.com', cpf: CPF_OK, fullName: 'A' });
    await expect(createPartnerAccount(testDb, { partnerUserId: partner.id, email: 'dup@ex.com', cpf: CPF_OK, fullName: 'B' }))
      .rejects.toThrow();
  });

  it('conta criada não loga com senha nenhuma antes do setup', async () => {
    const partner = await setupPartner();
    const r = await createPartnerAccount(testDb, { partnerUserId: partner.id, email: 'x@ex.com', cpf: CPF_OK, fullName: 'X' });
    expect(await login(testDb, r.email, '')).toBeNull();
    expect(await login(testDb, r.email, 'qualquercoisa123')).toBeNull();
  });

  it('rejeita quando a conta parceira não está habilitada', async () => {
    const { user: notPartner } = await createUser({});
    await expect(createPartnerAccount(testDb, {
      partnerUserId: notPartner.id, email: 'y@ex.com', cpf: CPF_OK, fullName: 'Y',
    })).rejects.toThrow();
  });

  it('rejeita CPF inválido', async () => {
    const partner = await setupPartner();
    await expect(createPartnerAccount(testDb, {
      partnerUserId: partner.id, email: 'z@ex.com', cpf: '11111111111', fullName: 'Z',
    })).rejects.toThrow();
  });
});

describe('setup token', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('fluxo completo: valida token, define senha, loga, token vira single-use', async () => {
    const { user: partner } = await createUser({});
    await testDb.update(users).set({ partnerEnabled: true }).where(eq(users.id, partner.id));
    const r = await createPartnerAccount(testDb, { partnerUserId: partner.id, email: 's@ex.com', cpf: CPF_OK, fullName: 'S' });
    // createPartnerAccount retorna o token em claro só em teste via campo interno? NÃO —
    // buscar o token pelo lado do teste é impossível (só hash). Solução: createPartnerAccount
    // retorna também `setupToken` (string em claro) — o endpoint HTTP NUNCA o repassa na
    // resposta; só o email o usa. O teste usa o retorno direto.
    const info = await validateSetupToken(testDb, r.setupToken);
    expect(info.userId).toBe(r.userId);
    await completeAccountSetup(testDb, r.setupToken, 'senhaForte123');
    expect(await login(testDb, 's@ex.com', 'senhaForte123')).not.toBeNull();
    const [u] = await testDb.select().from(users).where(eq(users.id, r.userId));
    expect(u.emailVerified).toBe(true);
    // single-use:
    await expect(validateSetupToken(testDb, r.setupToken)).rejects.toThrow();
  });

  it('token inválido/expirado rejeita', async () => {
    await expect(validateSetupToken(testDb, 'deadbeef'.repeat(8))).rejects.toThrow('link inválido ou expirado');
  });

  it('completeAccountSetup rejeita senha curta', async () => {
    const { user: partner } = await createUser({});
    await testDb.update(users).set({ partnerEnabled: true }).where(eq(users.id, partner.id));
    const r = await createPartnerAccount(testDb, { partnerUserId: partner.id, email: 'p@ex.com', cpf: CPF_OK, fullName: 'P' });
    await expect(completeAccountSetup(testDb, r.setupToken, '1234567')).rejects.toThrow();
  });

  it('duas chamadas concorrentes com o mesmo token: só uma tem sucesso (single-use atômico)', async () => {
    const { user: partner } = await createUser({});
    await testDb.update(users).set({ partnerEnabled: true }).where(eq(users.id, partner.id));
    const r = await createPartnerAccount(testDb, { partnerUserId: partner.id, email: 'concorrente@ex.com', cpf: CPF_OK, fullName: 'C' });

    const results = await Promise.allSettled([
      completeAccountSetup(testDb, r.setupToken, 'senhaForte123'),
      completeAccountSetup(testDb, r.setupToken, 'outraSenha456'),
    ]);

    const fulfilled = results.filter((res) => res.status === 'fulfilled');
    const rejected = results.filter((res) => res.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({ code: 'INVALID_SETUP_TOKEN' });
  });
});

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { DomainError } from '@/lib/errors';
import {
  createApp,
  listApps,
  getApp,
  updateApp,
  toggleApp,
  rollCredentials,
  issueToken,
  consumeNonce,
  cleanupOldNonces,
} from './api-apps';
import { apiNonces } from '@/db/schema';

const ENC_KEY = 'a'.repeat(64); // 32 bytes hex

function withEncKey<T>(fn: () => T): T {
  process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  try {
    return fn();
  } finally {
    // leave set for subsequent awaits in async callers
  }
}

beforeAll(async () => {
  await ensureMigrated();
  process.env.APP_ENCRYPTION_KEY = ENC_KEY;
});
beforeEach(async () => { await truncateAll(); });

describe('createApp', () => {
  it('creates an app and returns plaintext credentials', async () => {
    const { user } = await createUser();
    const result = await createApp(testDb, {
      userId: user.id,
      name: 'My App',
      scopes: ['pix.receive', 'balance.read'],
    });

    expect(result.app.name).toBe('My App');
    expect(result.app.scopes).toEqual(['pix.receive', 'balance.read']);
    expect(result.clientSecret).toHaveLength(64);
    expect(result.signingKey).toHaveLength(64);
    // Stored hash must not be the raw secret
    expect(result.app.secretHash).not.toBe(result.clientSecret);
  });

  it('rejects empty name', async () => {
    const { user } = await createUser();
    await expect(createApp(testDb, { userId: user.id, name: '  ', scopes: [] }))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('rejects invalid scopes', async () => {
    const { user } = await createUser();
    await expect(createApp(testDb, { userId: user.id, name: 'X', scopes: ['bogus'] }))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('stores webhookUrl and ipWhitelist', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, {
      userId: user.id,
      name: 'Hook App',
      scopes: ['pix.receive'],
      webhookUrl: 'https://example.com/hook',
      ipWhitelist: ['1.2.3.4'],
    });
    expect(app.webhookUrl).toBe('https://example.com/hook');
    expect(app.ipWhitelist).toEqual(['1.2.3.4']);
  });
});

describe('listApps', () => {
  it('returns empty for a new user', async () => {
    const { user } = await createUser();
    expect(await listApps(testDb, user.id)).toEqual([]);
  });

  it('scopes apps per user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    await createApp(testDb, { userId: u1.id, name: 'U1 App', scopes: [] });

    expect(await listApps(testDb, u2.id)).toEqual([]);
    expect(await listApps(testDb, u1.id)).toHaveLength(1);
  });
});

describe('getApp', () => {
  it('returns null for unknown app', async () => {
    const { user } = await createUser();
    const result = await getApp(testDb, '00000000-0000-0000-0000-000000000000', user.id);
    expect(result).toBeNull();
  });

  it('returns null when app belongs to another user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    const { app } = await createApp(testDb, { userId: u1.id, name: 'App', scopes: [] });

    expect(await getApp(testDb, app.id, u2.id)).toBeNull();
  });

  it('returns the app for the correct owner', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'My App', scopes: ['balance.read'] });

    const fetched = await getApp(testDb, app.id, user.id);
    expect(fetched?.id).toBe(app.id);
  });
});

describe('updateApp', () => {
  it('updates name', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'Old', scopes: [] });
    const updated = await updateApp(testDb, app.id, user.id, { name: 'New' });
    expect(updated.name).toBe('New');
  });

  it('rejects invalid scopes on update', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    await expect(updateApp(testDb, app.id, user.id, { scopes: ['hack'] }))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('throws NOT_FOUND when app belongs to another user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    const { app } = await createApp(testDb, { userId: u1.id, name: 'App', scopes: [] });
    await expect(updateApp(testDb, app.id, u2.id, { name: 'Hack' }))
      .rejects.toBeInstanceOf(DomainError);
  });
});

describe('toggleApp', () => {
  it('toggles active status', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    expect(app.active).toBe(true);

    const toggled = await toggleApp(testDb, app.id, user.id);
    expect(toggled.active).toBe(false);

    const toggledBack = await toggleApp(testDb, app.id, user.id);
    expect(toggledBack.active).toBe(true);
  });

  it('throws NOT_FOUND for unknown app', async () => {
    const { user } = await createUser();
    await expect(toggleApp(testDb, '00000000-0000-0000-0000-000000000000', user.id))
      .rejects.toBeInstanceOf(DomainError);
  });
});

describe('rollCredentials', () => {
  it('returns new credentials and stores updated hash', async () => {
    const { user } = await createUser();
    const { app: original, clientSecret: oldSecret } = await createApp(testDb, {
      userId: user.id,
      name: 'App',
      scopes: [],
    });

    const { clientSecret: newSecret, signingKey: newKey } = await rollCredentials(testDb, original.id, user.id);

    expect(newSecret).toHaveLength(64);
    expect(newKey).toHaveLength(64);
    expect(newSecret).not.toBe(oldSecret);
  });

  it('throws NOT_FOUND when app belongs to another user', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    const { app } = await createApp(testDb, { userId: u1.id, name: 'App', scopes: [] });
    await expect(rollCredentials(testDb, app.id, u2.id))
      .rejects.toBeInstanceOf(DomainError);
  });
});

describe('issueToken', () => {
  it('issues a token with valid credentials', async () => {
    const { user } = await createUser();
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });

    const result = await issueToken(testDb, app.clientId, clientSecret);
    expect(result.accessToken).toHaveLength(64);
    expect(result.expiresIn).toBe(3600);
  });

  it('rejects wrong clientSecret', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });

    await expect(issueToken(testDb, app.clientId, 'wrongsecret'))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('rejects unknown clientId', async () => {
    await expect(issueToken(testDb, 'nonexistent', 'whatever'))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('rejects when app is inactive', async () => {
    const { user } = await createUser();
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    await toggleApp(testDb, app.id, user.id);

    await expect(issueToken(testDb, app.clientId, clientSecret))
      .rejects.toBeInstanceOf(DomainError);
  });
});

describe('consumeNonce', () => {
  it('returns true on first use and false on replay', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });

    const first = await consumeNonce(testDb, 'nonce-abc', app.id);
    expect(first).toBe(true);

    const replay = await consumeNonce(testDb, 'nonce-abc', app.id);
    expect(replay).toBe(false);
  });
});

describe('cleanupOldNonces', () => {
  it('deletes nonces older than 10 minutes using lt (not eq)', async () => {
    const { user } = await createUser();
    const { app } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });

    // Insert a nonce with a past timestamp
    await testDb.insert(apiNonces).values({
      nonce: 'old-nonce',
      appId: app.id,
      createdAt: new Date(Date.now() - 15 * 60 * 1000),
    });
    await testDb.insert(apiNonces).values({
      nonce: 'recent-nonce',
      appId: app.id,
      createdAt: new Date(),
    });

    await cleanupOldNonces(testDb);

    // recent nonce should still be consumable (i.e., present)
    const recentStillPresent = await consumeNonce(testDb, 'recent-nonce', app.id);
    expect(recentStillPresent).toBe(false); // already in DB, conflict → false = still exists

    // old nonce was deleted, so inserting it again should succeed
    const oldDeleted = await consumeNonce(testDb, 'old-nonce', app.id);
    expect(oldDeleted).toBe(true); // was deleted, so re-insert succeeds
  });
});

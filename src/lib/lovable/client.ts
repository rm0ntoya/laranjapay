import { DomainError } from '@/lib/errors';

/** Client HTTP da API administrativa da Lambda `lovable-auth`.
 *
 *  SERVER-ONLY: lê LOVABLE_ADMIN_SECRET do ambiente. Nunca importe este módulo em
 *  código alcançável pelo bundle do cliente — o acesso passa sempre por
 *  `src/lib/api/lovable.functions.ts`.
 *
 *  Este arquivo NÃO tem regra de negócio: não checa posse, não gera senha, não
 *  grava nada. Só traduz HTTP em tipos e erros. As regras vivem em
 *  `src/services/lovable.ts`. */

const TIMEOUT_MS = 15_000;

export interface LovableUser {
  id: string;
  email: string;
  name: string | null;
  isActive: boolean;
  /** null = acesso vitalício */
  accessExpiresAt: Date | null;
  /** null = conta órfã: ninguém logou ainda, o próximo dispositivo assume o vínculo */
  deviceId: string | null;
  boundAt: Date | null;
  lastSeenAt: Date | null;
}

export interface AdminCreateArgs {
  email: string;
  name?: string | null;
  password: string;
  /** null = vitalício */
  accessDays: number | null;
}

export interface AdminPatch {
  accessDays?: number | null;
  lifetime?: true;
  isActive?: boolean;
  unbindDevice?: true;
}

interface RawUser {
  id: string;
  email: string;
  name: string | null;
  is_active: boolean;
  access_expires_at: string | null;
  device_id: string | null;
  bound_at: string | null;
  last_seen_at: string | null;
}

function toDate(v: string | null): Date | null {
  return v ? new Date(v) : null;
}

function mapUser(r: RawUser): LovableUser {
  return {
    id: r.id,
    email: r.email,
    name: r.name,
    isActive: r.is_active,
    accessExpiresAt: toDate(r.access_expires_at),
    deviceId: r.device_id,
    boundAt: toDate(r.bound_at),
    lastSeenAt: toDate(r.last_seen_at),
  };
}

function unavailable(detail: string): DomainError {
  return new DomainError(`serviço Lovable indisponível (${detail})`, 'LOVABLE_UNAVAILABLE');
}

async function call(path: string, init: { method: string; body?: unknown }): Promise<unknown> {
  const base = process.env.LOVABLE_API_BASE;
  const secret = process.env.LOVABLE_ADMIN_SECRET;
  if (!base || !secret) throw unavailable('não configurado');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: init.method,
      headers: { 'Content-Type': 'application/json', 'x-admin-secret': secret },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
  } catch {
    throw unavailable('rede');
  } finally {
    clearTimeout(timer);
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.ok) return data;

  if (res.status === 409) throw new DomainError('este e-mail já tem conta Lovable', 'LOVABLE_EMAIL_TAKEN');
  if (res.status === 404) throw new DomainError('conta Lovable não encontrada', 'LOVABLE_NOT_FOUND');
  if (res.status === 400) throw new DomainError(data.error ?? 'requisição inválida', 'LOVABLE_BAD_REQUEST');
  throw unavailable(`HTTP ${res.status}`);
}

export async function adminCreateUser(args: AdminCreateArgs): Promise<LovableUser> {
  const data = (await call('/api/admin/users', {
    method: 'POST',
    body: {
      email: args.email,
      name: args.name ?? null,
      password: args.password,
      access_days: args.accessDays,
    },
  })) as { user: RawUser };
  return mapUser(data.user);
}

export async function adminListUsers(ids: string[]): Promise<LovableUser[]> {
  if (ids.length === 0) return [];
  const data = (await call(`/api/admin/users?ids=${encodeURIComponent(ids.join(','))}`, {
    method: 'GET',
  })) as { users: RawUser[] };
  return data.users.map(mapUser);
}

export async function adminPatchUser(id: string, patch: AdminPatch): Promise<LovableUser> {
  const body: Record<string, unknown> = {};
  if (patch.unbindDevice) body.unbind_device = true;
  else if (patch.lifetime) body.lifetime = true;
  else if (patch.accessDays !== undefined) body.access_days = patch.accessDays;
  else if (patch.isActive !== undefined) body.is_active = patch.isActive;

  const data = (await call(`/api/admin/users/${id}`, { method: 'PATCH', body })) as { user: RawUser };
  return mapUser(data.user);
}

export async function adminDeleteUser(id: string): Promise<void> {
  await call(`/api/admin/users/${id}`, { method: 'DELETE' });
}

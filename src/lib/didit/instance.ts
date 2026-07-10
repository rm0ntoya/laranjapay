import { db } from '@/db/client';
import { createDiditClient, type DiditClient } from './client';
import { getCredential } from '@/services/provider-credentials';

const CACHE_TTL_MS = 60_000;
let cache: { value: DiditClient; expiresAt: number } | null = null;

async function buildDidit(): Promise<DiditClient> {
  const apiKey = await getCredential(db, 'didit', 'API_KEY');
  return createDiditClient({
    baseUrl: process.env.DIDIT_BASE_URL!,
    apiKey: apiKey!,
    workflowId: process.env.DIDIT_WORKFLOW_ID!,
  });
}

export async function getDidit(): Promise<DiditClient> {
  if (cache && cache.expiresAt > Date.now()) return cache.value;
  const value = await buildDidit();
  cache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

function intEnv(name: string, def: number): number {
  const raw = process.env[name];
  if (!raw) return def;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : def;
}

/** Config operacional da chave Pix temporária (spec §7.1, §19). Estático por natureza —
 *  mudar exige redeploy, diferente do toggle liga/desliga (platform_settings, runtime). */
export const TEMP_PIX_KEY_CONFIG = {
  ttlSeconds: intEnv('TEMP_PIX_KEY_TTL_SECONDS', 1200),
  poolTarget: intEnv('TEMP_PIX_KEY_POOL_TARGET', 5),
  poolMax: intEnv('TEMP_PIX_KEY_POOL_MAX', 20),
  createIntervalSeconds: intEnv('TEMP_PIX_KEY_CREATE_INTERVAL_SECONDS', 65),
  activationTimeoutSeconds: intEnv('TEMP_PIX_KEY_ACTIVATION_TIMEOUT_SECONDS', 180),
  deletionTimeoutSeconds: intEnv('TEMP_PIX_KEY_DELETION_TIMEOUT_SECONDS', 600),
  dailyLimitPerUser: intEnv('TEMP_PIX_KEY_DAILY_LIMIT_PER_USER', 10),
};

/** Kill switch de deploy — precisa estar 'true' além do toggle admin (platform_settings). */
export function isTempPixKeyEnvEnabled(): boolean {
  return process.env.TEMP_PIX_KEY_ENABLED === 'true';
}

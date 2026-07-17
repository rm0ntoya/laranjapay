function intEnv(name: string, def: number): number {
  const raw = process.env[name];
  if (!raw) return def;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : def;
}

/** Config operacional da chave Pix temporária via Efí — espelha TEMP_PIX_KEY_CONFIG
 *  (src/config/temporary-pix-key.ts) com os mesmos valores por padrão. Estático por
 *  natureza — mudar exige redeploy, diferente do toggle liga/desliga (platform_settings,
 *  runtime, ver assertEfiPixKeyEnabled em services/platform-settings.ts). */
export const EFI_PIX_KEY_CONFIG = {
  ttlSeconds: intEnv('EFI_PIX_KEY_TTL_SECONDS', 1200),
  poolTarget: intEnv('EFI_PIX_KEY_POOL_TARGET', 5),
  poolMax: intEnv('EFI_PIX_KEY_POOL_MAX', 20),
  createIntervalSeconds: intEnv('EFI_PIX_KEY_CREATE_INTERVAL_SECONDS', 65),
  // Sem efeito prático hoje: o client Efí (createEfiAddressKeys().create()) confirma a
  // criação de forma SÍNCRONA (POST /v2/gn/evp devolve a chave já pronta, sem estado
  // intermediário) — diferente da Asaas, que pode devolver AWAITING_ACTIVATION. Mantido
  // pra paridade de schema/config com TEMP_PIX_KEY_CONFIG e caso a Efí um dia introduza
  // ativação assíncrona (ver comentário em services/efi-pix-key-pool.ts).
  activationTimeoutSeconds: intEnv('EFI_PIX_KEY_ACTIVATION_TIMEOUT_SECONDS', 180),
  deletionTimeoutSeconds: intEnv('EFI_PIX_KEY_DELETION_TIMEOUT_SECONDS', 600),
  dailyLimitPerUser: intEnv('EFI_PIX_KEY_DAILY_LIMIT_PER_USER', 10),
};

/** Kill switch de deploy — precisa estar 'true' além do toggle admin (platform_settings). */
export function isEfiPixKeyEnvEnabled(): boolean {
  return process.env.EFI_PIX_KEY_ENABLED === 'true';
}

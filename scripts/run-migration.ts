/**
 * Aplica UM arquivo de migration no banco apontado por DATABASE_URL e mostra o resultado.
 *
 * Existe porque o deploy da Vercel NÃO roda migrations (ver CLAUDE.md) — coluna/tabela
 * faltando vira 500 em toda query que a toque. As migrations do projeto são escritas de forma
 * idempotente (`CREATE TABLE IF NOT EXISTS`, `INSERT ... ON CONFLICT DO NOTHING`), então
 * reaplicar uma que já rodou é inofensivo.
 *
 * Uso:
 *   DATABASE_URL='postgres://ultracash_admin:<senha>@ultracash-prod.cl8mu4swkkid.sa-east-1.rds.amazonaws.com:5432/neondb?sslmode=require' \
 *     npx tsx scripts/run-migration.ts migrations/0076_card_fee_config.sql
 *
 * Roda tudo numa transação: ou a migration inteira aplica, ou nada aplica.
 */
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

const file = process.argv[2];
const url = process.env.DATABASE_URL;

if (!file) {
  console.error('uso: npx tsx scripts/run-migration.ts <caminho/da/migration.sql>');
  process.exit(1);
}
if (!url) {
  console.error('DATABASE_URL ausente');
  process.exit(1);
}

const sqlText = readFileSync(file, 'utf8');
const sql = postgres(url, { ssl: 'require', max: 1 });

async function main() {
  const host = new URL(url!).host;
  console.log(`banco: ${host}`);
  console.log(`arquivo: ${file} (${sqlText.length} bytes)\n`);

  await sql.begin(async (tx) => {
    await tx.unsafe(sqlText);
  });
  console.log('✅ migration aplicada (ou já estava aplicada — os statements são idempotentes)\n');

  // Verificação específica da 0076: mostra as faixas de taxa de cartão que ficaram valendo.
  if (file.includes('0076')) {
    const tiers = await sql`
      SELECT id, min_installments, max_installments,
             cost_percent_bps, cost_fixed_cents,
             charged_percent_bps, charged_fixed_cents
      FROM card_fee_tiers ORDER BY min_installments
    `;
    console.log('card_fee_tiers:');
    for (const t of tiers) {
      console.log(
        `  ${String(t.id).padEnd(8)} ${t.min_installments}-${t.max_installments}x` +
        `  custo ${(t.cost_percent_bps / 100).toFixed(2)}% + R$${(t.cost_fixed_cents / 100).toFixed(2)}` +
        `  cobrado ${(t.charged_percent_bps / 100).toFixed(2)}% + R$${(t.charged_fixed_cents / 100).toFixed(2)}`,
      );
    }
    const [s] = await sql`SELECT * FROM card_settings WHERE id = 'global'`;
    console.log('\ncard_settings:', s ?? '(sem linha — código cai nos defaults)');
    if (tiers.length !== 4) console.log(`\n⚠️  esperado 4 faixas, encontrado ${tiers.length}`);
  }

  await sql.end();
}

main().catch(async (e) => {
  console.error('❌ falhou:', e.message ?? e);
  await sql.end();
  process.exit(1);
});

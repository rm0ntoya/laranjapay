/**
 * Setup do painel admin em produção, em um passo:
 *  1) aplica migrations pendentes (inclui a 0008 que adiciona users.role);
 *  2) promove um usuário a admin (role='admin') pelo email OU username.
 *
 * Uso:
 *   DATABASE_URL="postgres://..." ADMIN_LOGIN="seu-email-ou-username" npx tsx scripts/setup-admin.ts
 *
 * Idempotente: rodar de novo é seguro.
 */
import 'dotenv/config';
import postgres from 'postgres';
import { runMigrations } from '../src/db/migrate';

async function main() {
  const url = process.env.DATABASE_URL;
  const login = process.env.ADMIN_LOGIN;
  if (!url) { console.error('DATABASE_URL ausente'); process.exit(1); }
  if (!login) { console.error('ADMIN_LOGIN ausente (email ou username)'); process.exit(1); }

  // 1) migrations (cria a coluna role se ainda não existir)
  await runMigrations(url);
  console.log('migrations aplicadas');

  // 2) promove o usuário
  const sql = postgres(url, { max: 1, ssl: 'require' });
  const rows = await sql`
    update users set role = 'admin'
    where email = ${login} or username = ${login}
    returning id, email, username, role
  `;
  await sql.end();

  if (rows.length === 0) {
    console.error(`nenhum usuário encontrado com email/username = "${login}"`);
    process.exit(1);
  }
  console.log('promovido a admin:', rows[0]);
  console.log('OK — acesse /admin com esse usuário.');
}

main().catch((err) => { console.error('setup-admin falhou:', err); process.exit(1); });

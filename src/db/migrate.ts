import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

export async function runMigrations(url: string) {
  // ssl forçado: Neon exige TLS e o sslmode da URL pode se perder (ex.: quebra de linha no shell).
  const sql = postgres(url, { max: 1, ssl: 'require' });
  const db = drizzle(sql);
  await migrate(db, { migrationsFolder: './migrations' });
  await sql.end();
}

// ESM-safe "run when executed directly" ("type": "module" — sem require.main).
const isDirectRun = process.argv[1] === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL ausente');
    process.exit(1);
  }
  runMigrations(url)
    .then(() => {
      console.log('migrated');
      process.exit(0);
    })
    .catch((err) => {
      console.error('migration falhou:', err);
      process.exit(1);
    });
}

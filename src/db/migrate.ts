import 'dotenv/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

export async function runMigrations(url: string) {
  const sql = postgres(url, { max: 1 });
  const db = drizzle(sql);
  await migrate(db, { migrationsFolder: './migrations' });
  await sql.end();
}

if (require.main === module) {
  const url = process.env.DATABASE_URL!;
  runMigrations(url).then(() => {
    console.log('migrated');
    process.exit(0);
  });
}

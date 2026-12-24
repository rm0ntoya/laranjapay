// Script one-off: cria usuário de teste no banco LOCAL de dev (.env.local),
// já aprovado (kyc/email), pra testar o painel sem passar pelo onboarding
// inteiro. NUNCA rodar contra prod (usa DATABASE_URL do .env.local).
import { config } from 'dotenv';
config({ path: '.env.local' });

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import * as schema from '../src/db/schema';
import { signup } from '../src/services/auth';

const EMAIL = 'teste@laranja.site';
const PASSWORD = 'Lrj9#vK2mQ7wZx4p';
const CPF = '529.982.247-25'; // CPF sintético válido (dígito verificador ok), sem dono real
const USERNAME = 'teste_dev';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL não definida (.env.local)');

  const sql = postgres(url, { max: 1 });
  const db = drizzle(sql, { schema });

  const [existing] = await db.select().from(schema.users).where(eq(schema.users.email, EMAIL));
  if (existing) {
    await db.update(schema.users)
      .set({ kycStatus: 'approved', emailVerified: true, status: 'active' })
      .where(eq(schema.users.id, existing.id));
    console.log('Usuário já existia — reaprovado.');
  } else {
    const user = await signup(db as never, {
      email: EMAIL,
      cpf: CPF,
      password: PASSWORD,
      username: USERNAME,
      fullName: 'Usuário de Teste',
    });
    await db.update(schema.users)
      .set({ kycStatus: 'approved', emailVerified: true, status: 'active' })
      .where(eq(schema.users.id, user.id));
    console.log('Usuário criado e aprovado.');
  }

  console.log('---');
  console.log('Email:', EMAIL);
  console.log('Senha:', PASSWORD);
  console.log('---');
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

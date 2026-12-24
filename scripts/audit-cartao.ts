/**
 * Auditoria das cobranças de CARTÃO (card_cobrancas) — descobre de onde veio cada venda
 * no cartão e por que ela não apareceu no extrato/transações.
 *
 * Uso:
 *   DATABASE_URL='postgres://ultracash_admin:<senha>@ultracash-prod.cl8mu4swkkid.sa-east-1.rds.amazonaws.com:5432/neondb?sslmode=require' \
 *     npx tsx scripts/audit-cartao.ts
 *
 * Somente leitura. Não escreve nada.
 */
import postgres from 'postgres';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL ausente');
  process.exit(1);
}

const sql = postgres(url, { ssl: 'require', max: 1 });

const brl = (c: number | null) =>
  c == null ? '—' : (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

async function main() {
  const cobs = await sql`
    select
      cc.id, cc.status, cc.valor_cents, cc.taxa_cents, cc.liquido_cents,
      cc.installment_count, cc.card_brand, cc.card_last4, cc.asaas_payment_id,
      cc.payer_name, cc.payer_email, cc.payer_cpf_cnpj, cc.descricao, cc.refused_reason,
      cc.created_at, cc.confirmed_at, cc.received_at, cc.available_at, cc.released_at,
      u.email as vendedor_email, u.id as vendedor_id,
      pl.slug as link_slug, pl.title as link_title,
      lp.id as link_payment_id, lp.status as link_payment_status,
      t.id as transacao_id, t.created_at as transacao_created_at
    from card_cobrancas cc
    left join users u on u.id = cc.user_id
    left join link_payments lp on lp.card_cobranca_id = cc.id
    left join payment_links pl on pl.id = lp.payment_link_id
    left join transacoes t on t.idempotency_key = 'cardcob:' || cc.id::text
    order by cc.created_at desc
  `;

  console.log(`\n=== card_cobrancas: ${cobs.length} linha(s) ===\n`);
  for (const c of cobs) {
    console.log(`--- ${c.id}`);
    console.log(`  status ............. ${c.status}${c.refused_reason ? ` (${c.refused_reason})` : ''}`);
    console.log(`  valor / taxa / liq . ${brl(c.valor_cents)} / ${brl(c.taxa_cents)} / ${brl(c.liquido_cents)}`);
    console.log(`  parcelas ........... ${c.installment_count}x  ${c.card_brand ?? ''} ****${c.card_last4 ?? '????'}`);
    console.log(`  asaas payment ...... ${c.asaas_payment_id ?? '(nenhum — recusado antes de criar)'}`);
    console.log(`  externalReference .. card:${c.id}`);
    console.log(`  vendedor ........... ${c.vendedor_email ?? '?'} (${c.vendedor_id})`);
    console.log(`  link ............... ${c.link_slug ? `/pay/${c.link_slug} — ${c.link_title}` : '(link_payment removido)'}`);
    console.log(`  descrição .......... ${c.descricao ?? '—'}`);
    console.log(`  pagador ............ ${c.payer_name} | ${c.payer_email ?? '—'} | ${c.payer_cpf_cnpj}`);
    console.log(`  criada ............. ${c.created_at?.toISOString?.() ?? c.created_at}`);
    console.log(`  confirmed_at ....... ${c.confirmed_at ?? '—'}`);
    console.log(`  received_at ........ ${c.received_at ?? '—'}`);
    console.log(`  available_at ....... ${c.available_at ?? '—'}`);
    console.log(`  released_at ........ ${c.released_at ?? '—'}`);
    console.log(`  TRANSAÇÃO no extrato ${c.transacao_id ? `${c.transacao_id} (${c.transacao_created_at})` : '❌ NENHUMA — invisível no extrato'}`);
    console.log('');
  }

  const porStatus = await sql`
    select status, count(*)::int as n, sum(valor_cents)::bigint as total
    from card_cobrancas group by status order by n desc
  `;
  console.log('=== resumo por status ===');
  for (const r of porStatus) console.log(`  ${r.status.padEnd(12)} ${String(r.n).padStart(3)}  ${brl(Number(r.total))}`);

  const orfas = await sql`
    select count(*)::int as n
    from card_cobrancas cc
    where cc.status in ('confirmed','received')
      and not exists (select 1 from transacoes t where t.idempotency_key = 'cardcob:' || cc.id::text)
  `;
  console.log(`\n=== pagas SEM crédito no extrato: ${orfas[0].n} ===`);

  const settings = await sql`select * from card_settings where id = 'global'`;
  console.log('\n=== card_settings ===');
  console.log(settings[0] ?? '(sem linha — usando defaults: holdDays=2, minAmount=R$5,00)');

  const wh = await sql`
    select count(*)::int as n from webhook_eventos
  `;
  console.log(`\n=== webhook_eventos registrados: ${wh[0].n} ===`);

  await sql.end();
}

main().catch(async (e) => {
  console.error(e);
  await sql.end();
  process.exit(1);
});

import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';
import { verifyBearerToken, requireScope } from '@/lib/api-auth';
import { apiError, makeRequestId } from '@/lib/api-response';
import { DomainError } from '@/lib/errors';
import { db } from '@/db/client';
import { users } from '@/db/schema';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Vencimento default quando o caller não informa: hoje + 3 dias (calendário de São Paulo). */
function defaultDueDate(): string {
  const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  return d.toLocaleString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 10);
}

export const Route = createFileRoute('/api/v2/boletos')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        if (authed.kind === 'mobile') return apiError('FORBIDDEN', 'Endpoint ainda não disponível para autenticação mobile.', 403);
        if (!requireScope(authed.app, 'boleto.manage')) return apiError('FORBIDDEN', 'Scope boleto.manage necessário.', 403);

        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const amount = body.amount as number;
        if (typeof amount !== 'number' || amount <= 0) {
          return apiError('INVALID_AMOUNT', 'Campo amount obrigatório e positivo.', 422);
        }

        let dueDate = defaultDueDate();
        if (body.due_date !== undefined) {
          if (typeof body.due_date !== 'string' || !DATE_RE.test(body.due_date)) {
            return apiError('INVALID_DUE_DATE', 'due_date deve ser uma data YYYY-MM-DD, hoje ou futura.', 422);
          }
          dueDate = body.due_date;
        }

        // Mesma semântica do PIX (wallet terciaria): payer ausente → Cliente Fixo decide;
        // presente → name + cpf_cnpj obrigatórios.
        const { parseAsaasPayer } = await import('@/lib/api-payer');
        const payerResult = parseAsaasPayer(body);
        if (!payerResult.ok) return apiError(payerResult.code, payerResult.message, 422);

        let payer = payerResult.payer;
        if (!payer) {
          const { getWalletSettings } = await import('@/services/platform-settings');
          const settings = await getWalletSettings(db);
          if (!settings.asaasClienteFixoEnabled) {
            return apiError(
              'ASAAS_PAYER_REQUIRED',
              'Boleto exige os dados do pagador: envie payer.name e payer.cpf_cnpj (email e phone opcionais).',
              422,
            );
          }
          // Cliente Fixo ativo: o boleto sai em nome do próprio titular da conta.
          const [owner] = await db
            .select({ fullName: users.fullName, cpf: users.cpf, email: users.email })
            .from(users)
            .where(eq(users.id, authed.app.userId));
          if (!owner?.cpf) return apiError('ASAAS_PAYER_REQUIRED', 'Conta sem CPF cadastrado — informe o payer na requisição.', 422);
          payer = { name: owner.fullName ?? 'Cliente LaranjaPay', cpfCnpj: owner.cpf, ...(owner.email ? { email: owner.email } : {}) };
        }

        const sendEmail = body.send_email === true;

        try {
          const { criarBoleto } = await import('@/services/boleto');
          const { getAsaasBoleto, getAsaasCustomers } = await import('@/lib/payments/instance');
          const boleto = await criarBoleto(db, await getAsaasBoleto(), await getAsaasCustomers(), {
            userId: authed.app.userId,
            payerName: payer.name,
            payerCpfCnpj: payer.cpfCnpj,
            payerEmail: payer.email,
            payerPhone: payer.phone,
            valorCents: Math.round(amount * 100),
            descricao: typeof body.description === 'string' ? body.description : undefined,
            dueDate,
            sendEmailOnCreate: sendEmail,
          });

          const { boletoPublicUrl } = await import('@/lib/boleto/url');
          const response = new Response(JSON.stringify({
            success: true,
            boleto_id: boleto.id,
            status: boleto.status,
            amount: boleto.valorCents / 100,
            fee: boleto.taxaCents / 100,
            net_amount: boleto.liquidoCents / 100,
            description: boleto.descricao,
            due_date: boleto.dueDate,
            payer: { name: boleto.payerName, cpf_cnpj: boleto.payerCpfCnpj },
            payment_info: {
              bank_slip_url: boletoPublicUrl(boleto.id, boleto.bankSlipUrl ?? boleto.invoiceUrl),
              invoice_url: boleto.invoiceUrl,
              // linha digitável pode demorar alguns segundos após o registro na Asaas
              identification_field: boleto.identificationField,
            },
            created_at: boleto.createdAt,
            request_id: makeRequestId(),
            timestamp: new Date().toISOString(),
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });

          import('@/db/schema/api-request-logs').then(({ apiRequestLogs }) => {
            db.insert(apiRequestLogs).values({
              appId: authed.app.id,
              endpoint: '/v2/boletos',
              method: 'POST',
              statusCode: 200,
              durationMs: Date.now() - startedAt,
              ip: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
            }).catch(() => {});
          });

          return response;
        } catch (err) {
          if (err instanceof DomainError) {
            const statusMap: Record<string, number> = { NOT_FOUND: 404, WALLET_DISABLED: 409 };
            const statusCode = statusMap[err.code] ?? 422;

            import('@/db/schema/api-request-logs').then(({ apiRequestLogs }) => {
              db.insert(apiRequestLogs).values({
                appId: authed.app.id,
                endpoint: '/v2/boletos',
                method: 'POST',
                statusCode,
                durationMs: Date.now() - startedAt,
                ip: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
              }).catch(() => {});
            });

            return apiError(err.code, err.message, statusCode);
          }
          throw err;
        }
      },
    },
  },
});

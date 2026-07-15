import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const htmlResponse = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // Dados pessoais do pagador — nunca cachear em proxy/CDN nem indexar.
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });

const paginaAviso = (titulo: string, mensagem: string, refresh = false) => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
${refresh ? '<meta http-equiv="refresh" content="6" />' : ''}
<meta name="robots" content="noindex, nofollow" /><title>${titulo} — LaranjaPay</title>
<style>body{font-family:Inter,Helvetica,Arial,sans-serif;background:#f6f4f2;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
.card{background:#fff;border-radius:16px;padding:40px 48px;text-align:center;box-shadow:0 4px 24px rgba(0,0,0,.08);max-width:420px}
h1{font-size:20px;color:#1a1a1a;margin:0 0 8px}p{font-size:14px;color:#666;margin:0;line-height:1.5}
.dot{color:#FF6A00;font-weight:700}</style></head>
<body><div class="card"><h1><span class="dot">●</span> ${titulo}</h1><p>${mensagem}</p></div></body></html>`;

/**
 * Boleto renderizado com o template próprio da LaranjaPay.
 *
 * Público por design (uuid não-enumerável) — mesmo modelo do bankSlipUrl da Asaas,
 * que também é um link público. Só re-apresenta os dados do boleto registrado;
 * linha digitável e código de barras vêm da Asaas (ou são derivados da linha, que
 * é um rearranjo determinístico do código de barras).
 */
export const Route = createFileRoute('/boleto/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!UUID_RE.test(params.id)) return htmlResponse(paginaAviso('Boleto não encontrado', 'Confira o link recebido.'), 404);

        const { getDb } = await import('@/lib/server/db.server');
        const { getBoletoById } = await import('@/services/boleto');
        const db = getDb();
        const boleto = await getBoletoById(db, params.id);
        if (!boleto) return htmlResponse(paginaAviso('Boleto não encontrado', 'Confira o link recebido.'), 404);

        if (boleto.status === 'canceled') {
          return htmlResponse(paginaAviso('Boleto cancelado', 'Este boleto foi cancelado e não pode mais ser pago.'), 410);
        }

        // Linha digitável + código de barras + nosso número — preferir a Asaas (fonte
        // da verdade); persistir a linha se ainda não estava salva. Fallback: deriva o
        // código de barras da linha persistida (determinístico, FEBRABAN).
        let linha = boleto.identificationField;
        let barCode: string | null = null;
        let nossoNumero: string | null = null;
        let pixQrCodeBase64: string | null = null;
        let pixCopiaECola: string | null = null;
        if (boleto.asaasPaymentId) {
          try {
            const { getAsaasBoleto } = await import('@/lib/payments/instance');
            const client = await getAsaasBoleto();
            const r = await client.getIdentificationField(boleto.asaasPaymentId);
            if (r.identificationField) linha = r.identificationField;
            barCode = r.barCode || null;
            nossoNumero = r.nossoNumero || null;
            if (!boleto.identificationField && r.identificationField) {
              const { boletoCobrancas } = await import('@/db/schema');
              const { eq } = await import('drizzle-orm');
              await db.update(boletoCobrancas)
                .set({ identificationField: r.identificationField })
                .where(eq(boletoCobrancas.id, boleto.id));
            }
            // QR Pix do bolepix — best-effort; boleto continua válido sem ele.
            if (boleto.status === 'pending') {
              try {
                const pix = await client.getPixQrCode(boleto.asaasPaymentId);
                pixQrCodeBase64 = pix.encodedImage || null;
                pixCopiaECola = pix.payload || null;
              } catch { /* cobrança sem pix habilitado ou endpoint indisponível */ }
            }
          } catch { /* registro em andamento ou Asaas fora — segue com o que temos */ }
        }
        if (!linha) {
          return htmlResponse(paginaAviso('Boleto em processamento', 'O registro bancário está sendo concluído. Esta página atualiza sozinha.', true), 200);
        }
        if (!barCode) {
          const { linhaDigitavelParaCodigoBarras } = await import('@/lib/boleto/linha-digitavel');
          barCode = linhaDigitavelParaCodigoBarras(linha);
        }
        if (!barCode) {
          // linha inconsistente — melhor mandar pro PDF oficial do que renderizar boleto errado.
          if (boleto.bankSlipUrl) return Response.redirect(boleto.bankSlipUrl, 302);
          return htmlResponse(paginaAviso('Boleto indisponível', 'Não foi possível montar o boleto. Fale com quem te enviou a cobrança.'), 502);
        }

        const { users } = await import('@/db/schema');
        const { eq } = await import('drizzle-orm');
        const [merchant] = await db
          .select({ fullName: users.fullName, username: users.username, cpf: users.cpf })
          .from(users).where(eq(users.id, boleto.userId));

        // Defaults = titular real da conta Asaas (conferidos no boleto oficial emitido
        // pela Asaas em 2026-07-11) — sobrescrevíveis por credencial no admin.
        const { getCredential } = await import('@/services/provider-credentials');
        const beneficiarioNome = (await getCredential(db, 'asaas', 'BENEFICIARIO_NOME')) ?? 'ORANGEPAY LTDA';
        const beneficiarioDoc = (await getCredential(db, 'asaas', 'BENEFICIARIO_DOC')) ?? '67.924.762/0001-55';
        const agenciaCodigo = (await getCredential(db, 'asaas', 'BENEFICIARIO_AGENCIA_CODIGO')) ?? '0001 / 312248-1';
        const beneficiarioEndereco = (await getCredential(db, 'asaas', 'BENEFICIARIO_ENDERECO'))
          ?? 'Rua José Maria Bibiano, 248 · Santa Efigênia · Brumadinho/MG · CEP 32483-018';

        const instrucoes: string[] = [];
        if (boleto.fineValue) {
          instrucoes.push(`Após o vencimento, cobrar multa de ${boleto.fineType === 'PERCENTAGE' ? `${boleto.fineValue}%` : `R$ ${boleto.fineValue}`}.`);
        }
        if (boleto.interestPercent) {
          instrucoes.push(`Após o vencimento, cobrar juros de ${boleto.interestPercent}% ao mês.`);
        }
        instrucoes.push('Boleto registrado. Pagável em qualquer canal bancário até o vencimento.');

        const { renderBoletoHtml } = await import('@/lib/boleto/boleto-html');
        const { formatarCpfCnpj } = await import('@/lib/boleto/formatar-documento');
        const html = renderBoletoHtml({
          numeroDocumento: `LP-${boleto.id.slice(0, 8).toUpperCase()}`,
          nossoNumero,
          dataEmissao: boleto.createdAt,
          dueDateIso: boleto.dueDate,
          valorCents: boleto.valorCents,
          descricao: boleto.descricao,
          instrucoes,
          beneficiarioNome,
          beneficiarioDocumento: beneficiarioDoc ? formatarCpfCnpj(beneficiarioDoc) : null,
          sacadorNome: merchant?.fullName ?? merchant?.username ?? null,
          sacadorDocumento: merchant?.cpf ? formatarCpfCnpj(merchant.cpf) : null,
          pagadorNome: boleto.payerName,
          pagadorDocumento: formatarCpfCnpj(boleto.payerCpfCnpj),
          linhaDigitavel: linha,
          codigoBarras: barCode,
          pixQrCodeBase64,
          pixCopiaECola,
          pago: boleto.status === 'paid',
        }, {
          agenciaCodigo,
          beneficiarioEndereco,
          carteira: '1',
        });
        return htmlResponse(html);
      },
    },
  },
});

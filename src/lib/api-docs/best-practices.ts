export function getBestPractices(): string {
  return `# Boas Práticas — API LaranjaPay

## Idempotência
Sempre envie external_id em cashin e cashout. Se você reenviar a mesma requisição
(ex: timeout de rede e retry), o mesmo external_id retorna DUPLICATE_EXTERNAL_ID (409)
em vez de criar uma transação duplicada. Trate esse erro como "já processado", não como falha.

## Nunca logar segredos
Nunca logar client_secret, signing_key ou access_token em texto plano — nem em logs de erro,
nem em ferramentas de observabilidade. Mascare ou omita esses campos.

## Webhooks
Sempre valide a assinatura do webhook antes de processar o payload. Não confie no payload
só porque chegou no endpoint configurado — qualquer um pode enviar POST pra essa URL.

## Cashout é assíncrono
POST /api/v2/transactions/cashout retorna 202 (Accepted) imediatamente, com status inicial
'pending'. Isso NÃO é confirmação de que o PIX foi enviado. O status final chega por
webhook ou consultando POST /api/v2/account/transactions/list com o transaction_id.
Não trate o 202 como sucesso definitivo.

## Valores monetários: decimal vs centavos
A API pública trabalha sempre em reais decimais (ex: amount: 10.50 = R$10,50).
Internamente o sistema guarda em centavos — isso é detalhe de implementação, não afeta
o que você envia/recebe pela API. Não multiplique nem divida por 100 ao chamar a API.

## Rate limiting
oauth_token tem rate limiting por client_id. Se receber RATE_LIMITED (429), espere antes
de tentar de novo — não faça retry imediato em loop. auth_login (login mobile) tem seu
próprio limite, separado: 5 tentativas falhas por 15 minutos, por email.

## Escolhendo a carteira
A conta tem duas carteiras PIX independentes, selecionáveis via o campo opcional wallet
em cashin e cashout ('principal' ou 'secundaria', default 'principal' se omitido):

- principal ("PIX Principal") — carteira padrão.
- secundaria ("PIX Plus") — carteira alternativa.

Os saldos são SEPARADOS por carteira — um cashin em secundaria credita o saldo de
secundaria, não o de principal, e vice-versa. GET /api/v2/balance retorna os dois saldos
individualmente em data.wallets (data.wallets.principal.available,
data.wallets.secundaria.available), além do available agregado (soma das duas). Um
cashout em wallet: "secundaria" só pode sacar do saldo de secundaria — se esse saldo for
insuficiente, retorna INSUFFICIENT_FUNDS mesmo que a outra carteira tenha saldo de sobra.
Confira o saldo da carteira certa antes de um cashout.

As taxas (fee) também podem ser diferentes entre as duas carteiras — a mesma operação
(cashin ou cashout) pode ter um fee_cents distinto dependendo da wallet escolhida. Não
assuma que o fee de uma carteira se aplica à outra; o valor de fee retornado na resposta
de cada transação já reflete a carteira usada nela.

Se seu app não tem motivo pra distinguir as duas, não envie wallet — o default (principal)
mantém o comportamento de sempre.
`;
}

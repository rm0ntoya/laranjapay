#!/usr/bin/env bash
#
# Provisiona (idempotente) o agendador de crons do LaranjaPay na AWS:
#
#   EventBridge Scheduler (1 schedule por job)
#        │ payload {"path":"/api/cron/<job>"}
#        ▼
#   Lambda laranjapay-cron  (env APP_URL + CRON_SECRET)
#        │ POST + Authorization: Bearer $CRON_SECRET
#        ▼
#   https://www.laranja.site/api/cron/*   (verifyCronRequest em src/lib/server/cron-auth.ts)
#
# Por que AWS e não Vercel Cron: o time Vercel é plano hobby (máx. 2 cron jobs, 1x/dia) e o
# projeto tem 11 jobs — a API de crons não registrava nenhum. Por que não QStash: QSTASH_TOKEN
# nunca existiu no env de produção, então a rota que registrava os schedules não tinha como
# funcionar lá.
#
# Uso:
#   CRON_SECRET='<mesmo valor da env var na Vercel>' ./scripts/aws-crons.sh
#
# O segredo NUNCA é escrito em disco por este script — só vai para a env var da Lambda.

set -euo pipefail

REGION=${AWS_REGION:-us-east-1}
APP_URL=${APP_URL:-https://www.laranja.site}
FN=laranjapay-cron
GROUP=laranjapay-cron
DLQ_NAME=laranjapay-cron-dlq
LAMBDA_ROLE=laranjapay-cron-lambda
SCHED_ROLE=laranjapay-cron-scheduler

if [ -z "${CRON_SECRET:-}" ]; then
  echo "CRON_SECRET não definido. Rode: CRON_SECRET='...' $0" >&2
  exit 1
fi

ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
LAMBDA_ARN="arn:aws:lambda:$REGION:$ACCOUNT:function:$FN"
DLQ_ARN="arn:aws:sqs:$REGION:$ACCOUNT:$DLQ_NAME"
SCHED_ROLE_ARN="arn:aws:iam::$ACCOUNT:role/$SCHED_ROLE"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# ── Lambda ────────────────────────────────────────────────────────────────────────────────
cat > "$TMP/index.mjs" <<'JS'
/** Dispara um cron do LaranjaPay. Lança em resposta não-2xx pro Scheduler aplicar retry e,
 *  esgotado, mandar o evento pro DLQ. */
const TIMEOUT_MS = 170_000;

export const handler = async (event) => {
  const base = (process.env.APP_URL || '').replace(/\/$/, '');
  const secret = process.env.CRON_SECRET;
  const path = event?.path;

  if (!base) throw new Error('APP_URL ausente');
  if (!secret) throw new Error('CRON_SECRET ausente');
  // Evita que um payload malformado vire uma requisição autenticada para qualquer rota.
  if (typeof path !== 'string' || !/^\/api\/cron\/[a-z0-9-]+$/.test(path)) {
    throw new Error(`path inválido: ${JSON.stringify(path)}`);
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
      body: '{}',
      signal: ctrl.signal,
    });
    const body = await res.text();
    console.log(JSON.stringify({ path, status: res.status, body: body.slice(0, 500) }));
    if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}: ${body.slice(0, 200)}`);
    return { path, status: res.status };
  } finally {
    clearTimeout(timer);
  }
};
JS
(cd "$TMP" && zip -q lambda.zip index.mjs)

# ── IAM ───────────────────────────────────────────────────────────────────────────────────
echo '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' > "$TMP/trust-lambda.json"
echo '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"scheduler.amazonaws.com"},"Action":"sts:AssumeRole"}]}' > "$TMP/trust-sched.json"
cat > "$TMP/sched-policy.json" <<EOF
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":"lambda:InvokeFunction","Resource":"$LAMBDA_ARN"},
 {"Effect":"Allow","Action":"sqs:SendMessage","Resource":"$DLQ_ARN"}
]}
EOF

aws iam create-role --role-name "$LAMBDA_ROLE" --assume-role-policy-document "file://$TMP/trust-lambda.json" >/dev/null 2>&1 || true
aws iam attach-role-policy --role-name "$LAMBDA_ROLE" \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole >/dev/null 2>&1 || true
aws iam create-role --role-name "$SCHED_ROLE" --assume-role-policy-document "file://$TMP/trust-sched.json" >/dev/null 2>&1 || true
aws iam put-role-policy --role-name "$SCHED_ROLE" --policy-name invoke-cron-lambda \
  --policy-document "file://$TMP/sched-policy.json" >/dev/null

# ── DLQ ───────────────────────────────────────────────────────────────────────────────────
aws sqs create-queue --queue-name "$DLQ_NAME" --region "$REGION" \
  --attributes MessageRetentionPeriod=1209600 >/dev/null 2>&1 || true

# ── Função ────────────────────────────────────────────────────────────────────────────────
if aws lambda get-function --function-name "$FN" --region "$REGION" >/dev/null 2>&1; then
  aws lambda update-function-code --function-name "$FN" --region "$REGION" \
    --zip-file "fileb://$TMP/lambda.zip" >/dev/null
  aws lambda wait function-updated --function-name "$FN" --region "$REGION"
  aws lambda update-function-configuration --function-name "$FN" --region "$REGION" \
    --environment "Variables={APP_URL=$APP_URL,CRON_SECRET=$CRON_SECRET}" >/dev/null
  echo "lambda $FN atualizada"
else
  sleep 12 # propagação do IAM role recém-criado
  aws lambda create-function --function-name "$FN" --region "$REGION" \
    --runtime nodejs22.x --handler index.handler \
    --role "arn:aws:iam::$ACCOUNT:role/$LAMBDA_ROLE" \
    --zip-file "fileb://$TMP/lambda.zip" --timeout 180 --memory-size 256 \
    --environment "Variables={APP_URL=$APP_URL,CRON_SECRET=$CRON_SECRET}" >/dev/null
  echo "lambda $FN criada"
fi

# ── Schedules ─────────────────────────────────────────────────────────────────────────────
aws scheduler create-schedule-group --name "$GROUP" --region "$REGION" >/dev/null 2>&1 || true

# job|expressão (UTC — mesmos horários que estavam no vercel.json/QStash)
JOBS='temp-pix-key-maintenance|rate(1 minute)
efi-pix-key-maintenance|rate(1 minute)
cobranca-reminders|rate(5 minutes)
flow-jobs|rate(5 minutes)
broadcast-whatsapp|rate(5 minutes)
broadcast-email|rate(5 minutes)
card-balance-release|cron(0 * * * ? *)
deliver-webhooks|cron(0 0 * * ? *)
liberar-comissoes|cron(0 3 * * ? *)
funnel-jobs|cron(0 6 * * ? *)
boleto-reminders|cron(0 9 * * ? *)'

echo "$JOBS" | while IFS='|' read -r name expr; do
  target=$(printf '{"Arn":"%s","RoleArn":"%s","Input":"{\\"path\\":\\"/api/cron/%s\\"}","RetryPolicy":{"MaximumRetryAttempts":2,"MaximumEventAgeInSeconds":600},"DeadLetterConfig":{"Arn":"%s"}}' \
    "$LAMBDA_ARN" "$SCHED_ROLE_ARN" "$name" "$DLQ_ARN")
  verb=create
  aws scheduler get-schedule --name "$name" --group-name "$GROUP" --region "$REGION" >/dev/null 2>&1 && verb=update
  aws scheduler "$verb-schedule" --region "$REGION" --name "$name" --group-name "$GROUP" \
    --schedule-expression "$expr" --schedule-expression-timezone UTC \
    --flexible-time-window '{"Mode":"OFF"}' --target "$target" >/dev/null
  printf '  %-28s %-18s %sd\n' "$name" "$expr" "$verb"
done

echo
echo "pronto. logs:   aws logs tail /aws/lambda/$FN --region $REGION --follow"
echo "disparo manual: aws lambda invoke --function-name $FN --region $REGION \\"
echo "                  --cli-binary-format raw-in-base64-out \\"
echo "                  --payload '{\"path\":\"/api/cron/card-balance-release\"}' /dev/stdout"

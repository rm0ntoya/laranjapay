#!/bin/bash
# Backup diário do Postgres (RDS ultracash-prod) para 2 destinos fora da AWS:
# Cloudflare R2 e um release no GitHub (repo privado). Roda via cron.
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/.env"

DATE=$(date +%Y-%m-%d_%H%M%S)
DUMP_FILE="/tmp/ultracash-backup-${DATE}.dump"
LOG_FILE="$SCRIPT_DIR/backup.log"
PG_DUMP=/usr/lib/postgresql/18/bin/pg_dump

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" >> "$LOG_FILE"; }

cleanup() { rm -f "$DUMP_FILE"; }
trap cleanup EXIT

log "=== iniciando backup ==="

if ! "$PG_DUMP" "$RDS_URL" -Fc --no-owner --no-privileges -f "$DUMP_FILE" 2>>"$LOG_FILE"; then
  log "ERRO FATAL: pg_dump falhou, abortando"
  exit 1
fi
log "dump feito: $(du -h "$DUMP_FILE" | cut -f1)"

# --- Destino 1: Cloudflare R2 (S3-compatible) ---
if AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
  aws s3 cp "$DUMP_FILE" "s3://${R2_BUCKET}/daily/ultracash-backup-${DATE}.dump" \
  --endpoint-url "$R2_ENDPOINT" --region auto >> "$LOG_FILE" 2>&1; then
  log "OK: enviado pro R2: daily/ultracash-backup-${DATE}.dump"
else
  log "ERRO: falha ao enviar pro R2"
fi

# Retenção R2: mantém só os últimos 14 dumps
AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
  aws s3 ls "s3://${R2_BUCKET}/daily/" --endpoint-url "$R2_ENDPOINT" --region auto 2>/dev/null \
  | awk '{print $4}' | sort | head -n -14 2>/dev/null | while read -r old; do
    [ -z "$old" ] && continue
    AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
      aws s3 rm "s3://${R2_BUCKET}/daily/${old}" --endpoint-url "$R2_ENDPOINT" --region auto >> "$LOG_FILE" 2>&1
    log "R2: removido backup antigo $old"
  done

# --- Destino 2: GitHub Releases (repo privado) ---
TAG="backup-${DATE}"
REL_RESP=$(curl -s -X POST "https://api.github.com/repos/${GITHUB_REPO}/releases" \
  -H "Authorization: token ${GITHUB_TOKEN}" \
  -H "Accept: application/vnd.github+json" \
  -d "{\"tag_name\":\"${TAG}\",\"name\":\"${TAG}\",\"body\":\"Backup automático diário\",\"draft\":false,\"prerelease\":false}")
UPLOAD_URL=$(echo "$REL_RESP" | jq -r '.upload_url // empty' | sed -E 's/\{.*$//')

if [ -z "$UPLOAD_URL" ]; then
  log "ERRO: falha ao criar release no GitHub: $(echo "$REL_RESP" | jq -c '.message // .' 2>/dev/null)"
else
  curl -s -X POST "${UPLOAD_URL}?name=ultracash-backup-${DATE}.dump" \
    -H "Authorization: token ${GITHUB_TOKEN}" \
    -H "Content-Type: application/octet-stream" \
    --data-binary @"$DUMP_FILE" > /dev/null
  log "OK: enviado pro GitHub release: $TAG"
fi

# Retenção GitHub: mantém só os últimos 14 releases de backup (tag começa com "backup-")
OLD_RELEASES=$(curl -s "https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=100" \
  -H "Authorization: token ${GITHUB_TOKEN}" \
  | jq -r '[.[] | select(.tag_name | startswith("backup-"))] | sort_by(.created_at) | reverse | .[14:] | .[] | "\(.id) \(.tag_name)"')

if [ -n "$OLD_RELEASES" ]; then
  echo "$OLD_RELEASES" | while read -r id tag; do
    [ -z "$id" ] && continue
    curl -s -X DELETE "https://api.github.com/repos/${GITHUB_REPO}/releases/${id}" \
      -H "Authorization: token ${GITHUB_TOKEN}" > /dev/null
    curl -s -X DELETE "https://api.github.com/repos/${GITHUB_REPO}/git/refs/tags/${tag}" \
      -H "Authorization: token ${GITHUB_TOKEN}" > /dev/null 2>&1
    log "GitHub: removida release antiga id=$id tag=$tag"
  done
fi

log "=== backup concluído ==="

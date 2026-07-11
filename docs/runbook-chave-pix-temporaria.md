# Runbook — Chave Pix Temporária

## Pool zerado (nenhuma chave AVAILABLE)
1. `SELECT status, count(*) FROM temporary_pix_keys GROUP BY status;` (ou `/admin` → card Chave Temporária, Task 10).
2. Ver `last_error_message` das linhas em ERROR.
3. Confirmar que o schedule QStash `temp-pix-key-maintenance` está ativo (`GET https://qstash.upstash.io/v2/schedules` com o token).
4. Não apagar registros manualmente — deixar o próprio worker reciclar.

## Chave presa em DELETION_REQUESTED
1. `SELECT * FROM temporary_pix_keys WHERE status = 'DELETION_REQUESTED' ORDER BY deletion_requested_at;`
2. Consultar `cannot_be_deleted_reason`.
3. Se excedeu `TEMP_PIX_KEY_DELETION_TIMEOUT_SECONDS`, escalar ao suporte Asaas.

## Pagamento em chave desconhecida (ORPHAN_KEY)
1. `SELECT * FROM temporary_pix_key_receipts WHERE classification = 'ORPHAN_KEY';`
2. Verificar se a `address_key` corresponde a uma EVP criada fora deste sistema.
3. Nunca creditar automaticamente — encaminhar pra operação financeira.

## Créditos pendentes (receipt sem transacao_id)
1. `SELECT * FROM temporary_pix_key_receipts WHERE transacao_id IS NULL AND classification != 'ORPHAN_KEY';`
2. O cron de manutenção já tenta reparar a cada minuto (Task 11) — se persistir por >1h, investigar erro em `creditCashIn` manualmente.

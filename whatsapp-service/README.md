# whatsapp-service

Serviço Node/Express que gerencia sessões WhatsApp (via [Baileys](https://github.com/WhiskeySockets/Baileys)) para o
LaranjaPay. Roda no EC2 `3.23.192.149`, porta `3000`, sob o systemd unit `whatsapp-cobranca`.

A partir desta versão o serviço é **multi-sessão**: cada sessão é identificada por um `sessionId` (a sessão
`"platform"` é a default, usada pelo fluxo antigo de cobrança e restaurada automaticamente no boot). Cada sessão
mantém sua própria pasta de credenciais em `auth_sessions/<sessionId>/`.

## Setup

```bash
cd whatsapp-service
npm install
API_KEY=<sua-chave> node index.js
```

Variáveis de ambiente:

- `PORT` — porta HTTP (default `3000`).
- `API_KEY` — chave exigida no header `x-api-key` em todos os endpoints exceto `/health`. Se não definida, o serviço
  roda sem autenticação (útil só para teste local).
- `AUTH_ROOT` — pasta raiz onde as credenciais de cada sessão ficam salvas (default `./auth_sessions`).

## Migração da pasta legada

Versões anteriores (single-session) guardavam as credenciais em `./auth_info`. No boot, se essa pasta existir e
`auth_sessions/platform/` ainda não existir, o serviço renomeia automaticamente `auth_info/` →
`auth_sessions/platform/` (migração one-shot, roda uma única vez).

## Endpoints

Todos exceto `/health` exigem o header `x-api-key: <API_KEY>`.

- `GET /health` → `{ ok: true, sessions: { platform: "connecting" | "qr_pending" | "connected" | "disconnected" } }`
- `POST /sessions` body `{ sessionId }` → `{ ok: true }` — cria/inicia uma sessão.
- `GET /sessions/:sessionId/status` → `{ status: 'connected'|'connecting'|'qr_pending'|'disconnected'|'not_found' }`
- `GET /sessions/:sessionId/qr` → PNG do QR code atual da sessão (404 se não houver QR pendente).
- `DELETE /sessions/:sessionId` → `{ ok: true }` — faz logout e apaga a pasta de credenciais da sessão.
- `POST /send` body `{ sessionId?: string, phone, message?, imageUrl?, caption? }` → `{ ok: true }`.
  - `sessionId` é opcional, default `"platform"`.
  - `phone` é o número em dígitos (com ou sem DDI/9º dígito) — a resolução do JID correto usa `onWhatsApp()`
    (fix do 9º dígito, tentando variações com/sem o dígito extra até achar um número existente no WhatsApp).
  - Se `imageUrl` for informado, envia imagem com `caption` (ou `message` como caption); senão envia texto.
- `POST /agendar-notificacoes` body `{ destino: string, secret: string, itens: Array<{ delaySegundos: number, userId: string, canal: string, title: string, body: string }> }` → `{ ok: true, agendadas: number }`.
  - Usado pela ferramenta de teste de notificações do admin do LaranjaPay (`/admin/notificacoes-teste`), **não** relacionado a WhatsApp — reaproveita este serviço só por já ser um processo de vida longa na EC2 (sem timeout de função serverless, sem cota de rate limit do QStash).
  - Pra cada item, agenda um `setTimeout(delaySegundos * 1000)` que faz `POST` em `destino` com `Authorization: Bearer <secret>` e body `{ userId, canal, title, body }`.
  - Retorna imediatamente (fire-and-forget); não persiste em disco — se o processo reiniciar, os callbacks pendentes se perdem (aceitável pra uma ferramenta de teste).

## Teste local (sem parear WhatsApp de verdade)

```bash
cd whatsapp-service
npm install
API_KEY=test node index.js &

curl localhost:3000/health
# => {"ok":true,"sessions":{"platform":"connecting"}}

curl -X POST localhost:3000/sessions \
  -H 'x-api-key: test' -H 'Content-Type: application/json' \
  -d '{"sessionId":"u-teste"}'
# => {"ok":true}

sleep 5
curl -H 'x-api-key: test' localhost:3000/sessions/u-teste/status
# => {"status":"qr_pending"}
```

## Deploy no EC2 (manual — NÃO automatizar)

```bash
scp whatsapp-service/index.js whatsapp-service/sessions.js whatsapp-service/package.json \
  ec2-user@3.23.192.149:/home/ec2-user/whatsapp-service/

ssh ec2-user@3.23.192.149
cd /home/ec2-user/whatsapp-service
npm install
sudo systemctl restart whatsapp-cobranca
curl http://localhost:3000/health
```

**Atenção:** nunca usar `pkill -f 'node index.js'` diretamente no EC2 via SSH — o padrão pode dar match no próprio
comando SSH que está rodando o `pkill` e derrubar a sessão. Se precisar matar o processo manualmente, use um padrão
mais específico entre colchetes, ex.: `pkill -f '[n]ode index.js'`.

Depois do restart, confirmar que a sessão `platform` reconectou sozinha (credenciais persistidas e migradas de
`auth_info/` para `auth_sessions/platform/`) antes de considerar o deploy concluído.

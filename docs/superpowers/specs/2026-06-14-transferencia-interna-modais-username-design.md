# Transferência interna + envio/recebimento em modal + username (@handle) — Design

> Spec de design. Decisões travadas com o usuário; pré-aprovado pra seguir direto ao plano.
> Contexto: UltraPay (carteira PIX). Hoje enviar/receber são páginas; `users` não tem username; envio externo usa BSPay (cash_out) com taxa e chave de segurança.

## Objetivo

1. **Transferência interna** entre usuários UltraPay, identificados por **@username**, **sem taxa**, instantânea, atômica no ledger.
2. **Username (@handle)** capturado no cadastro + backfill das contas existentes + troca 1x em Segurança + lookup pra transferência.
3. **Enviar/Receber viram pop-ups** (modal) que abrem de qualquer lugar; páginas `/app/enviar` e `/app/receber` continuam como fallback/deep-link.

## Decisões travadas

- Username: `@handle` obrigatório no cadastro; contas existentes recebem username gerado no backfill; trocável **1 vez** em Segurança.
- Transferência interna: **exige chave de segurança** e **conta no limite diário** (mesma proteção do envio externo). Sem taxa, sem BSPay.
- Modal: abre de qualquer lugar (sidebar/bottom-nav/ações rápidas); páginas mantidas como fallback. Mecânica = **ModalProvider (contexto React) + form compartilhado** (sem intercepting routes).
- Notificação pros dois lados (remetente e destinatário).

---

## Seção 1 — Sistema de username (@handle)

### Schema (`src/db/schema/users.ts`)
- `username text` **UNIQUE**, guardado em **minúsculo**, sem `@` (o `@` é só de exibição).
- `usernameChanged boolean NOT NULL DEFAULT false` — controla a troca única.
- Regras de validação (zod, compartilhado em `src/domain/username.ts`):
  - 3–20 chars, regex `^[a-z0-9_]+$`, não começa/termina com `_`, sem `__` duplo.
  - Lista de **reservados** rejeitados: `admin, suporte, ultrapay, ajuda, root, contato, api, www, system, oficial`.
  - Normalização: trim, lowercase, remove `@` inicial.

### Migração
- Drizzle: `ALTER TABLE users ADD COLUMN username text UNIQUE; ALTER TABLE users ADD COLUMN username_changed boolean NOT NULL DEFAULT false;`
- **Backfill idempotente** (`src/db/migrate.ts` ou script): pra cada user com `username IS NULL`, gera base = parte do email antes do `@`, normalizada pra `[a-z0-9_]`, truncada a 20; resolve colisão com sufixo `_2`, `_3`… Marca `usernameChanged=false`.

### Cadastro (`app/(auth)/cadastro/page.tsx`, `signupSchema`, `signup`)
- Novo campo `@username` obrigatório. Validação client (regex) + check de disponibilidade ao vivo.
- `signupSchema` ganha `username`; `signup` valida (regra + reservados), normaliza, checa unicidade junto de email/cpf, insere; trata `23505` pra colisão de username (race) → `ConflictError('username já em uso', 'USERNAME_TAKEN')`.

### Disponibilidade ao vivo
- `GET /api/usuarios/disponivel?username=` → `{ disponivel: boolean }`. Debounce 300ms no input, indicador ✓/✗.

### Troca 1x (`app/app/config/seguranca`)
- Card "Nome de usuário": mostra `@atual`; se `usernameChanged=false`, permite trocar 1x. Service `alterarUsername(db, userId, novo)` valida, checa unicidade, seta `username=novo, usernameChanged=true`. Se já trocou → `DomainError('você já alterou seu nome de usuário', 'USERNAME_ALREADY_CHANGED')`.

### Lookup (transferência)
- `GET /api/usuarios/buscar?username=@fulano` → `{ id, username, nome, iniciais }` ou **404**. Só `kycStatus=approved` e `status=active`. **Não vaza** email/cpf/saldo.

---

## Seção 2 — Transferência interna (sem taxa)

### Serviço (`src/services/transferencia-interna.ts`)
`transferenciaInterna(db, { remetenteUserId, destinatarioUsername, valorCents, chaveSeguranca, idempotencyKey })` — tudo em **uma `db.transaction`**:

1. Resolve destinatário por username (approved+active) → `NotFoundError`/`DomainError('destinatário não encontrado','DESTINATARIO_NAO_ENCONTRADO')` (404).
2. Bloqueia **auto-transferência** (remetente == destinatário) → `DomainError('não é possível transferir para si mesmo','SELF_TRANSFER')`.
3. Valida **chave de segurança** do remetente (reusa verificador do envio externo → `SecurityKeyError`/`SecurityKeyLockedError`).
4. Valida valor inteiro > 0 e **saldo suficiente** → `DomainError('saldo insuficiente','INSUFFICIENT_FUNDS')`.
5. Valida **limite diário** (reusa lógica do envio; conta no limite mesmo sem taxa) → `DomainError('limite diário excedido','DAILY_LIMIT_EXCEEDED')`.

### Ledger (`src/services/ledger.ts` — nova `internalTransfer`)
No mesmo tx db, cria **2 transações `completed`** (sem BSPay, sem webhook):
- **Remetente**: `direcao=cash_out`, `valorBaseCents=valor`, `taxaCents=0`, `custoBspayCents=0`, `contraparte=@destinatario`, `bspayRef=null`, `idempotencyKey=<base>:out`. Ledger entry `categoria=bruto, valorCents=-valor`. `contas.saldoDisponivelCents -= valor`.
- **Destinatário**: `direcao=cash_in`, `valorBaseCents=valor`, `taxaCents=0`, `contraparte=@remetente`, `idempotencyKey=<base>:in`. Ledger entry `bruto +valor`. `saldoDisponivelCents += valor`.
- **Idempotente** via `unique(idempotencyKey)` nos dois sufixos — retry não duplica nem credita duas vezes. Se já existe, retorna o resultado existente.

### API (`POST /api/transferencias/interna`)
- `requireUserId`. Body `{ username, valorCents, chaveSeguranca, idempotencyKey }`.
- Erros: `SecurityKeyLockedError`→423, `SecurityKeyError`→401, `NotVerifiedError`→403, `NotFoundError`→404, `DomainError`→422 (com `code`).
- Sucesso → `{ transacaoId, destinatario: { username, nome }, valorCents }`.

### Notificações
- Reusa serviço de notificações: remetente "Você enviou R$X para @fulano"; destinatário "Você recebeu R$X de @ciclano". Tipo `transferencia_interna`.

### Efeitos colaterais já cobertos
- Aparece no extrato dos dois (é `completed`). Gráfico de fluxo já soma cash_in/cash_out → entrada de um lado, saída do outro, taxa 0. Resumo da dashboard (recebido/enviado hoje) já considera `completed`.

---

## Seção 3 — Arquitetura do modal (ModalProvider + form compartilhado)

### Dialog acessível
- `components/ui/dialog.tsx` via `npx shadcn add dialog` (radix-dialog): focus-trap, ESC, scroll-lock, `aria-modal`, overlay. Estilo glass (`glass-card`), animação `anim-pop`/overlay fade. Mobile: variante bottom-sheet (full-width, cantos superiores arredondados, sobe de baixo).

### Provider
- `components/modals/modal-provider.tsx` (client) — contexto com `{ sendOpen, receiveOpen }` + `openSend()`, `openReceive()`, `closeAll()`. Renderizado uma vez em `app/app/layout.tsx`, envolvendo o conteúdo. Hook `useModals()`.

### Forms compartilhados
- Extrair a lógica atual das páginas pra `components/enviar/enviar-form.tsx` e `components/receber/receber-form.tsx` (estado, fetch, validação, estados de sucesso/erro). 
- `app/app/enviar/page.tsx` e `/receber/page.tsx` passam a renderizar `<EnviarForm/>`/`<ReceberForm/>` dentro do layout glass já feito (fallback/deep-link).
- O modal renderiza o **mesmo** form dentro do `<Dialog>`. Prop opcional `onDone` (modal fecha; página mostra estado inline).

### Triggers
- Enviar/Receber na sidebar, bottom-nav e `acoes-rapidas` viram `<button>` que chama `openSend()`/`openReceive()` (em vez de `<Link>`). As rotas `/app/enviar` e `/app/receber` continuam acessíveis digitando a URL / refresh (fallback e deep-link), renderizando o mesmo form. `nav-items.ts` ganha um campo opcional `action?: 'send' | 'receive'` pra marcar quais itens abrem modal em vez de navegar.

---

## Seção 4 — UX dos modais

### Enviar (toggle externo/interno)
- Topo: segmented control **"PIX (outra conta)" | "Transferência interna"**.
- **PIX externo**: fluxo atual (chave PIX, valor, chave de segurança, preview de taxa).
- **Interno**:
  1. Input `@username` com lookup debounced (300ms) → `GET /api/usuarios/buscar`.
  2. Achou → card do destinatário (avatar de iniciais + nome + @username), badge **"Sem taxa"**.
  3. Valor (`.tnum`), com validação de saldo.
  4. Chave de segurança.
  5. Confirmar → `POST /api/transferencias/interna` (gera `idempotencyKey` no client, ex. `crypto.randomUUID()`).
  6. Sucesso: estado inline (ícone `anim-pop`, "R$X enviados para @fulano"), botão "Concluir" fecha modal + dispara refresh de saldo.
- Erros mapeados (saldo, limite, chave errada/bloqueada, destinatário inexistente, auto-transferência) com mensagem clara perto do campo.

### Receber
- Bloco 1 "Cobrança PIX": valor → gera QR (fluxo `createQrCode` atual) exibido no modal (QR + copia-e-cola + copiar).
- Bloco 2 "Receber interno": mostra **"seu @username"** com botão copiar — "peça pra te enviarem por aqui, sem taxa".

---

## Segurança / pontos críticos

- Transferência interna **atômica** (1 db.transaction): débito e crédito juntos, ou nada. Idempotência dupla (`:out`/`:in`) impede crédito duplicado em retry.
- Chave de segurança validada **server-side** (nunca confiar no client); lock após tentativas (reusa mecanismo existente).
- Lookup de username **não vaza PII** (só nome público + iniciais).
- Auto-transferência e destinatário não-aprovado bloqueados no servidor.
- Limite diário aplicado server-side.
- Username com lista de reservados pra evitar impersonação (ex. `@suporte`, `@ultrapay`).

## Arquivos (novos/alterados)

```
src/domain/username.ts                       CRIAR  — regras/validação/normalização
src/db/schema/users.ts                       MODIF  — + username, usernameChanged
src/db/migrate.ts (ou script)                MODIF  — migração + backfill idempotente
src/services/auth.ts                         MODIF  — signupSchema + signup com username
src/services/username.ts                     CRIAR  — alterarUsername, disponibilidade, buscar
src/services/transferencia-interna.ts        CRIAR  — orquestra a transferência
src/services/ledger.ts                       MODIF  — + internalTransfer (atômico, idempotente)
app/api/usuarios/disponivel/route.ts         CRIAR
app/api/usuarios/buscar/route.ts             CRIAR
app/api/transferencias/interna/route.ts      CRIAR
app/(auth)/cadastro/page.tsx                 MODIF  — campo @username + disponibilidade
app/app/config/seguranca/page.tsx            MODIF  — card troca de username (1x)
components/ui/dialog.tsx                      CRIAR  — shadcn radix dialog (glass)
components/modals/modal-provider.tsx         CRIAR  — contexto + render dos modais
components/enviar/enviar-form.tsx            CRIAR  — form compartilhado (externo + interno)
components/receber/receber-form.tsx          CRIAR  — form compartilhado (QR + interno)
app/app/enviar/page.tsx                      MODIF  — renderiza <EnviarForm/>
app/app/receber/page.tsx                     MODIF  — renderiza <ReceberForm/>
app/app/layout.tsx                           MODIF  — monta <ModalProvider>
components/app-shell/nav-items.ts            MODIF  — flag de ação modal
components/app-shell/sidebar.tsx             MODIF  — Enviar/Receber abrem modal
components/app-shell/bottom-nav.tsx          MODIF  — idem
components/dashboard/acoes-rapidas.tsx       MODIF  — Enviar/Receber abrem modal
```

## Fora de escopo
- Histórico/“pra” recente de transferências internas (pode vir depois; o extrato já cobre).
- Solicitar dinheiro (request money) — só receber via QR/@username por enquanto.
- Avatar com foto (só iniciais).

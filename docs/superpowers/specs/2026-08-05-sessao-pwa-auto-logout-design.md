# Sessão persistente no PWA + auto-logout configurável no navegador

Data: 2026-08-05
Status: aprovado, pronto para plano de implementação

## Problema

Quem instala o LaranjaPay na tela inicial do iPhone (Safari → Compartilhar → Adicionar à
Tela de Início) é deslogado a cada poucos dias. A causa não é inatividade: `src/lib/session.ts`
sela o cookie `ultrapay_session` com `TTL = 60 * 60 * 8` **absoluto** e nunca o renova. Oito
horas depois do login a sessão morre, mesmo com uso contínuo.

Existe também um logout por inatividade no cliente (`src/hooks/useIdleTimeout.ts`), com **5
minutos** hardcoded, desligado pelo checkbox "lembrar de mim" do login. São duas coisas
distintas expirando, e a que derruba quem usa o app todo dia é a primeira.

## Objetivo

1. No app instalado (PWA standalone), o usuário fica logado até sair manualmente.
2. No navegador, a sessão continua expirando sozinha.
3. O usuário liga/desliga esse logout automático e escolhe o tempo de inatividade, em
   `/app/config/seguranca`.

## Decisões tomadas

| Questão | Decisão |
| --- | --- |
| A preferência vale no PWA? | Não. PWA fica sempre logado; o toggle e o tempo controlam só o navegador. |
| Quanto dura o "sempre logado" do PWA? | 90 dias **deslizante** — cada uso renova. |
| Como o usuário escolhe o tempo? | Presets (15min / 30min / 1h / 4h / 8h) + campo livre em minutos. |

## Arquitetura

### Sessão deslizante

`SessionData` passa de `{ userId }` para:

```ts
export interface SessionData {
  userId?: string;
  /** 'app' = PWA standalone (TTL fixo de 90 dias); 'web' = navegador (TTL da preferência). */
  mode?: 'app' | 'web';
  /** TTL em segundos com que a sessão foi selada. */
  ttl?: number;
  /** epoch em segundos da última renovação — base da guarda de escrita. */
  renewedAt?: number;
}
```

Sessões antigas (sem esses campos) continuam válidas: `mode` ausente é lido como `'web'` e
`ttl` ausente cai no default de 8h. Nenhum usuário logado é derrubado pelo deploy.

A renovação vive no `authMiddleware` (`src/lib/auth-middleware.ts`), que já roda em todo
server fn autenticado. Regra: re-sela o cookie com o TTL cheio **apenas** se passou mais de 5%
do TTL desde `renewedAt`. Sem essa guarda, toda chamada emitiria um `Set-Cookie`.

Consequência: inatividade real passa a expirar a sessão de verdade, porque nada renova o
cookie enquanto o usuário não age.

### Distinguir app de navegador

Detecção no cliente, no momento do login:

```ts
const standalone =
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;
```

`loginFn` e `signupFn` (`src/lib/api/auth.functions.ts`) passam a receber esse booleano e o
repassam para `setSession`. `mode: 'app'` sela 90 dias; `mode: 'web'` sela o TTL da
preferência do usuário.

No iOS isso é confiável porque o PWA na tela inicial tem **cookie jar separado** do Safari:
o primeiro login dentro do app já chega com a flag correta, e a sessão do Safari não vaza
para lá nem o contrário.

Usuários hoje logados migram sozinhos: o `AppShell` envia o modo detectado na primeira
chamada após o carregamento e o middleware re-sela com o TTL certo.

Alternativas descartadas:

- **User-Agent**: o iOS não diferencia Safari de PWA standalone no UA.
- **`start_url: /app?src=pwa`**: o parâmetro some na primeira navegação interna e não
  sobrevive a um relogin.

### Preferência do usuário

Colunas novas em `users` (migration nova + entrada `idx`/`tag` em
`migrations/meta/_journal.json`):

```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS auto_logout_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS auto_logout_minutes integer NOT NULL DEFAULT 5;
```

O default é **5 minutos**, não 480: 5 é o que `useIdleTimeout` já aplicava. Usar 480 aqui
afrouxaria a sessão de todo mundo de 5 minutos para 8 horas sem ninguém pedir.

O TTL do cookie é uma segunda grandeza, derivada da preferência por `ttlFromPreferencia`, com
**piso de 8h** (`DEFAULT_WEB_TTL`). O piso existe porque "lembrar de mim" desliga só o timer
do cliente: sem ele, um cookie de 5 minutos derrubaria pelo servidor justamente quem pediu
para não ser desconectado. Quando a preferência passa de 8h, o cookie acompanha, até o teto
de 90 dias.

O valor é lido no login e **selado dentro do cookie** — não há query no banco a cada request.
Quando o usuário altera a configuração, a server fn re-sela a sessão na mesma resposta, então
a mudança vale imediatamente.

### Timer no cliente (somente web)

O hook `useIdleTimeout` **já existe** e é usado por `AppShell` e `PainelShell`; ele ganha um
segundo parâmetro `{ mode, enabled, minutes }` em vez de virar um hook novo. Três coisas o
desligam, nesta ordem: `mode === 'app'`, `enabled === false` e o legado `getRememberMe()` —
este último continua porque é uma escolha feita **antes** do login, quando ainda não há
preferência de conta para ler.

Enquanto a preferência não chegou do servidor, o hook mantém o padrão de 5 minutos.

O servidor é a autoridade sobre a sessão; o timer existe só para que uma aba aberta e parada
não continue parecendo logada com um cookie já morto.

### UI

Card "Sessão" em `/app/config/seguranca` (`src/routes/app.config.seguranca.tsx`):

- switch **Logout automático por inatividade**;
- presets 15min / 30min / 1h / 4h / 8h;
- campo livre em minutos, aceitando de 5 a 43200 (30 dias);
- nota fixa: "no app instalado você continua logado até sair manualmente";
- aviso visível quando o valor escolhido passa de 24h.

Server fn `setAutoLogoutFn`, com `.middleware([authMiddleware])`, valida o range no servidor
(o limite do input é conveniência, não segurança) e re-sela a sessão.

## Erros e casos de borda

- **Range inválido** → `DomainError('INVALID_AUTO_LOGOUT')`; a UI mostra a mensagem sem
  alterar o valor salvo.
- **Toggle desligado** → o TTL da web vira o teto de 90 dias, igual ao do app. O usuário está
  pedindo exatamente isso; o aviso de 24h cobre a comunicação do risco.
- **Sessão selada antiga** → lida como `mode: 'web'`, `ttl: 480min`, e renovada no primeiro
  request.
- **Logout manual** → `clearSession()` continua apagando o cookie nos dois modos.
- **Tolerância de relógio do iron**: `timestampSkewSec` é 60s, então a sessão só é recusada
  em `ttl + 60s`. Irrelevante para TTLs de horas ou dias; documentado porque um teste de
  expiração ingênuo passa a impressão de que o TTL não é respeitado.
- **Safari e storage**: o cap de 7 dias do ITP atinge storage gravável por script
  (`localStorage`, `document.cookie`), não o cookie `HttpOnly` first-party emitido pelo
  servidor. Mesmo se o Safari encurtasse a validade, a renovação deslizante a cada abertura
  do app restaura o prazo.

## Testes

- `src/lib/session.test.ts`: seal/unseal por modo, expiração no TTL certo, sessão adulterada
  rejeitada, sessão legada sem `mode`/`ttl` lida com os defaults.
- Middleware: renova quando passou dos 5% do TTL, não renova antes.
- Service da preferência: aceita o range válido, rejeita 4 e 43201, persiste e re-sela.
- `useIdleTimeout`: dispara no tempo configurado, reseta a contagem na atividade, no-op em
  modo app, com toggle desligado e com "lembrar de mim" marcado.

## Risco declarado

O ajuste permite até 30 dias de sessão no navegador. Num gateway de pagamento isso é uma
janela longa num aparelho potencialmente compartilhado. Mitigação acordada: default fica em
8h e a tela avisa acima de 24h — a escolha final é do usuário.

## Fora de escopo

- Lista de sessões ativas e revogação remota por dispositivo.
- Invalidação de todas as sessões na troca de senha.
- Ajuste equivalente para o painel `/admin`.

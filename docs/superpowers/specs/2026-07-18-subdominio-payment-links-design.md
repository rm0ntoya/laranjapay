# Subdomínio próprio para links de pagamento

Data: 2026-07-18

## Problema

Hoje todo link de pagamento é `laranja.site/pay/{slug}`. Usuários querem um subdomínio próprio (ex: `joao.laranja.site`) pra dar identidade de marca aos links gerados, sem sair da infraestrutura da LaranjaPay (não é domínio customizado externo — esse é um projeto separado, fora de escopo aqui).

## Formato final

`{subdomain}.laranja.site/pay/{slug}` — mantém o path `/pay/` existente, só troca o host. Minimiza mudança de rota.

Usuário sem subdomínio configurado continua com `laranja.site/pay/{slug}` normalmente — subdomínio é opt-in, nunca obrigatório.

## Schema

Nova coluna em `users` (`src/db/schema/users.ts`), mesmo padrão de `username`:

```ts
paymentSubdomain: text('payment_subdomain').unique(),
```

Sem tabela `tenants` separada — é 1:1 com o usuário, uma coluna resolve.

Migration Drizzle gerada normalmente (`drizzle-kit generate`), aplicada manual pós-deploy como todas as outras (ver [[prod-deploy-nao-roda-migrations]]).

## Validação do subdomínio

Regex: `^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])?$`
- 3 a 30 caracteres
- `a-z0-9-` apenas, sem hífen no início/fim
- Lista de reservados bloqueada (case-insensitive): `api`, `mcp`, `www`, `app`, `admin`, `mail`, `smtp`, `ftp`, `laranja`, `laranjapay`, `suporte`, `blog`, `docs`, `status`
- Unicidade checada contra `users.payment_subdomain` (constraint `unique` no banco é a garantia final; validação em server function é UX)

Usuário pode trocar o subdomínio livremente, quantas vezes quiser. Trocar não afeta os `slug`s dos links (o slug continua sendo o identificador do link em `payment_links`; o subdomínio é resolvido a partir do dono do link, não armazenado por link). Consequência: um link compartilhado com o subdomínio antigo passa a dar 404 assim que o usuário troca (ver seção Erros).

## Resolução de host (server-side)

Ponto único: `src/server.ts`, dentro do `fetch` handler, antes de chamar `getServerEntry()` (mesmo lugar que já aplica `SECURITY_HEADERS`).

1. Lê `request.headers.get('host')`.
2. Se o host termina em `.laranja.site` e o subdomínio extraído não está na lista de reservados, injeta um header interno na request clonada: `x-payment-subdomain: {subdomain}`.
3. Se o host é exatamente `laranja.site` (ou `www.laranja.site`, ou domínio de dev/preview), não injeta nada — comportamento atual inalterado.

A rota `src/routes/pay.$slug.tsx` (loader/server function que já busca o `payment_links` pelo slug) passa a:
1. Ler o header `x-payment-subdomain` (via TanStack Start request context).
2. Se presente: buscar o usuário dono desse `payment_subdomain`. Se não existir → 404. Se existir, comparar `paymentLinks.userId` contra esse usuário — se não bater → 404.
3. Se ausente: comportamento atual, sem checagem extra.

Isso garante que `outro-user.laranja.site/pay/slug-do-joao` nunca resolve, mesmo que `slug-do-joao` seja válido.

## UI de configuração

Nova seção em Configurações do painel (mesma área de dados da conta / `username`), campo texto com:
- Validação em tempo real client-side (regex) + debounce check de disponibilidade via server function (`checkPaymentSubdomainAvailable`)
- Preview ao vivo do link resultante (`{valor-digitado}.laranja.site`)
- Server function `updatePaymentSubdomain(subdomain: string)`: revalida regex + reservados + unicidade server-side (nunca confia só no client), persiste em `users.payment_subdomain`

## Geração de link

`src/routes/app.links.index.tsx:51`, hoje:
```ts
navigator.clipboard?.writeText(`${origin}/pay/${slug}`);
```

Passa a checar `currentUser.paymentSubdomain` (já disponível via contexto de auth carregado na rota `app.*`):
```ts
const host = currentUser.paymentSubdomain
  ? `https://${currentUser.paymentSubdomain}.laranja.site`
  : origin;
navigator.clipboard?.writeText(`${host}/pay/${slug}`);
```
Mesma lógica se aplica em qualquer outro lugar do código que hoje monta a URL do link (buscar por `${origin}/pay/` e usos equivalentes na hora de implementar).

## Erros e edge cases

| Caso | Comportamento |
|---|---|
| Subdomínio não pertence a ninguém | 404 |
| Subdomínio pertence a outro usuário, slug não é dele | 404 |
| Usuário sem subdomínio configurado | Link normal em `laranja.site/pay/slug`, sem mudança |
| Subdomínio reservado tentado no cadastro | Rejeitado na validação (client + server), mensagem de erro |
| Subdomínio já em uso por outro usuário | Rejeitado na validação (server, unique constraint como última linha de defesa) |
| Usuário troca subdomínio | Efetivo imediatamente; links antigos com host anterior passam a 404 |

## Infra (fora do código, ação manual do usuário)

Pré-requisito de deploy, não faz parte da implementação:

1. Vercel dashboard → Project → Domains → adicionar `*.laranja.site`
2. DNS do domínio `laranja.site` (provider atual — confirmar qual) → registro `CNAME *.laranja.site → cname.vercel-dns.com` (ou o que o Vercel instruir na tela de adicionar domínio)
3. Certificado SSL wildcard emitido automaticamente pela Vercel após verificação — sem ação extra

## Fora de escopo

- Domínio customizado externo do usuário (ex: `pagamentos.empresadele.com`) — projeto separado, arquitetura diferente (precisa API de domains por projeto + verificação DNS individual)
- Qualquer conteúdo em `{subdomain}.laranja.site/` (raiz, sem `/pay/...`) — não faz parte deste escopo, comportamento da raiz do subdomínio não é definido aqui

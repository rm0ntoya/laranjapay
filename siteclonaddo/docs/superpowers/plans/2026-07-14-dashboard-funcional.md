# Dashboard Funcional — Implementation Plan (Port UI → App Real)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer a dashboard bonita (mockup `siteclonaddo/`) virar 100% funcional, portando sua apresentação para dentro do app real TanStack Start (`/Users/r.montoya/projetos/ultrapay`, raiz `src/`), reusando os server functions/services/schema já seguros e testados — sem reescrever backend, sem vazar dados, preservando toda a segurança e os toggles de admin.

**Architecture:** O app real já é totalmente funcional: cada rota `src/routes/app.*.tsx` já está fiada a server functions endurecidos (auth iron-session, KYC gate, GGPix/OnlyUp, webhooks HMAC). Portar = para cada rota, **substituir a apresentação** (JSX/estilo) pela versão polida da página-mock equivalente, **trocando as fake stores do mock pelas chamadas reais** (`Route.useLoaderData()` + `useMutation` + server fn `{data}`), mantendo intactas as invariantes de segurança. O mock é Vite+react-router+PainelShell; o host é TanStack Router file-based + `AppShell` + `ui-pro`. A ponte de design (Fase 0) traz o vocabulário visual do mock para o host uma vez; cada tela depois só compõe.

**Tech Stack:** React 19, TanStack Start (`createServerFn`, `createFileRoute`), TanStack Router, TanStack Query, Drizzle + postgres/Neon, Zod, Tailwind, shadcn (`@/components/ui/*`) + camada própria `@/components/ui-pro/*`, sonner (toasts), lucide-react, motion/react.

## Global Constraints

- Trabalhar **somente** na branch `painel-cinematografico`. NUNCA `git push`, NUNCA `vercel deploy`, NUNCA rodar migrations contra DB de produção, NUNCA acionar provider de pagamento real. Verificação = `npx tsc --noEmit` + `npm run build` + `npm test` (vitest; muitos testes skipam sem DATABASE_URL — isso é baseline, não regressão) + smoke local quando aplicável.
- **Auth é server-side via cookie de sessão** (`ultrapay_session`, iron-session, httpOnly+secure(prod)+sameSite lax, `SESSION_SECRET>=32`). Server fns resolvem o usuário via `getUserId()`; **o cliente NUNCA envia userId**. Mutating server fns recebem `{ data: ... }`.
- **NUNCA** retornar/selecionar `passwordHash` para o cliente.
- **Gating é server-side.** UI nunca decide sozinha KYC/limites/saldo; `kycRequired`/`kycApproved` são só dicas de exibição. Nunca burlar `assertVerified`/`assertKycApproved` em receber/sacar/enviar/transferir.
- **Dinheiro se move só via webhook** (`creditCashIn`) e via `debitCashOut`→webhook (`completeCashOut`). Proibido creditar/debitar no cliente. Receber deve **poller `getCobrancaStatusFn`**, nunca assumir pago (o mock usa um `setPaid(true)` cosmético — descartar).
- **`criarEnvioFn` exige `idempotencyKey` UUID estável** (um por intenção, reusado em retry) + `securityKey` (PIN 6 dígitos) + `totpToken` quando 2FA ligado.
- **Nunca expor o nome do provider** (`onlyup`/`ggpix`) ao usuário — labels são "PIX Principal"/"PIX Plus".
- Preservar rate limits (signup 5/60s, login 10/60s, envio 20/60s, transfer 10/60s), dummy-hash anti-timing no login, `recordLoginEvent`/emails best-effort, `aceiteTermos: literal(true)`, e `adminAudit` em toda escrita admin.
- Toggle global de KYC (`platform_settings.kyc_enabled`, default OFF) é a única fonte; respeitado por `assertKycApproved`/`startKyc`/`getVerificationStatusFn`. **Wallet-disable NÃO existe nesta branch** (ver Fase 5, Task L2).
- Wallet enum é `'onlyup' | 'ggpix'` em todo o código; saldo é por-carteira (cada carteira só saca o que recebeu). Não introduzir spend cross-wallet.

---

## Porting Playbook (recipe reutilizável — referenciada por toda tela)

Cada "Task de tela" abaixo = **aplicar este Playbook** com inputs concretos (rota host, página-mock, server fns, mapeamento de campos, gotchas de segurança). O Playbook é a mecânica idêntica; os inputs por-tela o tornam executável sem reler outra task.

**P1. Localizar par.** Rota host `src/routes/<rota>.tsx` ↔ página-mock `siteclonaddo/src/pages/<Page>.tsx` (tabela na Fase 1+). Ler ambos.

**P2. Extrair apresentação do mock.** Copiar o JSX/estilo da página-mock para o componente da rota host, **removendo**: `import PainelShell`, o wrapper `<PainelShell title=...>` (o host já provê `AppShell` via `app.tsx`), e qualquer `react-router` (`Link`→`@tanstack/react-router` `Link`, `useNavigate`→`useRouter().navigate`).

**P3. Trocar dados fake por reais.** Remover imports de `../lib/*-store` (fake `useSyncExternalStore`) e mock data. Para **leitura**: usar `loader: () => <listarFn>()` + `const data = Route.useLoaderData()`. Para **escrita**: `useMutation({ mutationFn: (v) => <fn>({ data: v }), onSuccess: () => { toast.success(...); qc.invalidateQueries({queryKey:[...]}); }, onError: () => toast.error(...) })`. Server fns e assinaturas exatas vêm do bloco "Server fns" de cada task.

**P4. Preservar segurança.** Não enviar userId. Não gate no cliente. Para money: idempotencyKey estável, PIN+2FA quando exigido, poll de status. Labels de carteira "PIX Principal"/"PIX Plus".

**P5. Reconciliar design.** Mapear glass-card do mock → `@/components/ui-pro/*` (`PageHeader`, `StatCard`, `TrendChart`, `EmptyState`, `DataTable`, `SegmentedControl`, `SkeletonBlock`) quando houver equivalente; senão usar o componente-ponte da Fase 0 (`@/components/ui-pro/glass/*`). Banners: usar os assets já copiados em `siteclonaddo/public/images/*` → mover para `public/images/*` do host (Fase 0 Task 0.3).

**P6. Verificar.** `npx tsc --noEmit` limpo; `npm run build` limpo; rodar os testes do subsistema tocado (`npm test -- <arquivo>.test.ts`); se a tela tem server fn com teste, ele deve continuar verde. Screenshot Playwright local quando a tela renderiza sem DB.

**P7. Commit.** `git add <arquivos> && git commit` (mensagem `feat(app): porta UI <tela> reusando <fn>`). Atualizar ledger `.superpowers/sdd/progress.md`.

**Definition of done por tela:** rota host renderiza a UI polida; toda leitura/escrita passa por server fn real; tsc+build verdes; testes do subsistema verdes; nenhuma invariante de segurança quebrada; ledger atualizado.

---

## File Structure

- **Ponte de design (novo, host):** `src/components/ui-pro/glass/` — `GlassCard.tsx`, `GlassStat.tsx`, `SectionLabel.tsx`, `Banner.tsx` (vocabulário visual do mock reimplementado com os tokens do host). Uma responsabilidade: dar às rotas portadas o look do mock sem arrastar `PainelShell`/react-router.
- **Assets:** `public/images/*.png` (mover de `siteclonaddo/public/images/`).
- **Rotas host tocadas:** `src/routes/app.*.tsx` (uma por tela, apresentação substituída), `src/routes/auth.tsx`, `src/routes/configurar-conta.tsx`, `src/routes/onboarding.*.tsx`, `src/routes/{termos,privacidade,docs}.tsx`.
- **Shell:** `src/components/app/AppShell.tsx` (só se o NAV precisar refletir a nova IA — reusar `ManagerDialog`/`NotificationBell`/`ProfileMenu` existentes; NÃO recriar os do mock).
- **Não criar backend novo.** Nenhum arquivo em `src/lib/api/*` ou `src/services/*` é criado exceto onde uma tela-mock exige um server fn inexistente (cada caso é uma task explícita que primeiro confirma a ausência com grep).

---

## Fase 0 — Fundação (infra aditiva, não quebra nada)

### Task 0.1: Baseline verde documentado

**Files:** none (captura). **Interfaces:** produz `baseline.log` com estado tsc/build/test pré-mudança.

- [ ] **Step 1:** Rodar `npx tsc --noEmit`, `npm run build`, `npm test 2>&1 | tail -40` na raiz. Registrar contagens exatas (erros tsc esperado 0; build ok; testes: N pass / M fail / K skip). Esse é o "verde" de referência — qualquer regressão além disso bloqueia.
- [ ] **Step 2:** Anotar no ledger a baseline. Commit não necessário (captura).

### Task 0.2: Ponte de design `ui-pro/glass`

**Files:** Create `src/components/ui-pro/glass/{GlassCard,GlassStat,SectionLabel,Banner}.tsx` + `index.ts`. **Interfaces:** Produces `GlassCard`, `GlassStat`, `SectionLabel`, `Banner` — usados por todas as telas portadas.

- [ ] **Step 1:** Ler `siteclonaddo/src/components/painel/*` e as classes glass recorrentes (`bg-black/40 backdrop-blur-xl border border-white/[0.08] rounded-3xl`). Ler `src/components/ui-pro/*` para casar tokens/tema do host.
- [ ] **Step 2:** Implementar os 4 componentes como wrappers finos Tailwind (sem estado, sem react-router, sem PainelShell). `Banner` aceita `{ src, alt, orientation?: 'horizontal'|'vertical' }`.
- [ ] **Step 3:** `npx tsc --noEmit` limpo; `npm run build` limpo (aditivo, nenhuma rota usa ainda).
- [ ] **Step 4:** Commit `feat(ui-pro): ponte glass para telas portadas`.

### Task 0.3: Mover assets de banner para o host

**Files:** copiar `siteclonaddo/public/images/*.png` → `public/images/*.png`.

- [ ] **Step 1:** `cp siteclonaddo/public/images/*.png public/images/` (host). Confirmar `public/laranjapay-icon.png` existe (Shell usa).
- [ ] **Step 2:** `npm run build` limpo. Commit `chore(assets): banners do painel para o host`.

---

## Fase 1 — Essenciais (auth → dashboard → receber → sacar)

Ordem exigida pelo usuário: criar conta → verificar → logar → receber → sacar. Toggle KYC do admin preservado.

### Task 1.1: Auth público (login + cadastro) — `src/routes/auth.tsx`

**Server fns (já existem):** `loginFn({data:{identifier,password}})`, `signupFn({data:{email,cpf,password,username,fullName?,whatsapp?,ramoAtuacao?,site?,aceiteTermos:true,referralCode?}})`, `getUserIdFn()` (beforeLoad redirect). **Mock:** `siteclonaddo/src/pages/AuthPage.tsx`.

- [ ] **Step 1 (teste):** `npm test -- src/lib/api/auth.functions.test.ts` deve estar verde antes e depois (não tocamos backend).
- [ ] **Step 2:** Aplicar Playbook P1–P7. Substituir a apresentação de `auth.tsx`/`AuthCard.tsx`/`RegisterWizard.tsx` pelo visual do `AuthPage.tsx` mantendo o wiring `loginFn`/`signupFn` e o `beforeLoad` que redireciona logado→`/app`.
- [ ] **Step 3:** Garantir `aceiteTermos` marcado, links para `/termos` e `/privacidade`. Não enviar userId. Rate-limit intacto (server).
- [ ] **Step 4:** tsc+build verdes; `npm test -- src/lib/api/auth.functions.test.ts src/services/auth.test.ts` verde.
- [ ] **Step 5:** Commit.

### Task 1.2: Verificação de conta + KYC + onboarding

**Server fns (já existem):** `getVerificationStatusFn()`, `startKycFn()`, `kycStatusFn()`, `contestarKycFn({data})`, `salvarEnderecoFn`, `salvarPerfilFn`, `getCadastroStatusFn`, `validateSetupTokenFn`, `completeSetupFn`. **Rotas:** `configurar-conta.tsx`, `onboarding.index.tsx`, `onboarding.retorno.tsx`. **Mock:** parte de `SegurancaPage.tsx` (status) + fluxo de verificação.

- [ ] **Step 1:** Confirmar toggle: `getVerificationStatusFn` retorna `kycApproved = !kycEnabled || status==='approved'`. UI mostra "Verificado" quando KYC global OFF (respeitar). `startKycFn` retorna `{url:null,alreadyApproved:true}` quando OFF — a UI não deve abrir Didit nesse caso.
- [ ] **Step 2:** Portar apresentação do onboarding/configurar-conta preservando: token de setup single-use, auto-login pós-setup, poll de `kycStatusFn`.
- [ ] **Step 3:** tsc+build verdes; `npm test -- src/lib/api/kyc.functions.test.ts` verde (lembrar: o teste faz `setKycEnabled(testDb,true)`).
- [ ] **Step 4:** Commit.

### Task 1.3: Dashboard `/app` — `src/routes/app.index.tsx`

**Server fn:** `getDashboardFn()` → `{ user, saldoPorCarteira: {onlyup,ggpix}, kycRequired, ... }`. **Mock:** `PainelPage.tsx`.

- [ ] **Step 1:** Aplicar Playbook. `loader: () => getDashboardFn()`; `const {user, saldoPorCarteira, ...} = Route.useLoaderData()`. Labels "PIX Principal"(onlyup)/"PIX Plus"(ggpix) — nunca o nome do provider.
- [ ] **Step 2:** Barra de meta/Conquistas e saldo: usar dados reais do loader; nada de fake store.
- [ ] **Step 3:** `pendingComponent` (skeleton) + `errorComponent` (router.invalidate) preservados.
- [ ] **Step 4:** tsc+build verdes; `npm test -- src/lib/api/dashboard.functions.test.ts` verde. Commit.

### Task 1.4: Receber — `src/routes/app.receber.tsx`

**Server fns:** `criarCobrancaFn({data:{valorReais,descricao?,payerName?,payerDocument?,wallet,feeMode}})`, `calcularTaxaFn`, `getCobrancaStatusFn({data:{id}})`, `getWalletBalancesFn`, `getWalletFeesFn`. **Mock:** `ReceberPage.tsx`.

- [ ] **Step 1 (segurança crítica):** DESCARTAR o `setPaid(true)` cosmético do mock. Após `criarCobrancaFn`, exibir QR e **poller `getCobrancaStatusFn`** até `paid`; só então mostrar a tela de aprovado. Nunca assumir pagamento no cliente.
- [ ] **Step 2:** `calcularTaxaFn` debounced no preview. `assertVerified` é server-side; UI mostra aviso se `getVerificationStatusFn` indicar bloqueio, mas não é o gate.
- [ ] **Step 3:** Min R$5 por carteira (validação de UX espelha `WALLET_MIN_CENTS`, mas server valida). Labels de carteira corretos.
- [ ] **Step 4:** tsc+build verdes; `npm test -- src/lib/api/cobranca.functions.test.ts src/services/cobranca.test.ts` verde. Commit.

### Task 1.5: Enviar/Sacar + Transferir + Saque Automático

**Server fns:** `criarEnvioFn({data:{valorReais,pixKey,pixKeyType,recipientName,recipientDocument?,securityKey,totpToken?,idempotencyKey,wallet}})`, `status2faFn`, `criarTransferenciaInternaFn({data})`, `getAutoWithdrawalFn`, `saveAutoWithdrawalFn`. **Mock:** `EnviarPage.tsx`, `TransferirPage.tsx`, `SaqueAutomaticoPage.tsx`. **Rotas:** `app.enviar.tsx`(stub→modal via `TransferModals.tsx`), `app.transferir.tsx`, `app.saque-automatico.tsx`.

- [ ] **Step 1 (segurança crítica):** `idempotencyKey = idempRef.current ??= crypto.randomUUID()` — um por intenção, reusado em retry, NUNCA por keystroke. Coletar `securityKey` (PIN 6 díg) + `totpToken` quando 2FA ligado (`status2faFn`).
- [ ] **Step 2:** Decidir enviar: manter UX de modal (`TransferModals`) OU promover a página. Recomendo **reusar `TransferModals`** (já fiado e seguro) e vestir com o visual do `EnviarPage`. `app.transferir.tsx` usa `SecurityKeypad`.
- [ ] **Step 3:** Saque automático: `useQuery(getAutoWithdrawalFn)` + `useMutation(saveAutoWithdrawalFn)`. Deixar claro que auto-withdraw não pede PIN (pré-autorizado pela regra) — não coletar PIN aqui.
- [ ] **Step 4:** tsc+build verdes; `npm test -- src/lib/api/envio.functions.test.ts src/services/envio.test.ts` verde. Commit.

---

## Fase 2 — Vendas (aplicar Playbook; server fns já existem)

Cada task = Playbook + os server fns abaixo. Testes do subsistema devem ficar verdes.

- [ ] **Task 2.1 Link de pagamento** — `app.links.index.tsx`↔`LinkPagamentoListaPage`, `app.links.novo/$linkId`↔`LinkPagamentoPage`. Fns: `payment-link.functions.ts` (`listarLinksFn`, `criarLinkFn`, `atualizarLinkFn`, `removerLinkFn`, `getLinkFn`), `product.functions.ts`/`checkout-fields` para os packs. Gotcha: no template "creator" com N preços, travar valor livre e permitir N entregas (regra já modelada no mock — fiar aos campos reais do link).
- [ ] **Task 2.2 Cobrar Email** — `app.cobrar-email.tsx`↔`CobrarEmailPage`. Fns: `cobranca-email.functions.ts` (`enviarCobrancaEmailFn`, histórico).
- [ ] **Task 2.3 Cobrar WhatsApp** — `app.cobrar-whatsapp.tsx`↔`CobrarWhatsAppPage`. Fns: `cobranca-whatsapp.functions.ts`.
- [ ] **Task 2.4 Produtos** — `app.produtos.index/$id`↔`ProdutosPage`/`ProdutoDetalhePage`. Fns: `product.functions.ts` (`listarProdutosFn`, `criarProdutoFn`, `atualizarProdutoFn`, `arquivarProdutoFn`, ofertas). Trocar `produtos-store.ts` fake pelas fns reais.
- [ ] **Task 2.5 Meus Fluxos** — `app.meus-fluxos.index/$funnelId`↔`MeusFluxosPage`/`FunilEditorPage`. Fns: `funnel.functions.ts` (`listFunnelsFn`, `createFunnelFn`, tabs). Trocar `fluxos-store.ts` fake. **Nota:** confirmar `app.fluxos.*` é legado (Fase 5 Task L1) antes; portar sobre `meus-fluxos`.
- [ ] **Task 2.6 Extrato** — `app.extrato.index`↔`ExtratoPage` (+ `app.extrato.$id` sem mock: manter/vestir o detalhe existente). Fns: `extrato.functions.ts`. Comprovante de papel do mock é cosmético; dados reais.
- [ ] **Task 2.7 Relatórios** — `app.relatorios.tsx`↔`RelatoriosPage`. Fns: `relatorios.functions.ts`. Trocar os números fake pelos agregados reais.

## Fase 3 — Comunidade

- [ ] **Task 3.1 Contatos** — `app.contatos.tsx`↔`ContatosPage`. Fns: `contatos.functions.ts` (`listarContatosFn`, `criarContatoFn`, `removerContatoFn`). Padrão loader + async+refresh (não react-query) já usado. Trocar `contatos-store.ts` fake.
- [ ] **Task 3.2 Inscritos** — `app.inscritos.tsx`↔`InscritosPage`. Fns: `link-subscriber.functions.ts` (`listarInscritosFn`, `listarLinksComInscritosFn`). Read-only.
- [ ] **Task 3.3 Afiliados** — `app.afiliados.tsx`↔`AfiliadosPage`. Fns: `affiliate.functions.ts` (`getMeuAfiliadoFn`, `listarMinhasComissoesFn`, `listarMeusSaquesFn`, `solicitarSaqueFn`, `listarMinhasTransacoesDemoFn`). Preservar min de saque e modo demo server-side.
- [ ] **Task 3.4 Conquistas** — `app.conquistas.tsx`↔`ConquistasPage`. Fns: `achievements.functions.ts`. Tiers/total do server (não constante fake `TOTAL_RECEBIDO`). Manter SideRays.

## Fase 4 — Conta

- [ ] **Task 4.1 API** — `app.api.tsx`/`app.api.$appId.tsx`↔`ApiPage`/`ApiAppDetalhePage`. Fns: `apps.functions.ts` (`listAppsFn`, `createAppFn`, `toggleAppFn`, `rollCredentialsFn`, `updateAppFn`, `getAppStatsFn`). **Segurança:** client_secret/signing_key mostrados uma vez só (reveal dialog); nunca re-exibir. Trocar `api-apps-store.ts` fake.
- [ ] **Task 4.2 Lembretes** — `app.config.lembretes.tsx`↔`LembretesPage`. Fns: `cobranca-reminders.functions.ts`.
- [ ] **Task 4.3 Meu WhatsApp** — `app.config.whatsapp.tsx`↔`MeuWhatsAppPage`. Fns: `user-whatsapp.functions.ts` (`statusConexaoWhatsappFn`, `iniciarConexaoWhatsappFn`, `desconectarWhatsappFn`). QR real via `/api/user-whatsapp/qr` (descartar QR fake do mock).
- [ ] **Task 4.4 Segurança** — `app.config.seguranca.tsx`↔`SegurancaPage`. Fns: `seguranca.functions.ts` + `two-factor.functions.ts` (senha, 2FA setup/disable, PIN, avatar `uploadAssetFn`, comunicados, logout-all, contestar KYC). Padrão react-query useMutation. **Nunca** vazar segredos; 2FA recovery codes uma vez só.
- [ ] **Task 4.5 Ajuda** — `app.ajuda.tsx`↔`AjudaPage`. Fns: `suporte.functions.ts` (`criarTicketFn`, FAQ), `faqs` de mock-data → fonte real se houver, senão manter estático.
- [ ] **Task 4.6 Falar com gerente** — reusar `ManagerDialog` do host (já existe no `AppShell`); descartar o `ManagerDialog` recriado no mock.

## Fase 5 — Público + Limpeza + Gaps

- [ ] **Task 5.1 Termos/Privacidade/Docs** — `termos.tsx`/`privacidade.tsx`↔`TermosPage`/`PrivacidadePage` (vestir com o novo look, conteúdo legal real do host `terms-data.ts`/`privacy-data.ts` — NÃO substituir texto legal por placeholder). `docs.tsx` (API pública) ↔ `DocsPage` do mock: reconciliar (mock fez `/docs` público; host tem `app.docs-parceiro` gated). Decisão: portar look do `DocsPage` para `docs.tsx` público, manter `app.docs-parceiro` gated separado.
- [ ] **Task L1 (limpeza) `app.fluxos.*`** — confirmar legado (sem NAV, sem mock, overlap com `meus-fluxos`). Se confirmado morto: remover as 3 rotas. Se vivo (algum caller): documentar e manter. Scanner: grep por `to="/app/fluxos"` e imports de `flow.functions`.
- [ ] **Task L2 (limpeza) `app.bots.*`** — idem: confirmar legado/oculto. Grep por `/app/bots` na NAV e callers de `telegram-bot.functions`. Remover só se comprovadamente morto.
- [ ] **Task L3 (GAP) Wallet-disable** — o backend de desativar carteira NÃO existe nesta branch (só toggle KYC). Escanear o worktree `~/.claude/worktrees/carteira-asaas` + branches `crypto-wallets`/`receber-multimoeda`. **Se** o toggle de carteira estiver implementado lá e portável limpo (schema `platform_settings` + filtro em `getSaldoPorCarteira`/`getDashboardFn` + admin fn com `adminAudit`), portar como tarefa dedicada com testes. **Senão**, documentar como gap explícito (não fingir no cliente). Requisito do usuário: carteira desativada some para o usuário — implementar SÓ server-side (filtrar no `getDashboardFn`/`getSaldoPorCarteira`), nunca esconder só na UI.

---

## Lista de Testes (por funcionalidade)

Reusar os testes existentes (`*.functions.test.ts`, `services/*.test.ts`) como rede — devem ficar verdes após cada porte (a apresentação muda, o contrato não). Além disso:

**Auth/Conta:** signup (CPF e CNPJ válidos; dup email/username→conflito; aceiteTermos obrigatório; rate-limit); login (email e username; senha errada→null sem revelar campo; suspenso→inválido; dummy-hash timing); logout limpa cookie; sessão expira 8h; passwordHash nunca no payload; setup-token single-use + auto-login.
**KYC/Toggle:** KYC OFF → signup/receber/sacar não bloqueiam, status="Verificado"; KYC ON → não-aprovado bloqueado server-side em receber/sacar/enviar; `startKyc` OFF retorna alreadyApproved; admin toggle grava `adminAudit`.
**Receber:** criar cobrança gera QR + linha `cobrancas` pending; taxa travada; min R$5; webhook PAID credita via `creditCashIn` (transacoes+ledger+contas) e só então status=paid; poll de status reflete; nunca credita no cliente.
**Sacar/Enviar:** idempotencyKey estável dedupe (mesma key→uma transação); PIN errado→SecurityKeyError sem debitar; saldo insuficiente→InsufficientFundsError rollback; sem cross-wallet; 2FA exigido quando ligado; provider error→reverseCashOut; webhook finaliza (complete/reverse). Auto-withdraw best-effort não pede PIN, varre só a carteira gatilho.
**Transferir interno:** KYC+PIN+2FA+rate-limit; debita onlyup.
**Vendas/Comunidade/Conta:** cada CRUD (links, produtos, funis, contatos, afiliados, api-apps) — criar/listar/atualizar/remover via server fn real; ownership (usuário só vê o seu); segredos de API mostrados uma vez.
**Regressão global:** `npx tsc --noEmit` 0 erros; `npm run build` ok; `npm test` sem regressão além da baseline.

---

## Self-Review

**Cobertura da spec:** criar conta (1.1), verificar (1.2), logar (1.1), receber (1.4), sacar (1.5) — cobertos e primeiro. Admin toggles que afetam a dashboard: KYC (1.2/1.3, preservado); wallet-disable (L3, gap honesto). "Reaproveitar tudo / cortar código morto": Playbook reusa 100% dos server fns; L1/L2 removem legado (fluxos/bots) só com prova. Segurança/sem vazar: Global Constraints + testes dedicados. Todas as telas mapeadas (Fases 1–5).

**Placeholders:** money flows e auth têm passos concretos com nomes de fn reais. Fases 2–4 usam o Playbook (mecânica idêntica, DRY) + inputs concretos por tela (fn reais, gotchas) — executável sem reler.

**Consistência de tipos:** server fns nomeados conforme os arquivos reais escaneados (`*.functions.ts`); mutating fns sempre `{data}`; wallet enum `'onlyup'|'ggpix'`.

**Gaps conhecidos e honestos:** (a) wallet-disable backend ausente nesta branch → L3; (b) `app.fluxos.*`/`app.bots.*` legado a confirmar → L1/L2; (c) verificação runtime end-to-end de dinheiro/DB não é possível offline sem DB de teste seguro — verificação é tsc/build/testes-unitários/smoke, declarada como tal.

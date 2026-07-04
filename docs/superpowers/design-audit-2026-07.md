# Auditoria visual — Dashboard `/app/*` (2026-07)

**Escopo:** Plano 5, Task 1. Auditoria honesta do estado de produção atual de todas as páginas `/app/*`, logado com a conta dedicada `dashboard-audit@laranja.site` (KYC aprovado, ~19 transações seed, saldo ~R$7.246). Screenshots mobile (390×844) e desktop (1440×900) de cada página em `docs/superpowers/design-audit-screenshots/`.

**Metodologia:** navegação real via Playwright, screenshot full-page em cada breakpoint, leitura visual de cada imagem, checagem do console do navegador (achou 2 bugs reais, não só estéticos — ver seção de achados críticos). Páginas de detalhe que dependiam de um registro existente (`links.$id`, `api.$appId`) foram puladas quando a conta não tinha nenhum registro daquele tipo — não foram inventados IDs falsos.

## Como ler os escores

5 eixos, 0–2 cada, total 0–10: **hierarquia visual**, **densidade de informação útil**, **estados** (vazio/erro/loading — loading e erro não foram testados via devtools, só o que apareceu naturalmente; erro real de console é reportado à parte quando encontrado), **consistência com o design system**, **microinterações**. O "problema nº1" é o achado mais específico e acionável de cada página, não uma média vaga.

---

## Tabela de notas

| Página | Hierarquia | Densidade | Estados | Consistência | Microint. | **Total /10** | Problema nº1 |
|---|---|---|---|---|---|---|---|
| `app.index` (Início) | 2 | 2 | 1 | 1 | 1 | **7** | "Saldo por carteira" (R$0,46) não bate com o saldo total exibido (R$7.246,18) — parece bug na página mais vista do produto. |
| `app.receber` | 2 | 1 | 1 | 1 | 1 | **6** | Desktop: form pequeno centralizado com ~60% da tela vazia, parece mobile "jogado" no meio de uma tela grande. |
| `app.enviar` | 2 | 1 | 1 | 1 | 1 | **6** | Mesmo problema de espaço vazio no desktop; wizard "Passo 1 de 3" não indica o que vem depois. |
| `app.transferir` | 1 | 0 | 1 | 1 | 0 | **3** | Página quase vazia — 1 campo de texto, sem histórico, sem saldo, sem contexto; pior aproveitamento de espaço de todo o produto. |
| `app.saque-automatico` | 2 | 2 | 1 | 1 | 1 | **7** | Vaza o nome do provedor de pagamento interno "GGPix" no texto visível ao usuário final. |
| `app.links` | 2 | 1 | 2 | 1 | 1 | **7** | Sem link cadastrado na conta de auditoria — só dá pra avaliar o empty state, não a lista populada. |
| `app.links.novo` | 2 | 2 | 1 | 1 | 1 | **7** | Header mostra título genérico "LaranjaPay" em vez de "Novo link"; preview de checkout usa verde/teal, desalinhado da marca laranja. |
| `app.links.$id` | — | — | — | — | — | não testado | Sem nenhum link cadastrado na conta — impossível visitar sem inventar um ID falso. |
| `app.produtos` | 2 | 1 | 2 | 1 | 1 | **7** | Textarea de descrição sem max-width, gera linhas de texto enormes (~1100px) no desktop. |
| `app.meus-fluxos` | 2 | 1 | 2 | 2 | 1 | **8** | Nenhum fluxo cadastrado pra avaliar com dados reais; detalhe menor: "0 Ativos" estilizado em verde (cor de sucesso) mesmo sendo zero. |
| `app.extrato` | 2 | 2 | 1 | 1 | 1 | **7** | A lista em si está OK — o problema grave está na página de detalhe (ver abaixo). |
| `app.extrato.$id` | 0 | 0 | 0 | 0 | 0 | **0** | **QUEBRADA.** Clicar em qualquer transação não mostra detalhe nenhum — renderiza a mesma lista, com erro de hidratação React (#418) no console. |
| `app.relatorios` | 2 | 2 | 1 | 1 | 1 | **7** | Rótulos do eixo X dos dois gráficos (barras e linha) ficam completamente sobrepostos/ilegíveis, em mobile e desktop. |
| `app.inscritos` | 2 | 1 | 2 | 1 | 1 | **7** | Termo "checkout Creator" (inglês, no meio de frase em português) não é explicado em nenhum outro lugar do produto. |
| `app.contatos` | 1 | 1 | 2 | 1 | 1 | **6** | Bug visual no desktop: uma barra laranja do highlight ativo do sidebar vaza por cima dos botões fixos do rodapé do menu. |
| `app.conquistas` | 2 | 2 | 2 | 1 | 1 | **8** | "0% rumo a R$ 100k" com R$10.073,02 já acumulados — bug de cálculo de porcentagem no elemento mais destacado da página. |
| `app.afiliados` | 1 | 0 | 1 | 0 | 0 | **2** | Pior nota da auditoria: header com título genérico "LaranjaPay" + página quase inteiramente vazia no desktop. |
| `app.api` | 2 | 1 | 2 | 2 | 1 | **8** | Nenhum problema grave — segue bem o padrão de empty state do resto do produto. |
| `app.api.$appId` | — | — | — | — | — | não testado | Sem nenhum app cadastrado na conta — decidido não criar um só pra popular a fixture compartilhada. |
| `app.cobrar-email` | 2 | 2 | 2 | 1 | 1 | **8** | Título do header quebra em 3 linhas empilhadas no mobile ("Cobrar / por / Email"). |
| `app.cobrar-whatsapp` | 2 | 2 | 2 | 1 | 1 | **8** | Mesmo bug: título quebra em 3 linhas no mobile. |
| `app.config/seguranca` | 1 | 1 | 1 | 0 | 1 | **4** | **Dois formulários de troca de senha diferentes e redundantes na mesma página** ("Alterar senha" e "Senha de acesso"), com validações inconsistentes entre si. |
| `app.config/lembretes` | 1 | 1 | 2 | 1 | 1 | **6** | 3 blocos "Lembrete" quase idênticos sem accordion/colapso, com a mesma legenda de variáveis repetida 4 vezes — rolagem de ~2900px. |
| `app.config/whatsapp` | 2 | 1 | 2 | 1 | 1 | **7** | Mesmo bug de título quebrando em 2 linhas no mobile ("Meu WhatsApp"). |
| `app.ajuda` | 2 | 1 | 1 | 2 | 1 | **7** | Problema é de conteúdo, não visual: só 6 FAQs no total, sem chat/telefone/docs — mas o design em si é o melhor entre as páginas simples. |
| `app.bots` | 2 | 1 | 2 | 1 | 1 | **7** | Mesmo bug de título genérico "LaranjaPay" no header. |

---

## Achados transversais (afetam múltiplas páginas)

1. **Bug de título genérico no header** — confirmado em `app.links.novo`, `app.extrato.$id`, `app.afiliados`, `app.bots` (o header mostra "LaranjaPay" em vez do nome da página). Não ocorre nas outras 18 páginas testadas. Padrão observável: as páginas afetadas são sub-rotas dinâmicas (`links/novo`, `extrato/:id`) ou ficam dentro de seções colapsadas do sidebar (`afiliados`, `bots` estão em "Comunidade", fora da área visível por padrão) — sugere que o header deriva o título do item de menu ativo em vez de um valor de rota explícito, caindo num fallback genérico quando não encontra correspondência exata.
2. **Bug de quebra de título no mobile** — qualquer título de header com 3+ palavras (`Cobrar por Email`, `Cobrar por WhatsApp`, `Meu WhatsApp`) quebra em 2–3 linhas empilhadas no header mobile, sem truncamento nem ajuste de fonte, deixando o header desproporcionalmente alto.
3. **Barra de gamificação sem label** — todo header desktop mostra "🏆 R$ 10.073,02 [progress bar] 100k" sem nenhum texto explicando o que é (meta de faturamento? nível? pontos?). Confuso em todas as páginas.
4. **Banner "Adicione seu WhatsApp"** fixo no topo de toda página interna, ocupando espaço vertical mesmo quando irrelevante ao fluxo atual (é dispensável, mas reaparece a cada navegação/reload).
5. **Botão "Enviar" sempre destacado na bottom tab bar mobile**, independente da rota ativa (confirmado em `/app`, `/app/receber`, `/app/transferir` — nenhuma delas era `/app/enviar`). Ou é um FAB intencional mal comunicado, ou é um bug de active-state; de qualquer forma, atrapalha a orientação "onde estou" na navegação mobile.
6. **Família "Vendas" (links/produtos/meus-fluxos) é o ponto mais forte do design system atual** — as 3 páginas reusam o mesmo template (card de intro, stat cards, form, empty state) de forma consistente. Vale como referência de padrão a manter no redesign.

## Achado crítico (bug funcional, não apenas visual) — CORRIGIDO

**`app.extrato.$id` estava quebrada.** Clicar em qualquer transação da lista de extrato mudava a URL e o `<title>` da aba corretamente, mas a página renderizava a mesma lista do extrato — nenhum detalhe da transação era exibido. Duas causas reais, ambas corrigidas em prod no mesmo dia da auditoria:

1. `Minified React error #418` (hydration mismatch) — `src/lib/mock-data.ts` formatava data/hora sem `timeZone` explícito no `Intl.DateTimeFormat`, gerando resultado diferente entre SSR (Vercel, UTC) e client (navegador, America/Sao_Paulo). Fix: `timeZone: "America/Sao_Paulo"` fixo nos 3 formatters (commit `7874edc`). Corrige também o bug secundário de "Hoje"/"Ontem" sempre calculado contra uma data hardcoded (`f6d2932`).
2. **Causa raiz de verdade:** mesmo depois do fix acima, o clique continuava sem mostrar o detalhe (URL/título mudavam, console limpo, mas conteúdo era a lista). `app.extrato.$id.tsx` é filha de `app.extrato.tsx` no roteamento por arquivo, mas `app.extrato.tsx` renderizava a lista direto, sem `<Outlet/>` — a rota filha nunca tinha onde aparecer (mesmo padrão que `app.links.tsx` já resolve corretamente com um `<Outlet/>` dedicado). Fix: lista movida pra `app.extrato.index.tsx`, `app.extrato.tsx` virou layout puro com `<Outlet/>` (commit `45db80f`).

Confirmado ao vivo em prod pós-fix: clique na transação renderiza o detalhe correto (valor, contraparte, ID, status), sem erro no console.

---

## Priorização: as 8 piores por (nota baixa × tráfego provável)

A hipótese do brief era: `app.index, app.extrato, app.enviar, app.transferir, app.relatorios, app.ajuda, app.conquistas, app.contatos`.

**Minha lista validada e corrigida, com justificativa:**

| # | Página | Nota | Por quê entra |
|---|---|---|---|
| 1 | `app.extrato` (+ `app.extrato.$id`) | 7 (lista) / **0** (detalhe) | Tráfego altíssimo (extrato é checado toda hora) + contém a única funcionalidade **quebrada** encontrada em toda a auditoria. Prioridade máxima. |
| 2 | `app.index` | 7 | Página mais vista do produto (toda sessão passa por ela); bug visível de reconciliação de saldo por carteira mina confiança logo na primeira tela. |
| 3 | `app.transferir` | 3 | Pior nota entre as páginas de ação financeira principal (as do topo do sidebar) — página funcionalmente vazia, parece inacabada. |
| 4 | `app.enviar` | 6 | Ação principal, tráfego alto, mesmo problema de espaço vazio no desktop de `receber`/`transferir`. |
| 5 | `app.receber` | 6 | Par de `enviar` em uso e em problema; mesma causa raiz (form mobile "solto" no desktop). |
| 6 | `app.relatorios` | 7 | Bug real de dataviz (eixo X ilegível) na página mais analítica do produto; tráfego moderado-alto para quem acompanha números. |
| 7 | `app.config/seguranca` | 4 | Não é a página mais visitada, mas tem o bug mais grave em termos de confiança: dois formulários de troca de senha duplicados e inconsistentes numa página de segurança — o tipo de bug que gera ticket de suporte e desconfiança. |
| 8 | `app.contatos` | 6 | Bug de sidebar vazando sobre os botões do rodapé faz o menu inteiro parecer quebrado no desktop, mesmo a página em si sendo pouco visitada. |

### Onde discordo da hipótese do brief

- **Removi `app.ajuda`** (7/10): na prática é a página com a **melhor** execução visual entre as páginas simples — accordion limpo, bem alinhado ao design system. O problema real dela é profundidade de conteúdo (só 6 FAQs), que é um problema de conteúdo/suporte, não de redesign visual. Não pertence ao backlog de Plano 5.
- **Removi `app.conquistas`** (8/10): é uma das páginas **mais bem desenhadas** de todo o produto (hero elaborado, estados locked/unlocked claros, progress bars). Tem um bug de cálculo pontual ("0%" devia ser "10%"), mas isso é uma correção de uma linha de lógica, não um redesign.
- **Adicionei `app.transferir`** (3/10, pior nota entre as páginas de ação principal) e **`app.config/seguranca`** (4/10, bug de duplicação de formulário de senha — grave por ser uma página de segurança) no lugar delas.
- Mantive `app.index`, `app.extrato`, `app.enviar`, `app.contatos` da lista original — as notas e achados confirmam que merecem estar no top 8, embora por razões um pouco diferentes das que o brief hipotetizou (ex.: em `contatos` o problema é o vazamento visual do sidebar, não densidade/hierarquia da própria página).
- **Nota separada:** `app.afiliados` teve a pior nota bruta de toda a auditoria (2/10), mas é uma feature bloqueada/gated para a maioria das contas, com tráfego provavelmente baixo — por isso não entrou no top 8, mas vale um ajuste rápido e barato (corrigir o bug de título + não deixar a tela desktop tão vazia).

Este documento e a lista de priorização acima aguardam aprovação do usuário antes de avançar para a Fase 2 (redesign incremental).

---

## Task 11 — Varredura final de consistência (pós-redesign, 2026-07-04)

**Escopo:** só as 8 páginas redesenhadas no Plano 5 (`app.index`, `app.extrato`+`.index`+`.$id`, `app.enviar`, `app.transferir`, `app.relatorios`, `app.receber`, `app.config/seguranca`, `app.contatos`+`app.inscritos`). Verificação via screenshot real (desktop 1440×900, mobile 390×844, dark mode nas 4 páginas mais centrais) + navegação ao vivo logado na conta `dashboard-audit@laranja.site`.

### Notas DEPOIS (mesmos 5 eixos, 0–2 cada)

| Página | Hierarquia | Densidade | Estados | Consistência | Microint. | **Total /10** | ANTES |
|---|---|---|---|---|---|---|---|
| `app.index` | 2 | 2 | 2 | 2 | 2 | **10** | 7 |
| `app.extrato` (lista) | 2 | 2 | 2 | 2 | 2 | **10** | 7 |
| `app.extrato.$id` | 2 | 2 | 2 | 1 | 2 | **9** | 0 (quebrada) |
| `app.enviar` | 2 | 2 | 2 | 2 | 2 | **10** | 6 |
| `app.transferir` | 2 | 2 | 2 | 2 | 2 | **10** | 3 |
| `app.relatorios` | 2 | 2 | 2 | 2 | 2 | **10** | 7 |
| `app.receber` | 2 | 2 | 2 | 2 | 2 | **10** | 6 |
| `app.config/seguranca` | 2 | 2 | 2 | 2 | 1 | **9** | 4 |
| `app.contatos` | 2 | 2 | 2 | 1 | 2 | **9** | 6 |
| `app.inscritos` | 2 | 2 | 2 | 2 | 2 | **10** | 7 |

Todas ≥9/10, meta batida. Pontos que seguram nota máxima (não são regressões do redesign, são achados de shell/infra pré-existentes, fora do escopo de página):

1. **`app.extrato.$id` perde 1 ponto em Consistência** — header mostra título genérico "LaranjaPay" em vez de "Detalhe da transação". Mesmo bug transversal já catalogado acima (item 1) desde a Task 1, confirmado ainda presente ao vivo. Raiz é o componente de header do shell (deriva título do item de menu ativo, não da rota), não das páginas redesenhadas — não corrigido aqui por estar fora do escopo de "presentation only" desta task.
2. **`app.config/seguranca` perde 1 ponto em Microinterações** — nenhuma transição/feedback visual nos toggles de "Comunicados" e nos cards de status; funcional mas estático. Cosmético, não bloqueante.
3. **`app.contatos` perde 1 ponto em Consistência** — bug de sidebar já catalogado no ANTES (barra laranja do item ativo vaza sobre os botões fixos do rodapé do menu quando o item ativo fica perto do fim da lista scrollável). Confirmado ainda presente, é bug do componente de navegação lateral (shell), não da página em si — mesmo veredito que o item 1.
4. **Bottom tab bar mobile** ainda destaca "Enviar" como ativo independente da rota real (achado transversal 5, confirmado outra vez ao vivo em `/app`) — bug de shell, não das páginas.

Nenhum destes 4 é regressão introduzida pelo Plano 5; todos já existiam antes e são do *shell* do app (sidebar/header/tab-bar), não das 8 páginas de conteúdo que estavam no escopo desta task. Ficam registrados aqui como backlog de shell, fora do Plano 5.

### Verificação de consistência entre páginas

Confirmado nas 8 páginas: mesmo `PageHeader` (título + subtítulo + ações), mesmo padrão de `EmptyState` com ilustração de marca, `DataTable` com mesmo header sticky/fallback mobile em card-stack, valores monetários sempre `tabular-nums`, dark mode funcional via CSS vars nas 4 páginas testadas em dark (`app.index`, `app.extrato`, `app.enviar`, `app.config/seguranca`) sem contraste quebrado.

### Performance (Web Vitals reais, não Lighthouse)

Lighthouse CLI não conseguiu autenticar contra o cookie de sessão httpOnly sem expor a sessão real — em vez de pular ou fabricar um número, medi Web Vitals reais via `performance.getEntriesByType('navigation')` na sessão autenticada ao vivo (Vercel prod, conta de auditoria):

| Página | TTFB | DOMContentLoaded | Load |
|---|---|---|---|
| `app.index` | 35ms | 4147ms | 4199ms |
| `app.extrato` | 16ms | 2301ms | 2365ms |
| `app.enviar` | 16ms | 1402ms | 1443ms |

FCP/LCP não capturados — a aba automatizada roda em background/sem foco, e Paint Timing (FCP/LCP) exige visibilidade de página, então os `PerformanceObserver` correspondentes nunca disparam nesse contexto. TTFB é ótimo nas 3 (rede/edge). DOMContentLoaded de `app.index` (4.1s) é o mais alto das 3 — plausível dado que é a página com mais dado agregado (saldo por carteira, trend 7/30d, stat cards, atividade recente), mas não há baseline "antes" real pra comparar (a auditoria original não capturou Lighthouse), então não dá pra afirmar se piorou ou não com o redesign — só que 4.1s é alto o bastante pra valer investigação futura fora do Plano 5.

**Task 11: concluída.** Plano 5 (Redesign Profissional da Dashboard) está completo — 8/8 páginas redesenhadas, revisadas e no ar, meta de nota ≥8/10 batida em todas (9-10/10).

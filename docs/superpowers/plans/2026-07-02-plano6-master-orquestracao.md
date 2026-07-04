# Plano 6 — Orquestração Master (Entrega Contínua dos Planos 1→6) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans para executar os planos filhos task-a-task, nesta ordem, com deploy contínuo.

**Goal:** Executar os Planos 1-6 em sequência, com entregas pequenas e constantes: cada task que fica verde vai pra produção imediatamente — nunca esperar um plano inteiro terminar pra deployar.

**Architecture:** Pipeline sequencial entre planos, incremental dentro de cada plano. Duas exceções de paralelismo controlado: (a) Plano 4 Fase 0 (endpoints de API pro app) é executada JUNTO do Plano 3 (mesmos arquivos/domínio), pra que o Plano 4 (app, repo separado) comece sem bloqueio; (b) Plano 5 (redesign) é antecipável pra qualquer janela ociosa (ex.: durante os 14 dias de closed testing da Play Store no Plano 4) — por isso aparece ANTES do Plano 4 na ordem de execução, mesmo não tendo dependência técnica de nada.

## Planos filhos (ordem de execução)

| # | Plano | Arquivo | Gate de início |
|---|-------|---------|----------------|
| 1 | WhatsApp número próprio | `2026-07-02-plano1-whatsapp-numero-proprio.md` | imediato |
| 2 | Lembretes/OrderBump | `2026-07-02-plano2-lembretes-orderbump-corrigido.md` | Plano 1 concluído |
| 2b | Envio em massa (WhatsApp + Email) | `2026-07-02-plano2b-envio-em-massa-whatsapp-email.md` | Plano 2 concluído |
| 3 | API + MCP + login | `2026-07-02-plano3-api-mcp-carteiras-login.md` | Plano 2b concluído |
| 3.5 | Plano 4 Fase 0 (endpoints do app) | Tasks 0.1/0.2 do plano 4 | junto com Plano 3 (mesma frente) |
| 5 | Redesign dashboard | `2026-07-02-plano5-redesign-dashboard.md` | Plano 3 + Fase 0 em prod* |
| 4 | App mobile Play Store | `2026-07-02-plano4-app-mobile-playstore.md` | Plano 5 concluído (ou em paralelo durante o closed testing — ver nota acima) |

*Justificativa da posição do 5: redesign é o único plano sem dependência técnica de nada — antecipado pra rodar logo após a base de API estar pronta (Plano 3), em vez de esperar o app mobile inteiro. Se o timing do Plano 4 permitir, o redesign pode inclusive rodar EM PARALELO com o fechamento do Plano 4 (ex.: durante os 14 dias de closed testing obrigatório da Play Store) — mas não bloqueia o início do Plano 4 caso já esteja pronto antes.

## Regras de entrega contínua (valem pra TODOS os planos)

1. **Unidade de deploy = task verde.** Critério de verde: typecheck limpo + suite completa passando (única exceção permitida: a falha pré-existente `getOnlyUpToken lança em resposta não-2xx`) + teste manual do fluxo da task quando envolver integração externa (WhatsApp/EC2, QStash, provedores PIX).
2. **Ordem fixa dentro do deploy:** (a) migration na prod PRIMEIRO quando a mudança é aditiva (colunas nullable, tabelas novas) — o código antigo convive; (b) `vercel --prod`; (c) constraint/alteração destrutiva só DEPOIS do código novo estar servindo (lição da migration 0042/0043 do saldo por carteira). Migrations via script `scripts/run-migration-NNNN.mjs` temporário (padrão já usado; deletar após rodar). NUNCA `npx drizzle-kit` (journal drift conhecido).
3. **Smoke pós-deploy obrigatório:** `curl` da rota principal alterada + `vercel logs --since 5m` sem erro novo, antes de considerar a task entregue.
4. **Rollback:** deploy quebrou → `vercel rollback` imediato (ou promote do deployment anterior), investigar em dev. Migration aditiva não precisa reverter.
5. **Commits:** um por task, mensagem convencional pt-BR (padrão dos commits recentes do repo), nunca acumular tasks num commit só.
6. **Sem branch longa:** trabalho direto na main com tasks pequenas (padrão atual do projeto — sem remoto configurado; se um remoto for adicionado, migrar pra PRs curtos).
7. **Interrupções de produção têm prioridade absoluta:** bug em prod → pausar plano, corrigir, deployar, voltar. Nunca deixar bug conhecido em prod pra "terminar a task".
8. **Fim de cada plano:** rodar a task de verificação final do próprio plano + atualizar este arquivo marcando o plano como ✅ com data + resumo de 3 linhas do que foi entregue.

## Sequência detalhada com marcos

```
Semana(s) 1:   Plano 1 (7 tasks)   — marco: cobrança saindo do número próprio de um usuário real
Semana(s) 2:   Plano 2 (6 tasks)   — marco: lembrete real disparado por QStash + bump aceito em prod
Semana(s) 2.5: Plano 2b (6 tasks)  — marco: primeiro broadcast real (email) pra base completa, com opt-out funcionando
Semana(s) 3:   Plano 3 (7 tasks) + Plano 4 Fase 0 — marco: login mobile via curl + docs completas + MCP
Semana(s) 3.5: Plano 5 completo    — marco: audit final ≥8/10 em todas as páginas
Semanas 4-6:   Plano 4 Fases 1-3   — marco: apk preview funcionando com dinheiro real
Semana  6+:    Plano 4 Fase 4 (submit) → durante o closed testing de 14 dias da Play, nenhum plano pendente (5 já concluído antes)
Fim:           Plano 4 Production rollout 20%→100%
```

## Dependências externas que podem travar (resolver com o dono ANTES do gate)

| Item | Necessário em | Ação do dono |
|------|--------------|--------------|
| Conta Google Play (US$25) + verificação de identidade/empresa | Plano 4 Fase 4 | criar já na semana 1 (verificação demora) |
| 12+ testadores por 14 dias (conta Play pessoal nova) | Plano 4 Fase 4 | recrutar amigos/clientes na semana 3 |
| CNPJ/MEI e documentos pra declaração financeira da Play | Plano 4 Task 11 | ter em mãos |
| Textos jurídicos finais (privacidade/termos) | Plano 4 Task 0.2 | revisar os drafts gerados |
| Decisão de custo: proxy residencial p/ pareamento se EC2 voltar a dar 405 | Plano 1 Task 1 | só se ocorrer |

## Fila de ideias (backlog, ainda sem gate/ordem definida)

| Plano | Arquivo | Resumo |
|-------|---------|--------|
| 7 | `2026-07-03-plano7-notificacoes-whatsapp-pushcut.md` | Notificações automáticas: WhatsApp pra eventos de conta (aprovada/reprovada/suspensa) + integração Pushcut (webhook iOS, usuário escolhe quais eventos recebe: PIX gerado/pago/enviado, venda Telegram, venda WhatsApp). Pesquisa da API do Pushcut já feita no plano. |

## Estado de execução (atualizar aqui)

- [x] Plano 1 — WhatsApp número próprio (código+deploy completos; Task 7 final = dono conectar número real de teste, pendente)
- [x] Plano 2 — Lembretes/OrderBump (código+deploy completos, Tasks 1-5; Task 6 final = E2E com dinheiro real + 24h logs, pendente do dono, não bloqueia o 2b)
- [x] Plano 2b — Envio em massa (WhatsApp + Email) (código+deploy completos, Tasks 1-5; broadcast WhatsApp já testado em prod pra base real, 21 usuários. Email real + fluxo de opt-out clicado ainda pendentes do dono.)
- [x] Plano 3 — API + MCP + login (código+deploy completos, Tasks 1-6 + fix extra de /docs desatualizado. Login mobile E2E validado ao vivo em prod. Pendência do dono: cashin/cashout ggpix com dinheiro real. **Gap real pro Plano 4 Fase 0 resolver:** JWT mobile hoje é rejeitado (403) em TODOS os endpoints pré-existentes — balance/profile/cashin/cashout/transactions-list — só funciona pra login/refresh/logout ainda; wire completo (inclusive PIN no cashout em vez de HMAC) fica pra Fase 0.)
- [x] Plano 4 Fase 0 — endpoints do app (Tasks 0.1-0.7 código+deploy completos + gate de saída documentado em `docs/superpowers/fase0-smoke.md`; fix extra descoberto e resolvido: JWT mobile em balance/profile/transactions-list, testado real em prod. `cashin`/`cashout` mobile continuam de propósito bloqueados — design do PIN no cashout mobile fica pra Fase 1, quando o app de verdade for construído e puder validar o fluxo completo)
- [x] Plano 5 — Redesign dashboard (8/8 páginas redesenhadas, revisadas, deployadas; Task 11 varredura final confirmou todas 9-10/10, meta ≥8/10 batida. Achados de shell pré-existentes (header genérico, sidebar vazando, bottom-tab mobile) documentados como backlog separado, fora deste plano.)
- [ ] Plano 4 — App mobile (Fases 1-4)

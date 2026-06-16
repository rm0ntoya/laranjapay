# Dashboard Administrativo — Visão Completa / Backlog Mestre

**Data:** 2026-06-16
**Propósito:** capturar TODAS as ideias e funcionalidades do painel admin pedidas pelo
dono do projeto, para que nada se perca na decomposição em subsistemas. Cada ideia é
rastreada até o subsistema que a entrega. Os specs/planos individuais derivam daqui.

> Este NÃO é um spec executável — é o backlog/visão. O spec executável da primeira fatia
> está em `2026-06-16-admin-dashboard-fundacao-metricas-design.md`.

---

## 1. Pedido original (verbatim, parafraseado)

Criar um **dashboard administrativo completo**, com:
- **Todas as funcionalidades que aparecem nos termos** de uso/serviço.
- **Todas as funções de segurança.**
- Um sistema que **exporta um "dossiê" sobre cada usuário**: dispositivos logados,
  registro de logins, registro de transações, etc.
- **Métricas completas**:
  - quanto tem na **BSPay** (saldo do provedor);
  - quanto de **entradas**;
  - quanto de **saque total**;
  - **média de depósito**;
  - **ticket médio**;
  - **quantos dias em média** o usuário deixa o dinheiro na UltraPay (retenção).
- Sistema de **personalizar taxas no total** (taxa global).
- **Personalizar taxa por usuário**.
- **Envio de notificações**.
- etc. (deixar margem para mais funções administrativas e de segurança).

## 2. Funcionalidades mapeadas por subsistema

### Subsistema 0 — Fundação admin
- [ ] Role de admin (`users.role`).
- [ ] Login/acesso admin seguro (gate na rota + middleware server-side em toda fn).
- [ ] Shell do painel (sidebar, navegação).
- [ ] Log de auditoria de ações admin (quem fez o quê, quando, de qual IP/dispositivo).
- [ ] Hooks prontos para 2FA / cookie admin TTL curto / allowlist de IP.

### Subsistema 1 — Métricas / Visão geral
- [ ] **Saldo na BSPay** (real, via `GET /v2/account/balance`).
- [ ] **Entradas** (total de cash-in) por período.
- [ ] **Saque total** (cash-out) por período.
- [ ] **Receita de taxas** (quanto a plataforma ganhou de taxa).
- [ ] **Ticket médio.**
- [ ] **Média de depósito.**
- [ ] **Dias médios de retenção** (entrada→saída).
- [ ] **Saldo total na plataforma** (soma dos saldos dos usuários).
- [ ] Contadores: usuários totais / ativos / KYC pendente.
- [ ] Gráficos (linha entradas×saídas, barra de taxas, pizza por estado/direção).
- [ ] Seletor de período (hoje / 7d / 30d / total) + variação vs período anterior.

### Subsistema 2a — Rastreio de sessão / dispositivo + histórico de login
- [ ] Tabela de sessões/dispositivos (device, navegador, IP, primeiro/último acesso, ativo).
- [ ] Tabela de eventos de login (sucesso/falha, IP, userAgent, data).
- [ ] Login passa a registrar device + evento (hoje a sessão é cookie stateless).
- [ ] Encerrar sessão/dispositivo remotamente (revogar).
> Pré-requisito do dossiê (2b).

### Subsistema 2b — Gestão de usuários + Dossiê
- [ ] Lista de usuários com busca/filtro (por nome, email, CPF, username, status, KYC).
- [ ] Detalhe do usuário (cadastro, saldo, KYC, transações, dispositivos, logins).
- [ ] Ações: **suspender / reativar**, revisar/forçar KYC, ajustar limite diário.
- [ ] **Exportar dossiê** do usuário (PDF/JSON): dados cadastrais, dispositivos logados,
      histórico de login, histórico de transações, saldo, eventos de auditoria.
- [ ] Trilha: toda ação sobre um usuário fica auditada.

### Subsistema 3 — Gestão de taxas
- [ ] **Taxa global** persistida no banco (cash-in e cash-out: % + fixo), editável no painel.
- [ ] **Override de taxa por usuário** (taxa especial para clientes específicos).
- [ ] fee-engine passa a ler taxa do banco (global, com fallback) e aplicar override do usuário.
- [ ] Histórico de mudanças de taxa (auditável).

### Subsistema 4 — Notificações admin
- [ ] Enviar notificação para **1 usuário** / **segmento** (ex.: KYC pendente) / **todos**.
- [ ] Compor título + mensagem; grava em `notificacoes` (infra já existe).
- [ ] Histórico de envios.

### Subsistema 5 — Segurança admin (cross-cutting)
- [ ] **2FA obrigatório** para admin.
- [ ] Cookie/sessão admin separada com TTL curto.
- [ ] **Allowlist de IP** para o painel.
- [ ] **Visualizador de auditoria** (filtros por ator, ação, data, resultado).
- [ ] Alertas de segurança (ex.: novo dispositivo admin, múltiplas falhas de login).
- [ ] Revisão das "funções de segurança" prometidas nos termos (antifraude, bloqueios,
      retenção/liberação D+x, chargeback) — mapear o que o admin precisa controlar.

## 3. Itens a confirmar / pesquisar

- **Termos de uso:** revisar o conteúdo real de `src/routes/termos.tsx` para extrair TODAS
  as funcionalidades prometidas (antifraude, KYC, limites, retenção/liberação, bloqueios,
  chargeback) e garantir que o admin tenha controle/visibilidade sobre cada uma. (A varredura
  inicial achou só menções a "KYC" e "antifraude" — precisa de leitura completa ao detalhar
  os subsistemas 2b/3/5.)
- **BSPay:** além do saldo, verificar endpoints de extrato/transações do provedor para
  reconciliação (futuro).

## 4. Ordem de construção recomendada

`0 (fundação) → 1 (métricas) → 2a (sessões) → 2b (usuários+dossiê) → 3 (taxas) → 4 (notificações) → 5 (segurança/2FA)`

Cada subsistema: spec próprio → plano próprio → implementação. Este arquivo é a fonte de
verdade do escopo total; conforme cada spec é escrito, marcar os itens aqui.

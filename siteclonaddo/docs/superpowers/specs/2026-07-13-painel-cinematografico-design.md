# Painel Cinematográfico (Maquete Visual) — Design

## Contexto

O `siteclonaddo` é a landing page da LaranjaPay, já redesenhada com uma linguagem visual
cinematográfica: fundo escuro, glass-card com blur, rótulos mono maiúsculo com tracking,
laranja de marca (`#ff6a00`/`#ff8a3d`) como acento, componentes React Bits (ColorBends,
GlassSurface, MagicRings, etc).

O produto real (`/Users/r.montoya/projetos/ultrapay`, fora deste projeto) tem um painel
de vendedor (`app.*`) com ~25 páginas — dashboard, links de pagamento, extrato, produtos,
bots, fluxos, afiliados, relatórios, configurações. Hoje esse painel usa um sistema visual
de SaaS convencional (sidebar clara/escura com toggle, cards utilitários), bem diferente
da pegada da landing.

**Objetivo desta spec:** redesenhar visualmente o esqueleto do painel (sidebar + topbar +
nav mobile) e a página inicial (Dashboard), como uma **maquete estática** dentro do
`siteclonaddo` — sem nenhuma chamada de API real, dados mockados fixos — mas com
componentes estruturados de forma que seja razoável portar para o app real depois. As
demais ~24 páginas do painel ficam para specs futuras, cada uma no seu próprio ciclo
spec → plano → implementação.

## Escopo

**Dentro do escopo:**
- Nova rota `/painel` no `siteclonaddo` (react-router-dom, já instalado)
- Shell do painel: sidebar desktop colapsável, topbar sticky, nav mobile inferior
- Página Dashboard/Início completa: saudação, saldo, ações rápidas, banners de
  verificação/WhatsApp, checklist de primeiros passos, stat cards, saque automático,
  gráfico de recebimentos (toggle 7/30 dias), atividade recente, top vendedores
- Dados 100% mockados, em arquivo próprio, com formato espelhando os tipos reais do
  produto (facilita portar depois)

**Fora do escopo (specs futuras):**
- As outras ~24 páginas do painel (links, extrato, produtos, bots, fluxos, etc.)
- Qualquer funcionalidade real (sem queries, sem mutações, sem sessão/autenticação)
- Painel admin (`admin.*`) — sistema totalmente separado, fica pra depois
- Portar de volta pro repositório principal — esta spec cobre só a maquete

## Decisões já validadas

- **Tema:** só escuro, sem toggle claro/escuro (diferente do painel real, que tem os dois)
- **Efeitos cinematográficos com moderação:** glass-card + blur + glow laranja em
  destaques pontuais, mas **sem** fundo WebGL animado atrás de tabelas/números — no
  máximo um `ColorBends` bem fraco (baixa opacidade, cores escuras) atrás do card de
  saldo. Nada de movimento constante competindo com a leitura de dados no uso diário.
- **Propósito:** maquete visual pensando em portabilidade futura pro app real — os
  componentes devem ter nomes/props/formato de dados razoavelmente próximos do que o
  produto real usa (ex: `saldoPorCarteira`, `statsHoje`, `trend.d7`/`trend.d30`), mesmo
  sem nenhuma lógica real por trás.
- **Composição livre:** a lista de seções abaixo é o conteúdo funcional de referência
  (baseado no dashboard real), mas a hierarquia visual, agrupamento e layout ficam a
  critério de quem implementa — o objetivo é o resultado mais bonito/profissional
  dentro do sistema visual já estabelecido, não replicar a grade exata do painel atual.

## Arquitetura

```
src/
  pages/
    PainelPage.tsx          — wrapper de rota, renderiza o shell + Dashboard
  components/painel/
    PainelShell.tsx         — sidebar + topbar + nav mobile (layout do painel)
    SaldoCard.tsx            — card hero de saldo (com ColorBends fraco de fundo)
    AcoesRapidas.tsx        — grid de ações (Receber/Enviar/Cobrar/Link/Sacar)
    StatCards.tsx            — grid de 4 indicadores do dia
    GraficoRecebimentos.tsx — card com gráfico (linha/área) + toggle 7/30 dias
    AtividadeRecente.tsx     — lista de transações recentes
    TopVendedores.tsx        — card de ranking
    PrimeirosPassos.tsx      — checklist de onboarding (glass cards)
    BannerAlerta.tsx          — banner reutilizável (verificação de conta, WhatsApp)
  lib/
    painel-mock.ts           — dados fake (usuário, saldo, transações, stats, trend)
```

Rota registrada em `src/main.tsx` junto das já existentes (`/` e `/entrar`):
```
<Route path="/painel" element={<PainelPage />} />
```

## Sistema visual (herdado da landing)

- Fundo: `#050505` (base) / `#0a0705` (superfícies elevadas)
- Cards: `bg-black/40 backdrop-blur-xl border border-white/[0.08] rounded-2xl` (mesmo
  padrão aprovado na seção de comparação de taxas da landing)
- Rótulos de seção/categoria: `font-mono text-[11px] uppercase tracking-[0.14em]
  text-white/40`
- Números de destaque (saldo, stats): tipografia grande, `tabular-nums`, peso
  medium/bold conforme hierarquia
- Cor de marca (`#ff6a00`/`#ff8a3d`): reservada para ações primárias, item de nav
  ativo, glow do card de saldo — nunca em área grande de fundo
- Efeito WebGL: só `ColorBends` de baixíssima intensidade atrás do card de saldo;
  resto da interface estática (sem movimento de fundo)
- Componentes de formulário/interação (toggle, select, dialog) podem usar
  `shadcn/ui` como base (MCP já configurado neste projeto), restilizados pro tema

## Shell do painel

**Sidebar desktop** (fixa à esquerda, colapsável ~240px ↔ ~76px):
- Logo (ícone) + wordmark no topo
- Grupos de navegação (mesmos do painel real): Início/Receber/Enviar/Transferir/Saque
  Automático; "Vendas" (Links, Cobrar por Email/WhatsApp, Produtos, Fluxos, Extrato,
  Relatórios, Inscritos); "Comunidade" (Contatos, Conquistas, Afiliados); "Conta" (API,
  Lembretes, WhatsApp, Segurança, Ajuda)
- Apenas o item "Início" leva a uma página real (`/painel`); os demais ficam como
  itens de navegação visualmente completos, mas sem destino funcional nesta fase
  (podem apontar para `/painel` mesmo, ou ficar como `<button>` inerte — decisão de
  implementação, não afeta o visual)
- Item ativo com ícone laranja + fundo glass sutil
- Rodapé: "Falar com gerente" e "Sair" (inertes)

**Topbar** (sticky, `bg-black/40 backdrop-blur-xl`):
- Título da página atual
- Sino de notificação (com contador, dados mock) e menu de perfil (avatar + nome)

**Nav mobile** (barra inferior fixa): Início / Receber / Enviar (destaque central com
glow laranja) / Extrato / Mais — mesmo padrão do painel real, restilizado

## Conteúdo do Dashboard

Conteúdo funcional de referência (composição final é livre, ver "Decisões já validadas"):

- Saudação personalizada + data
- Checklist de primeiros passos (onboarding)
- Card de saldo com breakdown por carteira, toggle ocultar/mostrar valor, variação do dia
- Grid de ações rápidas
- Banners de verificação de conta / conectar WhatsApp (tom âmbar suave, não vermelho)
- 4 stat cards (recebido hoje, enviado hoje, cobranças pendentes, taxa média)
- Status de saque automático
- Gráfico de recebimentos com toggle 7/30 dias
- Lista de atividade recente (últimas transações)
- Card de top vendedores (ranking)

## Dados mock

Arquivo único `src/lib/painel-mock.ts` exportando um objeto/funções com o formato
aproximado dos dados reais (nomes de campo compatíveis com `getDashboardFn` do produto
real, sem replicar a lógica): usuário, saldo total, saldo por carteira, variação do
dia, stats de hoje, série de tendência (7 e 30 dias), lista de transações recentes,
config de saque automático, notificações. Valores fixos plausíveis — sem
aleatoriedade, sem chamada de rede.

## Fora de escopo / decisões adiadas

- Responsividade mobile detalhada: segue o mesmo padrão da landing (mobile-first,
  testado no breakpoint principal), mas sem sessão dedicada de polish mobile nesta
  spec — se algo ficar quebrado no mobile, é ajustado na revisão da implementação.
- Acessibilidade: segue as convenções já usadas na landing (aria-labels em botões
  icon-only, contraste mínimo); não é um item de verificação formal desta spec.
- Portar para o app real: não faz parte deste ciclo. Esta spec entrega só a maquete.

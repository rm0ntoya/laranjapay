# LaranjaPay — estudo e direção do redesign

## Referência observada

Página: https://www.laranja.site/ — 14/09/2026. Print desktop salvo em `before-desktop.png`.

Identidade: fundo preto, laranja, Geist, tipografia de código. H1 de 68px, H2 de 54px no viewport de 1280px. Página de aproximadamente 10 mil pixels, com 12 seções, várias animações de fundo, depoimentos repetidos, recursos e integrações. CTAs: /auth, /docs, /scripts, /termos, /privacidade e parceria Rise.

Problemas: narrativa dispersa; navegação Docs/Taxas aponta para seções erradas; diferentes alegações de taxas (R$0,50 no SEO, 2% na calculadora); conteúdo de exemplo apresentado como prova social; muitos efeitos concorrem com texto; amostras de API precisam corresponder à documentação real.

## Direção escolhida: infraestrutura com personalidade

Um objeto 3D âmbar, iluminado como fotografia de produto, representa um fluxo circular de pagamentos. Preto mineral, branco quente e laranja. Texto grande com espaço; pequenos detalhes de interface mostram o produto. Ritmo entre hero escuro, seção de produto clara e integração escura.

| Token | Novo valor |
| --- | --- |
| Fundo | #10110f |
| Superfície | #1a1b18 |
| Papel | #f4f3ed |
| Texto | #f5f4ee |
| Texto secundário | #b0b0a5 |
| Marca | #ff793c |
| Display e corpo | Plus Jakarta Sans / DM Sans, fontes já presentes no projeto |
| Código e rótulos | Geist Mono |
| Container | 1160px, margens fluidas |
| H1 | clamp(48px, 6vw, 82px), peso 500, entrelinha 1.06 |
| H2 | clamp(36px, 4vw, 56px), entrelinha 1.1 |
| Corpo | 16–18px, entrelinha 1.65 |
| Espaço entre seções | 96–120px desktop, 64–80px mobile |
| Raios | 12px botões, 24px superfícies |

## Arquitetura

1. Navegação com Recursos, Integrações, Taxas, Docs, Entrar e Criar conta.
2. Hero: proposta direta, CTA de cadastro, exploração do produto, escultura Three.js e detalhes de pagamento ilustrativos.
3. Faixa compacta de capacidades reais, sem métricas comerciais inventadas.
4. Produto: alternância interativa entre receber, acompanhar e automatizar; painel ilustrativo.
5. Recursos: Pix, checkout/link, automação e gestão com demonstrações visuais próprias.
6. Integrações: exemplo real de API, copiar código com retorno honesto e conexão Rise.
7. Como começar, transparência de taxas e FAQ acessível.
8. CTA final e footer com destinos reais.

Implementação React/TanStack existente. CSS totalmente isolado no escopo `.lp-next`. 3D carregado separadamente; fallback sem WebGL e redução de movimento. Preservar analytics e consentimento existentes. Sem mudanças de backend, autenticação ou operação financeira. Não publicar taxas, certificações, percentuais de conversão ou testemunhos não confirmados.

## Verificação

Build e lint dos arquivos alterados; navegador em desktop e mobile; navegação por âncoras e menu; abas, FAQ e cópia de código; transbordamento horizontal; tratamento de WebGL e redução de movimento. Prints de antes/depois salvos junto deste estudo.

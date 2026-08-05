# Vídeo YouTube — Créditos Infinitos Lovable (Remotion)

Data: 2026-08-04
Status: aprovado, pronto pra plano de implementação

## Objetivo

Vídeo de apresentação em formato YouTube (1920x1080, 30fps, 2min30 = 4500 frames) explicando
a feature **Créditos Infinitos Lovable** do LaranjaPay: o que é, como criar uma conta com
acesso à extensão, que é grátis, e como revender o acesso por link. Todo o passo-a-passo é
demonstrado com mockups fiéis da tela real `/app/lovable`, incluindo digitação em teclado
visível. Termina em CTA com `laranja.site` e "link na descrição".

## Decisões travadas

| Decisão | Escolha |
|---|---|
| Claim "100% grátis" | Criar conta e usar a extensão custa **R$ 0**. A taxa de **20%** da plataforma existe **só na revenda** e aparece explicitamente na cena do link (Y11). Nunca afirmar "sem taxa nenhuma". |
| Duração | 4500 frames (2min30) @ 30fps |
| Narração | Sem TTS e sem voz embutida. Entregar **roteiro com timecodes** pro usuário gravar. Legendas/kinetic text já sincronizados na timeline. |
| Mockups | **Recriados em React** dentro do Remotion, copiando classes/textos de `src/routes/app.lovable.tsx`. Não usar screenshots. |
| Extensão | Mockup **estilizado** (popup Chrome + tela Lovable). Não é pixel-fiel à extensão real — é ilustrativo. |
| CTA | Logo LaranjaPay + `laranja.site` + seta "LINK NA DESCRIÇÃO" + "crie sua conta grátis". |
| Onde mora | Nova composição dentro do projeto existente `motion-stories/`. |

## Arquitetura

Nova `<Composition>` em `motion-stories/src/Root.tsx`:

```tsx
<Composition id="YTLovable" component={VideoYT} durationInFrames={TOTAL_YT}
             fps={30} width={1920} height={1080} />
```

A composição vertical existente (`StoriesLaranjaPay`, 1080x1920) **não pode ser alterada** —
`Root.tsx` é o único arquivo compartilhado que é tocado, e só por adição.

```
motion-stories/src/
  yt/
    VideoYT.tsx              # TransitionSeries das 15 cenas + LightSweep nos cortes
    lib/timings-yt.ts        # TY = {y01..y15: {start, dur, ...marcos}}, TOTAL_YT = 4500
    ui/
      BrowserChrome.tsx      # moldura de navegador 16:9 (barra, tab, campo de URL)
      LovablePageUI.tsx      # /app/lovable: PageHeader + banner + slots dos cards
      ContasCardUI.tsx       # card "Minhas contas" + bloco de senha + lista de contas
      LinksCardUI.tsx        # card "Links de revenda" + linha de cálculo de taxa
      ExtensionPopupUI.tsx   # popup Chrome estilizado (login -> "Conectado")
      LovableAppUI.tsx       # tela do Lovable com contador de créditos
      KeyboardUI.tsx         # teclado com tecla acesa por caractere digitado
      CheckoutUI.tsx         # checkout /pay/<slug> visto pelo comprador (QR Pix, PAGO)
    scenes/
      Y01Hook.tsx  Y02Problema.tsx  Y03Solucao.tsx  Y04Passo1.tsx  Y05AbrirPainel.tsx
      Y06CriarConta.tsx  Y07Senha.tsx  Y08Passo2.tsx  Y09Extensao.tsx  Y10Vender.tsx
      Y11LinkRevenda.tsx  Y12Venda.tsx  Y13Gerenciar.tsx  Y14Recap.tsx  Y15CTA.tsx
  components/    # REUSADO sem alteração
  lib/theme.ts   # REUSADO sem alteração
```

### Regra de isolamento

Todo componente em `yt/ui/` é **puro e burro**: recebe props de estado
(`email`, `caretVisible`, `hovered`, `senha`, `contas[]`, `copied`, ...) e **nunca** chama
`useCurrentFrame`/`interpolate`. Toda a animação vive nas cenas (`yt/scenes/`), que traduzem
frame → props. Consequência: qualquer card pode ser renderizado isolado em qualquer estado,
o mesmo `ContasCardUI` serve Y05/Y06/Y07/Y12/Y13, e o layout é testável sem timeline.

### Componentes reusados (já existem, sem dimensão hardcoded)

`Camera{zoom,x,y,tilt}`, `Cursor{path,clickFrames}`, `Caret{visible}`,
`KineticText{words,startFrame,fontSize,staggerFrames}`, `Toast{title,value,icon,progress,highlight}`,
`RollingNumber{value,fontSize}`, `Background{beams}`, `LightSweep`,
`lib/anim.ts` (`EASE_OUT`, `EASE_INOUT`, `SPRING_POP`, `SPRING_SOFT`, `typewriter()`, `enter()`),
`lib/theme.ts` (`C.bg #050505`, `C.brand #ff6a00`, `C.accent #ff8a3d`, `C.ok #34d399`, Geist).

`DesktopWindow` e os arquivos de `src/ui/` (`TempKeyUI`, `WhatsAppUI`) têm 1080x1920
hardcoded — **não reusar**; `BrowserChrome` é a moldura nova, 16:9.

### Fidelidade dos mockups

Copiar literalmente de `src/routes/app.lovable.tsx`:

- `labelCls`: mono, 11px, uppercase, `tracking-[0.1em]`, `mb-1.5 block`
- containers: `rounded-3xl`, borda `border-white/[0.08]`, linhas de lista `rounded-2xl`
  com `border-white/[0.06] bg-black/30 p-4`
- ícones em `#ff8a3d`; texto em `text-white`, `/70`, `/50`, `/35`, `/25`
- botão primário: gradiente `from-[#FF6A00] to-[#FF8A1F]`, texto `#050505`, `h-11`
- bloco de senha: `border-[#ff6a00]/30 bg-[#ff6a00]/[0.08] p-4 rounded-2xl`, credencial em
  `font-mono text-[13px]` dentro de `bg-black/30 rounded-xl`
- textos exatos: "Créditos Infinitos Lovable", "Minhas contas",
  "Crie contas com acesso à extensão — manualmente ou pra revender via link.",
  "E-mail da conta", `placeholder="cliente@exemplo.com"`, "Nome (opcional)", "Validade",
  "Criar conta", "Guarde a senha agora — ela não será exibida de novo e não existe recuperação.",
  "Links de revenda",
  "Quem pagar pelo seu link recebe a credencial de acesso por e-mail automaticamente.",
  "Título", "Valor (R$)", "Gerar link", "+30 dias", "Vitalícia", "Desvincular",
  "Copiar link", "Baixar Extensão"
- opções de validade reais: Vitalício / 7 dias / 30 dias / 90 dias / 365 dias / Personalizado…
- toasts reais: "Conta criada", "Credencial copiada", "Link criado e copiado"

Dado de exemplo usado no vídeo (fictício, mas consistente com o formato real):
`cliente@exemplo.com`, nome `João Silva`, senha `Xk7#mQ2p`, link `laranja.site/pay/creditos-lovable`,
valor `R$ 97,00` → taxa 20% = `R$ 19,40` → recebe `R$ 77,60`.

## Storyboard — 15 cenas, 4500 frames

Frames absolutos, 30fps. A soma das durações é exatamente 4500.

| # | Cena | Frames | Dur | Conteúdo |
|---|---|---|---|---|
| Y01 | Hook | 0–150 | 5s | Preto, caret piscando, kinetic text "CRÉDITOS **INFINITOS**" / "NO LOVABLE" / "**DE GRAÇA**". Beams laranja lentos. Logo canto inferior. |
| Y02 | O problema | 150–330 | 6s | Mock Lovable: créditos `12 → 3 → 0` (RollingNumber), botão vira cinza "Upgrade to continue", modal de paywall desliza. Câmera fecha no `0`, cena dessatura. Overlay: "acabou de novo." |
| Y03 | A solução | 330–540 | 7s | Flash laranja devolve a cor. Split: popup da extensão "✓ Conectado" à esquerda, Lovable com `0 → ∞` à direita. Selo crava no centro: **R$ 0,00 · 100% GRÁTIS**. |
| Y04 | Interstitial 1 | 540–630 | 3s | `PASSO 01` mono + "CRIAR SUA CONTA". Barra de progresso 1/3. |
| Y05 | Abrir o painel | 630–870 | 8s | `BrowserChrome` entra de baixo, blur→foco. URL digitada char-by-char: `laranja.site/app/lovable`. Enter, skeleton → conteúdo. Câmera pana pelo banner e desce ao card "Minhas contas". |
| Y06 | **Criar conta** | 870–1380 | 17s | Zoom 1.5x. Cursor → campo "E-mail da conta", borda acende; `KeyboardUI` sobe e as teclas acendem enquanto digita `cliente@exemplo.com`. Tab → "Nome": `João Silva`. Click em "Validade" → dropdown com as 6 opções reais → escolhe **Vitalício**. Botão "Criar conta" sai de disabled → gradiente; click com ripple; spinner 12f; toast "Conta criada". |
| Y07 | A senha | 1380–1650 | 9s | Bloco laranja faz reveal de altura. Zoom 1.8x na linha mono `cliente@exemplo.com · Xk7#mQ2p`. Aviso com ícone de chave pulsa. Click no ícone copiar → ✓ verde + toast "Credencial copiada". |
| Y08 | Interstitial 2 | 1650–1740 | 3s | `PASSO 02` · "USAR A EXTENSÃO". Progresso 2/3. |
| Y09 | Extensão em ação | 1740–2190 | 15s | Click "Baixar Extensão", barra de download 0→100%. Popup da extensão ancora na toolbar: e-mail + senha mascarada, "Entrar", spinner, "✓ Conectado". Corta pro Lovable: contador `0` → **∞** com bloom. Prompt digitado e respondido sem paywall. |
| Y10 | Interstitial 3 | 2190–2280 | 3s | "E DÁ PRA **VENDER** ISSO." Progresso 3/3. |
| Y11 | Link de revenda | 2280–2880 | 20s | Scroll até "Links de revenda". Digita Valor `97,00`; Validade `30 dias`. Linha de cálculo conta com RollingNumber: "Comprador paga **R$ 97,00** · você recebe **R$ 77,60** *(taxa 20%)*". Click "Gerar link" → toast "Link criado e copiado" → linha nova com `laranja.site/pay/creditos-lovable`. |
| Y12 | A venda acontecendo | 2880–3300 | 14s | Checkout `/pay/<slug>` do lado do comprador: QR Pix → "PAGO ✓". Volta ao painel: toast de venda, envelope voando (e-mail automático com a credencial), lista ganha linha marcada **Venda · Sem dispositivo**. Legenda: "o comprador vincula o PC dele no primeiro login." |
| Y13 | Gerenciar | 3300–3750 | 15s | Hover na linha; os 3 botões acendem em stagger: "+30 dias" (data rola 04/09 → 04/10), "Vitalícia" (data vira ∞), "Desvincular" (chip "Dispositivo vinculado" → "Sem dispositivo", ícone de corrente partindo). |
| Y14 | Recap | 3750–4200 | 15s | Bento de 4 cards em stagger, com os ícones reais do painel: `Extensão grátis` · `Contas ilimitadas` · `Link de revenda` · `Você recebe 80%`. Tilt sutil de parallax. |
| Y15 | CTA | 4200–4500 | 10s | Beams convergem, logo escala com spring, `laranja.site` em mono grande, seta pulsando "LINK NA DESCRIÇÃO", sub "crie sua conta grátis". Fade to black nos últimos 15 frames. |

Cortes, sem ambiguidade:

- **Corte seco** entrando em cada interstitial e no flash da solução: Y02→Y03, Y03→Y04,
  Y07→Y08, Y09→Y10.
- **Zoom-through** saindo de cada interstitial (embutido no fim da própria cena de
  interstitial): Y04→Y05, Y08→Y09, Y10→Y11.
- **`LightSweep`** de 12 frames como `TransitionSeries.Overlay` nos demais cortes:
  Y01→Y02, Y05→Y06, Y06→Y07, Y11→Y12, Y12→Y13, Y13→Y14, Y14→Y15.

Igual à composição vertical, `Overlay` **não** encurta a timeline — a soma das `Sequence`
continua 4500.

## Direção de arte

Regras válidas em todas as cenas, não decoração por cena:

**Luz e profundidade.** Fundo `#050505` com dois beams laranja volumétricos em deriva lenta e
grain de ~4% por cima (mata banding de gradiente). Todo mockup flutua sobre
`box-shadow: 0 60px 160px -40px rgba(255,106,0,.25)`. Elementos fora de foco recebem
`blur(6px)` real durante os zooms — nada nítido no fundo.

**Câmera.** Nunca estática por mais de 90 frames. Sempre via `Camera{zoom,x,y,tilt}`, com
deriva de ~1.5% de zoom mesmo nos holds (respiração). Zoom-through nos cortes de bloco.
Tilt de 0.6° no recap pra paralaxe.

**Movimento.** Nenhuma interpolação `linear` visível. Entradas em `EASE_OUT`
`bezier(.16,1,.3,1)` ou `SPRING_POP` (`damping:14, stiffness:160`); saídas ~60% mais rápidas
que as entradas. Listas e grids entram em stagger de 4 frames. Cursor com micro-overshoot
antes de pousar e **no mínimo 15 frames de repouso** sobre o alvo antes de qualquer click —
regra herdada dos comentários de `lib/timings.ts` (click no mesmo frame da chegada lê como
"mal chega e já corta").

**Tipografia.** Geist Sans / Geist Mono. Headings kinetic ≥120px, peso 700,
`letter-spacing: -0.04em`, com uma palavra em `#ff6a00` por frase. Labels mono uppercase
`tracking-[0.2em]` 11px. Números sempre tabulares via `RollingNumber`.

**Cor.** Só a paleta da marca: `#050505`, `#FF6A00`/`#FF8A1F`, `#ff8a3d`, branco em `/70 /50
/35 /25`, verde `#34d399` exclusivo de sucesso. Zero azul e zero roxo — inclusive no mockup do
Lovable, que fica cinza neutro pro laranja ganhar.

## Roteiro de narração

Entregue em `motion-stories/ROTEIRO-YT-LOVABLE.md`, gerado a partir dos marcos de
`timings-yt.ts` (fonte única — se um timing muda, o roteiro é regerado, não editado à mão).
Formato: uma linha por beat.

```
00:00–00:05  [Y01] "Os créditos do Lovable acabam rápido. E o upgrade é caro."
00:05–00:11  [Y02] "..."
```

Cada linha traz timecode inicial/final, o id da cena e a fala. Falas curtas o bastante pra
caber no intervalo em ritmo normal de leitura (~2.7 palavras/segundo). O texto na tela nunca
repete a fala palavra por palavra — complementa.

## Testes e verificação

- `motion-stories/src/lib/__tests__/` já roda em vitest. Adicionar
  `yt/lib/__tests__/timings-yt.test.ts` verificando: (1) soma de `dur` das 15 cenas === 4500
  === `TOTAL_YT`; (2) `start` de cada cena === soma dos `dur` anteriores (sem gap nem
  sobreposição); (3) todo marco interno de cena está dentro de `[0, dur]`.
- Teste de aritmética da taxa: `97,00 → taxa 19,40 → recebe 77,60`, batendo com
  `Math.ceil((valorCents * feeBps) / 10000)` de `app.lovable.tsx`, pra o número na tela não
  contradizer o produto.
- `npm run lint` (eslint + tsc) no `motion-stories/` precisa passar.
- Verificação visual: `npx remotion still YTLovable out/frame-NNNN.png --frame=N` em pelo
  menos um frame representativo por cena, conferido antes de renderizar o vídeo inteiro.
- Render final: `npx remotion render YTLovable out/yt-lovable.mp4`.

## Fora de escopo

- Alterar `src/routes/app.lovable.tsx` ou qualquer código do produto.
- Trilha sonora, TTS e edição de áudio.
- Legendas `.srt` / closed captions.
- Publicação no YouTube.
- Screenshots reais da extensão (o mockup é estilizado e assumidamente ilustrativo).

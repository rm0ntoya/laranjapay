# Storyboard — Vídeo Stories LaranjaPay (Remotion)

**Data:** 2026-07-17
**Formato:** 1080 × 1920 (9:16 vertical), 30 fps, mudo (sem áudio embutido)
**Duração total:** ~48s (1440 frames) — dentro do limite de 60s do Stories
**Stack:** Projeto Remotion novo e independente (ignora `motion/` existente)
**Fonte de fidelidade:** telas recriadas como componentes React a partir do código real (`siteclonaddo/src/pages/*` + `src/routes/app.receber.tsx`) — **não** prints. Zoom sem pixelar, estados animáveis (digitação, toggle, cronômetro), dados fictícios controlados.

---

## Decisão: mockup React vs prints

**Mockup React vence.** Justificativa registrada:

| Critério | Prints | Mockup React |
|---|---|---|
| Zoom cinematográfico | Pixela (bitmap 1x) | Nítido em qualquer escala (DOM renderizado por frame) |
| Digitação / toggle / cronômetro | Overlay falso sobre imagem estática | Estado real por frame |
| Fidelidade | Depende de login + captura | Mesma fonte de verdade (código do produto) |
| Dados sensíveis | Vaza saldo/nome reais | Fictícios controlados |
| Manutenção | Recapturar tudo se UI mudar | Editar componente |

Prints não serão usadas nem como base — o código-fonte é a referência.

---

## Design system do vídeo (extraído da landing laranja.site)

- **Fundo:** `#050505` com grain sutil + feixes de luz laranja difusos (como o hero da landing)
- **Laranja marca:** `#FF6A00` (primário), `#FF8A3D` (acento), `#FFB566` (avisos)
- **Verde sucesso:** emerald-400 (`#34d399`)
- **Tipografia texto grande:** sans (mesma da landing — headings `font-medium tracking-tight`)
- **Labels/eyebrows:** mono, uppercase, `tracking 0.14em`, `text-white/40`
- **Cartões UI:** `rounded-3xl border-white/[0.08] bg-black/40 backdrop-blur`
- **Janela desktop:** frame flutuante estilo Screen.studio — barra com 3 dots, cantos `rounded-2xl`, sombra profunda `0 40px 120px rgba(0,0,0,.8)`, leve tilt 3D nos momentos de pausa
- **Cursor:** seta macOS branca com sombra, movimento com spring (overshoot leve), "click ripple" laranja ao clicar
- **Animação de texto:** palavra por palavra — cada palavra sobe 20px + fade + blur(8→0), stagger ~4 frames, spring suave

---

## Timeline geral

| # | Cena | Início | Duração | Frames |
|---|------|--------|---------|--------|
| 1 | Intro kinetic text | 0:00 | 3.0s | 0–90 |
| 2 | Painel + zoom no menu Saque Automático | 0:03 | 4.0s | 90–210 |
| 3 | Configurando saque automático (toggle + digitação + salvar) | 0:07 | 9.0s | 210–480 |
| 4 | Interstitial "AGORA É SÓ VENDER" | 0:16 | 2.5s | 480–555 |
| 5 | Chuva de notificações PIX + saque automático executado | 0:18.5 | 5.5s | 555–720 |
| 6 | Interstitial "E PRA COBRAR NO PRIVADO?" | 0:24 | 2.5s | 720–795 |
| 7 | Chave PIX temporária (gerar + cronômetro 20:00) | 0:26.5 | 8.0s | 795–1035 |
| 8 | Conversa WhatsApp (chave enviada + comprovante) | 0:34.5 | 8.0s | 1035–1275 |
| 9 | Kinetic text "CHAVE PIX TEMPORÁRIA. NÃO SÓ QR CODE." | 0:42.5 | 3.0s | 1275–1365 |
| 10 | Outro — logo animado | 0:45.5 | 2.5s | 1365–1440 |

Transições entre cenas: 8–12 frames, alternando **wipe de luz laranja** (feixe diagonal atravessa a tela) e **zoom-through** (câmera mergulha no elemento e emerge na cena seguinte).

---

## Cena 1 — Intro (0–90)

- Fundo #050505, grain, feixe de luz laranja se acendendo devagar (opacity 0→0.6)
- Frame 0–20: logo LaranjaPay (ícone laranja) escala 0.6→1 com spring, glow laranja pulsando
- Frame 20–75: texto kinetic, palavra por palavra:
  - Eyebrow mono: `GATEWAY PIX` (fade primeiro)
  - Heading grande (72px, 3 linhas): **"LaranjaPay faz o que você precisa."** — "precisa" em laranja #FF6A00
- Frame 75–90: transição — feixe de luz varre diagonal, revela cena 2

## Cena 2 — Painel + zoom no menu (90–210)

- Janela desktop flutuante (≈92% da largura, centralizada, tilt 3D sutil ~4°) mostrando o painel LaranjaPay: sidebar escura + dashboard com saldo fictício (`R$ 12.847,32`), gráfico, extrato
- Frame 90–130: janela entra de baixo com spring, endireita o tilt
- Frame 130–165: cursor desliza até o item de menu **"Saque Automático"** (ícone Zap); hover state acende (bg white/[0.06])
- Frame 165–180: click → ripple laranja; câmera inicia zoom 1.0→2.2 centrado no item
- Frame 180–210: zoom-through — item de menu preenche a tela, corta pra cena 3 já na página

## Cena 3 — Configurando saque automático (210–480)

Página `Saque Automático` real (recriada de `SaqueAutomaticoPage.tsx`): header "Configuração / Saque automático", badge "Inativo" cinza, banner "Não deixe dinheiro parado", card "Regra de saque" + card "Conta de destino".

Câmera trabalha em zooms parciais (1.4–1.8x) seguindo a ação:

- **210–240**: página assenta; badge "Inativo" visível; câmera zoom 1.6x no card "Regra de saque"
- **240–270**: cursor clica no toggle "Saque por limite" → knob desliza com spring, trilha fica **#FF6A00**; badge no header vira **"Ativo"** verde com micro-bounce
- **270–330**: cursor clica no campo "Valor gatilho"; borda foca laranja; digitação char-by-char com caret piscando: `500,00` (aparece "R$ 500,00", fonte 2xl tabular). Ritmo ~3 frames/char com variação humana
- **330–390**: pan da câmera pro card "Conta de destino"; campo "Chave PIX" foca; digitação: `ruan@laranja.site` (~2 frames/char)
- **390–440**: zoom out pra 1.2x; cursor desce até **"Salvar configuração"** (botão laranja btn-brand); click → ripple
- **440–480**: botão vira **"✓ Salvo!"** com spring; check verde pulsa; câmera segura 20 frames; wipe laranja pra cena 4

## Cena 4 — Interstitial (480–555)

- Fundo escuro + feixe de luz
- Kinetic text palavra por palavra, 64px: **"Agora é só vender."** — "vender" em laranja
- Eyebrow mono acima: `SAQUE AUTOMÁTICO ATIVO` com dot verde pulsando

## Cena 5 — Notificações PIX (555–720)

- Volta a janela do painel (dashboard), câmera parada em 1.1x, tilt 3D leve
- **555–660**: toasts de notificação empilham no canto superior direito da janela, um a cada ~25 frames, spring de entrada (desliza da direita + scale):
  - `PIX recebido · R$ 89,90 · Maria S.`
  - `PIX recebido · R$ 247,00 · Pedro L.`
  - `PIX recebido · R$ 150,00 · Ana C.`
  - Cada toast: card escuro, ícone ArrowDownLeft verde, valor tabular
- Saldo no dashboard **conta pra cima** (rolling numbers, tabular-nums) a cada toast: 12.847,32 → 12.937,22 → 13.184,22 → 13.334,22
- **660–720**: toast especial maior, borda laranja, ícone Zap: `Saque automático executado · R$ 13.334,22 → sua chave PIX` — saldo rola pra R$ 0,00; badge "Ativo" pisca. Zoom 1.4x nesse toast. Transição.

## Cena 6 — Interstitial (720–795)

- Kinetic text: **"E pra cobrar no privado?"** — sem QR, sem link. Eyebrow: `CHAVE PIX TEMPORÁRIA`

## Cena 7 — Chave temporária (795–1035)

Tela "Receber" real (recriada de `app.receber.tsx`, modo chave temporária): painel explicativo "Gera uma chave Pix aleatória (EVP), válida por 20 minutos" + área central.

- **795–840**: janela entra; estado vazio "Nenhuma chave temporária ativa"; câmera 1.3x
- **840–885**: cursor até botão **"Gerar chave temporária"** (ícone KeyRound); hover; click ripple
- **885–930**: spinner breve (12 frames) → chave aparece com stagger: `a3f9c2e1-7b4d-4e88-9f21-c0d5a6b83e47` em mono, botão "Copiar" ao lado
- **930–1005**: zoom 1.8x no **CountdownRing**: anel laranja com `20:00` no centro; anel anima e o relógio conta regressivo em time-lapse acelerado (20:00 → 19:57 em tempo real de cena, com micro-jump estilizado pra mostrar que corre). Label mono: `EXPIRA EM`
- **1005–1035**: cursor clica "Copiar" → vira "✓ Copiado!" verde. Zoom-through pra cena 8

## Cena 8 — WhatsApp (1035–1275)

Mock fiel de conversa WhatsApp dark mode (fundo #0b141a, bolhas #005c4b/#202c33, header com avatar + "Cliente" + online), ocupando frame de celular centralizado (~78% largura).

- **1035–1080**: tela entra; última mensagem do cliente visível: `"me passa a chave pix?"` (bolha esquerda)
- **1080–1140**: indicador "digitando…" → bolha direita entra com spring: a chave `a3f9c2e1-7b4d-...` em mono + ✓✓ azul
- **1140–1185**: bolha esquerda: `"opa, agora ficou fácil 🙌"`
- **1185–1245**: bolha esquerda com **comprovante PIX** (card interno: "Comprovante de transferência · R$ 350,00 · ✓ concluído")
- **1245–1275**: bolha direita: `"recebido! 🍊"` + reação. Wipe laranja

## Cena 9 — Kinetic text final (1275–1365)

- Palavra por palavra, 60px: **"Chave PIX temporária. Não só QR code."** — "temporária" em laranja
- Sub mono: `VÁLIDA POR 20 MINUTOS · GERADA EM 1 CLIQUE`

## Cena 10 — Outro (1365–1440)

- Logo LaranjaPay centro, escala com spring + glow laranja respirando
- Tagline mono abaixo: `GATEWAY DE PAGAMENTOS PIX` (fade)
- Fundo: feixes de luz convergem pro logo e apagam suave (fade to black nos últimos 15 frames)
- Sem domínio/CTA textual (link vai no sticker do Stories)

---

## Arquitetura do projeto Remotion

```
motion-stories/            # projeto novo, independente
├── src/
│   ├── Root.tsx           # composição StoriesLaranjaPay 1080x1920@30
│   ├── Video.tsx          # sequência master (Series de cenas)
│   ├── scenes/            # 1 arquivo por cena (Scene01Intro.tsx … Scene10Outro.tsx)
│   ├── ui/                # telas do produto recriadas (visual only, props de estado)
│   │   ├── PainelWindow.tsx      # frame desktop + sidebar + dashboard
│   │   ├── SaqueAutomaticoUI.tsx # props: toggleOn, gatilhoText, chaveText, saved
│   │   ├── ReceberTempKeyUI.tsx  # props: state(empty|loading|active), countdown, copied
│   │   └── WhatsAppUI.tsx        # props: messages[] com timing
│   ├── components/        # Cursor, KineticText, Toast, RollingNumber, LightSweep, Grain
│   └── lib/               # easings, springs, timings.ts (constantes de frame centralizadas)
```

- Telas UI são componentes **puros controlados por props** — cada cena dirige o estado via `useCurrentFrame()` + `interpolate`/`spring`. Zero estado interno.
- `timings.ts` centraliza todos os marcos de frame (tabela acima) — ajustar ritmo = editar um arquivo.
- Câmera: wrapper `<Camera zoom={} x={} y={} tilt={}>` com transform 3D, animado por spring por cena.
- Digitação: helper `typewriter(text, startFrame, cps)` retorna substring por frame + caret.
- Render: `npx remotion render StoriesLaranjaPay out/stories-laranjapay.mp4 --codec h264`

## Fora de escopo

- Áudio/trilha (decisão: mudo)
- Versão mobile das telas
- Variações de duração/corte pra Reels/TikTok (possível depois, mesmo projeto)

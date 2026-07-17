// Marcos de frame centralizados — tabela "Timeline geral" do storyboard.
// Cada cena tem {start, dur} absolutos em frames (30fps). Marcos internos
// (sub-propriedades) são relativos ao início da própria cena.

export const T = {
  // Cena 1 — Intro kinetic text (0–90)
  s01: {
    start: 0,
    dur: 90,
    logoScaleEnd: 20, // frame 0–20: logo escala 0.6→1
    eyebrowStart: 20, // frame 20–75: texto kinetic
    headingStart: 30,
    transitionStart: 75, // 75–90: wipe de luz
  },

  // Cena 2 — Painel + zoom no menu Saque Automático (90–210)
  s02: {
    start: 90,
    dur: 120,
    windowEnterEnd: 35, // 90–125 (rel 0–35): janela entra
    cursorSlideStart: 35, // 125–155 (rel 35–65): cursor desliza até o item
    cursorSlideEnd: 65,
    hoverSaqueStart: 58, // hover acende um pouco antes da chegada, pra já
    // estar "aceso" quando o cursor pousa de vez (registra pro espectador)
    clickFrame: 82, // 172 abs (rel 82): click só depois de ~17f de repouso
    // sobre o item (65→82) — antes o click acontecia no MESMO frame da
    // chegada (cursorSlideEnd==clickFrame==75), sem tempo de repouso; na
    // playback contínua isso lia como "mal chega e já corta".
    zoomStart: 35, // == cursorSlideStart: câmera acompanha o cursor desde
    // que ele começa a se mover, não só depois do click — antes o zoom só
    // começava em 82 e o cursor "andava sozinho" sem a câmera reagir.
    zoomThroughStart: 95, // 177–210 (rel 95–120): zoom-through, mais tempo
    // de rampa e zoom máximo maior (ver S02PainelZoom) pra ficar dramático.
  },

  // Cena 3 — Configurando saque automático (210–480)
  s03: {
    start: 210,
    dur: 270,
    // Coreografia de câmera reprojetada (feedback de playback real): antes
    // ia direto pra 1.6x no card e clicava o toggle sem o espectador nunca
    // ler o que estava sendo ativado. Agora: (1) zoom BEM grande no texto
    // do rótulo do toggle pra dar tempo de ler, (2) puxa a câmera pra trás
    // e pana pro toggle em si (zoom reduzido) pro click, (3) segue pro
    // zoom-in nos campos como antes.
    cardZoomStart: 0, // 210: zoom começa a subir bem forte, mirando o rótulo
    labelZoomPeak: 15, // 225 abs → rel 15: zoom no pico (~2.2x), no rótulo
    pullbackStart: 25, // 235 abs → rel 25: começa a puxar/panar pro toggle
    toggleClick: 48, // 258 abs → rel 48: clica toggle já com câmera assentada
    toggleDone: 70, // trilha/badge terminam de animar
    gatilhoFocusStart: 70, // foca campo Valor gatilho logo após o toggle
    typeGatilhoStart: 80, // início da digitação char-by-char
    typeGatilhoEnd: 122,
    panToDestStart: 122, // pan pro card "Conta de destino"
    chaveFocusStart: 130, // foco no campo Chave PIX (logo após pan iniciar)
    typeChaveStart: 130,
    typeChaveEnd: 176,
    zoomOutStart: 176, // zoom out 1.2x
    saveClick: 214, // click "Salvar configuração"
    savedStart: 220, // botão vira "✓ Salvo!"
    holdStart: 236, // câmera segura antes da transição
    transitionStart: 250,
  },

  // Cena 4 — Interstitial "AGORA É SÓ VENDER" (480–555)
  s04: {
    start: 480,
    dur: 75,
    eyebrowStart: 0,
    headingStart: 10,
    dotPulseStart: 0,
  },

  // Cena 5 — Chuva de notificações PIX + saque automático (555–720)
  s05: {
    start: 555,
    dur: 165,
    toast1: 10, // 565 abs: PIX Maria S.
    toast2: 35, // 590 abs: PIX Pedro L.
    toast3: 60, // 615 abs: PIX Ana C.
    toastsEnd: 105, // 660 abs: fim da fase de toasts normais
    specialToastStart: 105, // 660 abs: toast especial saque automático entra
    balanceDrainStart: 110, // 665 abs: saldo começa a drenar pra zero
    balanceDrainEnd: 140, // 695 abs: saldo chega a zero
    badgeBlinkStart: 130, // 685 abs: badge "Ativo" começa a piscar
    zoomSpecialStart: 115, // 670 abs: câmera começa zoom 1.1→1.4 no toast
    zoomSpecialEnd: 150, // 705 abs: zoom termina em 1.4x
  },

  // Cena 6 — Interstitial "E PRA COBRAR NO PRIVADO?" (720–795)
  s06: {
    start: 720,
    dur: 75,
    eyebrowStart: 0,
    headingStart: 10,
  },

  // Cena 7 — Chave PIX temporária (795–1035)
  s07: {
    start: 795,
    dur: 240,
    emptyStateStart: 0, // 795–840: estado vazio
    cursorToButtonStart: 45, // 840–885: cursor até "Gerar chave"
    clickFrame: 90, // 885 abs → rel 90: click ripple
    spinnerStart: 90,
    spinnerEnd: 102, // spinner de 12 frames
    keyAppearStart: 102, // 885–930: chave aparece com stagger
    countdownZoomStart: 135, // 930 abs → rel 135: zoom 1.8x no CountdownRing
    countdownTimelapseEnd: 210, // 1005 abs → rel 210
    copyClick: 210, // 1005 abs → rel 210: clica "Copiar"
    copiedStart: 216,
    transitionStart: 230,
  },

  // Cena 8 — Conversa WhatsApp (1035–1275)
  s08: {
    start: 1035,
    dur: 240,
    screenEnterEnd: 45, // 1035–1080
    typingIndicatorStart: 45, // 1080–1140
    keyBubbleStart: 90,
    replyBubbleStart: 105, // 1140–1185
    receiptBubbleStart: 150, // 1185–1245
    finalBubbleStart: 210, // 1245–1275
  },

  // Cena 9 — Kinetic text final (1275–1365)
  s09: {
    start: 1275,
    dur: 90,
    headingStart: 0,
    subStart: 45,
  },

  // Cena 10 — Outro (1365–1440)
  s10: {
    start: 1365,
    dur: 75,
    logoScaleStart: 0,
    taglineStart: 20,
    fadeToBlackStart: 60, // últimos 15 frames
  },
} as const;

export const TOTAL_FRAMES = 1440;

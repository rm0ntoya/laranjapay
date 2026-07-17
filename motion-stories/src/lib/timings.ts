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
    windowEnterEnd: 40, // 90–130 (rel 0–40): janela entra
    cursorSlideStart: 40, // 130–165 (rel 40–75)
    cursorSlideEnd: 75,
    clickFrame: 75, // 165–180 (rel 75–90): click + ripple
    zoomStart: 75,
    zoomThroughStart: 90, // 180–210 (rel 90–120): zoom-through
  },

  // Cena 3 — Configurando saque automático (210–480)
  s03: {
    start: 210,
    dur: 270,
    cardZoomStart: 0, // 210–240: zoom 1.6x no card
    toggleClick: 30, // 240 abs → rel 30: clica toggle
    toggleDone: 60, // trilha/badge terminam de animar
    gatilhoFocusStart: 60, // 270 abs → rel 60: foca campo Valor gatilho
    typeGatilhoStart: 72, // início da digitação char-by-char (~logo após foco)
    typeGatilhoEnd: 120, // 330 abs → rel 120
    panToDestStart: 120, // 330–390: pan pro card "Conta de destino"
    chaveFocusStart: 128, // foco no campo Chave PIX (logo após pan iniciar)
    typeChaveStart: 128,
    typeChaveEnd: 180, // 390 abs → rel 180
    zoomOutStart: 180, // 390–440: zoom out 1.2x
    saveClick: 224, // 434 abs aprox → rel 224: click "Salvar configuração"
    savedStart: 230, // 440 abs → rel 230: botão vira "✓ Salvo!"
    holdStart: 250, // câmera segura ~20 frames
    transitionStart: 260,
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

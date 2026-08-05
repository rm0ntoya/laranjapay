// Marcos de frame do vídeo YouTube (1920x1080, 30fps, 4500 frames = 2min30).
// Mesma convenção da composição vertical (lib/timings.ts): cada cena tem
// {start, dur} ABSOLUTOS; todo marco interno é RELATIVO ao início da cena.
// Esta tabela é a fonte única — o roteiro de narração é gerado a partir dela.

export const TY = {
  // Y01 — Hook kinetic text (0–150)
  y01: {
    start: 0,
    dur: 150,
    caretStart: 0,
    linha1Start: 12, // "CRÉDITOS INFINITOS"
    linha2Start: 30, // "NO LOVABLE"
    linha3Start: 52, // "DE GRAÇA"
    logoStart: 80,
  },

  // Y02 — O problema: créditos acabando (150–330)
  y02: {
    start: 150,
    dur: 180,
    appEnterEnd: 20,
    counter12: 25, // contador em 12
    counter3: 60, // cai pra 3
    counter0: 95, // cai pra 0
    paywallStart: 110, // modal "Upgrade to continue" desliza
    desaturateStart: 130, // cena perde cor
    overlayStart: 145, // legenda "acabou de novo."
    zoomStart: 90, // câmera fecha no contador
  },

  // Y03 — A solução: extensão + créditos infinitos (330–540)
  y03: {
    start: 330,
    dur: 210,
    flashStart: 0, // flash laranja devolve a cor
    splitStart: 12, // painéis esquerda/direita entram
    popupConnected: 45, // popup vira "Conectado"
    infinityStart: 70, // contador 0 → ∞
    seloStart: 110, // selo "R$ 0,00 · 100% GRÁTIS" crava
    holdStart: 140,
  },

  // Y04 — Interstitial "PASSO 01 · CRIAR SUA CONTA" (540–630)
  y04: {
    start: 540,
    dur: 90,
    eyebrowStart: 0,
    headingStart: 8,
    progressStart: 20,
    zoomThroughStart: 68, // saída zoom-through pra Y05
  },

  // Y05 — Abrir o painel (630–870)
  y05: {
    start: 630,
    dur: 240,
    windowEnterEnd: 30, // janela entra de baixo, blur → foco
    urlTypeStart: 34, // digita laranja.site/app/lovable
    urlTypeEnd: 96,
    enterFrame: 102, // Enter
    skeletonEnd: 126, // skeleton → conteúdo
    panBannerStart: 132, // pana pelo banner
    panContasStart: 186, // desce até o card "Minhas contas"
    holdStart: 220,
  },

  // Y06 — Criar conta (870–1380) — cena âncora do vídeo
  y06: {
    start: 870,
    dur: 510,
    zoomCardEnd: 24, // fecha em 1.5x no card
    cursorEmailEnd: 40, // cursor chega no campo E-mail
    keyboardEnterEnd: 46, // teclado sobe do rodapé
    emailClick: 58, // click no campo (>=15f depois da chegada)
    typeEmailStart: 66,
    typeEmailEnd: 168, // "cliente@exemplo.com"
    tabToNome: 178,
    typeNomeStart: 186,
    typeNomeEnd: 236, // "João Silva"
    cursorSelectEnd: 258, // cursor chega no select Validade
    selectClick: 276, // abre dropdown
    dropdownOpenEnd: 292,
    optionHover: 306, // hover em "Vitalício"
    optionClick: 324, // escolhe "Vitalício"
    keyboardExitEnd: 344, // teclado desce
    cursorButtonEnd: 366, // cursor chega no botão "Criar conta"
    buttonEnabled: 324, // botão sai de disabled no mesmo frame da escolha
    criarClick: 390, // click (>=15f depois da chegada)
    spinnerEnd: 414, // spinner de 24 frames
    toastStart: 416, // toast "Conta criada"
    toastEnd: 486,
    holdStart: 470,
  },

  // Y07 — A senha gerada (1380–1650)
  y07: {
    start: 1380,
    dur: 270,
    blocoRevealEnd: 26, // bloco laranja abre por altura
    zoomCredEnd: 62, // zoom 1.8x na linha da credencial
    avisoPulseStart: 70, // aviso da chave pulsa
    cursorCopyEnd: 130, // cursor chega no ícone copiar
    copyClick: 150, // click
    copiedStart: 154, // ícone vira ✓ verde
    toastStart: 156, // toast "Credencial copiada"
    toastEnd: 226,
    pullbackStart: 210,
  },

  // Y08 — Interstitial "PASSO 02 · USAR A EXTENSÃO" (1650–1740)
  y08: {
    start: 1650,
    dur: 90,
    eyebrowStart: 0,
    headingStart: 8,
    progressStart: 20,
    zoomThroughStart: 68,
  },

  // Y09 — Extensão em ação (1740–2190)
  y09: {
    start: 1740,
    dur: 450,
    cursorDownloadEnd: 26,
    downloadClick: 44,
    downloadBarEnd: 92, // barra 0 → 100%
    popupEnterEnd: 116, // popup ancora na toolbar
    typeLoginStart: 124,
    typeLoginEnd: 208, // e-mail + senha mascarada
    entrarClick: 226,
    spinnerEnd: 250,
    connectedStart: 252, // "Conectado"
    cutLovable: 286, // corta pra tela do Lovable
    infinityStart: 310, // contador 0 → ∞ com bloom
    promptTypeStart: 350,
    promptTypeEnd: 410,
    holdStart: 420,
  },

  // Y10 — Interstitial "E DÁ PRA VENDER ISSO." (2190–2280)
  y10: {
    start: 2190,
    dur: 90,
    eyebrowStart: 0,
    headingStart: 8,
    progressStart: 20,
    zoomThroughStart: 68,
  },

  // Y11 — Link de revenda (2280–2880)
  y11: {
    start: 2280,
    dur: 600,
    scrollEnd: 60, // scroll até o card "Links de revenda"
    cursorValorEnd: 92,
    valorClick: 112,
    typeValorStart: 120,
    typeValorEnd: 168, // "97,00"
    calcStart: 176, // linha de cálculo aparece
    calcRollEnd: 236, // RollingNumber conta até 97,00 / 77,60
    cursorValidadeEnd: 268,
    validadeClick: 288,
    validadeChosen: 320, // "30 dias"
    cursorGerarEnd: 356,
    gerarClick: 380,
    spinnerEnd: 404,
    toastStart: 406, // "Link criado e copiado"
    toastEnd: 476,
    linhaListaStart: 420, // linha nova entra na lista
    zoomLinkEnd: 500, // zoom na URL do link
    holdStart: 540,
  },

  // Y12 — A venda acontecendo (2880–3300)
  y12: {
    start: 2880,
    dur: 420,
    checkoutEnterEnd: 30, // checkout do comprador entra
    qrStart: 40,
    pagoStart: 110, // "PAGO"
    cutPainelStart: 150, // volta pro painel do vendedor
    toastVendaStart: 165,
    envelopeStart: 200, // e-mail voando pro comprador
    envelopeEnd: 260,
    linhaVendaStart: 270, // linha "Venda · Sem dispositivo" entra
    legendaStart: 320, // legenda sobre vínculo de dispositivo
    holdStart: 380,
  },

  // Y13 — Gerenciar contas (3300–3750)
  y13: {
    start: 3300,
    dur: 450,
    hoverLinhaStart: 20,
    botoesStaggerStart: 30,
    cursor30End: 70,
    click30: 90, // "+30 dias"
    dataRollEnd: 130, // 04/09 → 04/10
    cursorVitaliciaEnd: 170,
    clickVitalicia: 190,
    infinityDataEnd: 226,
    cursorDesvincularEnd: 266,
    clickDesvincular: 286,
    correnteEnd: 330, // chip vira "Sem dispositivo"
    pullbackStart: 380,
  },

  // Y14 — Recap bento (3750–4200)
  y14: {
    start: 3750,
    dur: 450,
    card1Start: 10,
    card2Start: 24,
    card3Start: 38,
    card4Start: 52,
    tiltStart: 70,
    holdStart: 380,
  },

  // Y15 — CTA final (4200–4500)
  y15: {
    start: 4200,
    dur: 300,
    beamsConvergeStart: 0,
    logoStart: 14,
    urlStart: 46,
    setaStart: 80,
    subStart: 104,
    fadeToBlackStart: 285, // últimos 15 frames
  },
} as const;

export const YT_SCENES = [
  TY.y01, TY.y02, TY.y03, TY.y04, TY.y05,
  TY.y06, TY.y07, TY.y08, TY.y09, TY.y10,
  TY.y11, TY.y12, TY.y13, TY.y14, TY.y15,
];

export const TOTAL_YT = 4500;

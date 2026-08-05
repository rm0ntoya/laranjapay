// Geometria compartilhada por todas as cenas de browser (Y05, Y06, Y07,
// Y09, Y11, Y12, Y13). Tudo aqui é constante — nenhuma dependência de frame.
//
// Convenção: o conteúdo da página é autorado em coordenadas LOCAIS do
// viewport (0,0 = canto superior esquerdo da área de conteúdo, abaixo da
// barra do navegador) e renderizado sem escala interna. toScreen() converte
// local → tela. A lição da S03SaqueConfig vale aqui: se o offset da barra
// não entrar na conta, todo alvo de cursor fica alguns dezenas de px alto
// demais e o ripple do clique renderiza fora do elemento.

export const SCREEN_W = 1920;
export const SCREEN_H = 1080;
export const SCREEN_CENTER = {x: SCREEN_W / 2, y: SCREEN_H / 2};

export const WINDOW_LEFT = 80;
export const WINDOW_TOP = 56;
export const WINDOW_WIDTH = 1760;
export const CHROME_BAR = 72; // altura da barra do navegador (abas + URL)

export const VIEWPORT_TOP = WINDOW_TOP + CHROME_BAR; // 128
export const VIEWPORT_W = WINDOW_WIDTH; // 1760
export const VIEWPORT_H = 896; // 128 + 896 = 1024, sobra 56px de respiro

export const toScreen = (localX: number, localY: number) => ({
  x: WINDOW_LEFT + localX,
  y: VIEWPORT_TOP + localY,
});

/**
 * Translate que, depois do scale(zoom) em torno do centro da tela, deixa
 * `poi` exatamente no centro do quadro. Independente do zoom — mesma
 * fórmula usada na S03SaqueConfig.
 */
export const camTo = (poi: {x: number; y: number}) => ({
  x: SCREEN_CENTER.x - poi.x,
  y: SCREEN_CENTER.y - poi.y,
});

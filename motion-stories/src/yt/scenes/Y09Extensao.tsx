import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {Caret} from '../../components/Caret';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI} from '../ui/ContasCardUI';
import {ExtensionPopupUI} from '../ui/ExtensionPopupUI';
import {LovableAppUI} from '../ui/LovableAppUI';
import {camTo, toScreen, SCREEN_CENTER, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {C, fontMono} from '../../lib/theme';
import {EASE_INOUT, enter, typewriter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const EMAIL = 'cliente@exemplo.com';
const SENHA_MASCARA = '••••••••';
const PROMPT = 'cria uma landing de vendas';

// Botão "Baixar Extensão" dentro do banner: estimativa original do brief
// era local (196, 300) — still em frame=1784 (downloadClick) mostrou o
// ripple do clique ~50px acima e ~12px à esquerda do botão real (câmera
// centrada no ponto errado). Medido no PNG: botão real cai em local
// (208, 348).
const S_DOWNLOAD = toScreen(208, 348);
// Botão "Entrar" do popup, ancorado no canto superior direito do viewport.
const POPUP_RIGHT = 120;
const POPUP_TOP = 70;
const S_ENTRAR = toScreen(1760 - POPUP_RIGHT - 190, POPUP_TOP + 260);

// A barra de download fica ancorada no rodapé do viewport (mimetiza o
// indicator real do Chrome, que aparece no rodapé da JANELA, não perto do
// link clicado) — local (188, 844), ~500px abaixo do botão. Still em
// frame=1830 (86% do preenchimento) mostrou a barra inteiramente fora de
// quadro: a câmera já tinha saído de S_DOWNLOAD rumo a S_ENTRAR antes da
// barra terminar de encher, porque o pan cobria o intervalo inteiro
// downloadClick→popupEnterEnd (44→116), sobrepondo o preenchimento da barra
// (44→92). Fix: um plano mais aberto que enquadra botão + barra ao mesmo
// tempo, mantido fixo enquanto a barra enche; o pan pro popup só começa
// depois que ela termina (downloadBarEnd→popupEnterEnd).
const S_DOWNLOAD_WIDE = toScreen(198, 596);
const ZOOM_WIDE = 1.3;

/**
 * Y09 — instala, entra e mostra o resultado. O corte interno (cutLovable)
 * troca o palco: antes dele o palco é o painel, depois é o Lovable em tela
 * cheia. Duas metades numa cena só porque a narração é contínua.
 */
export const Y09Extensao: React.FC = () => {
  const frame = useCurrentFrame();
  const noLovable = frame >= TY.y09.cutLovable;

  // --- Metade 1: painel + popup ---------------------------------------
  const downloadPressed = frame >= TY.y09.downloadClick && frame < TY.y09.downloadClick + 6;
  const downloadBar = enter(frame, TY.y09.downloadClick, TY.y09.downloadBarEnd - TY.y09.downloadClick);
  const popupProgress = enter(frame, TY.y09.downloadBarEnd, TY.y09.popupEnterEnd - TY.y09.downloadBarEnd);

  const metadeLogin = Math.floor((TY.y09.typeLoginStart + TY.y09.typeLoginEnd) / 2);
  const emailDigitado = typewriter(EMAIL, frame, TY.y09.typeLoginStart, 3);
  const senhaDigitada = typewriter(SENHA_MASCARA, frame, metadeLogin, 4);
  // `frame < entrarClick` tem que ser o guard MAIS EXTERNO: a versão
  // original testava só dentro do ramo "senha", então ao passar de
  // entrarClick a condição caía no fallback `frame >= typeLoginStart` e
  // devolvia 'email' de novo — o campo de e-mail reacendia o anel laranja
  // de foco bem na hora em que o spinner já estava girando (visto no still
  // do frame do clique). Depois do clique nenhum campo deve estar focado.
  const focusLogin: 'none' | 'email' | 'senha' =
    frame >= TY.y09.entrarClick
      ? 'none'
      : frame >= metadeLogin
        ? 'senha'
        : frame >= TY.y09.typeLoginStart
          ? 'email'
          : 'none';

  const entrarPressed = frame >= TY.y09.entrarClick && frame < TY.y09.entrarClick + 6;
  const spinner = frame >= TY.y09.entrarClick && frame < TY.y09.spinnerEnd;
  const connected = frame >= TY.y09.connectedStart;

  // Plano aberto (ZOOM_WIDE, S_DOWNLOAD_WIDE) do frame 0 até a barra
  // terminar de encher (downloadBarEnd) — cobre o clique E o preenchimento
  // no mesmo enquadramento. Só então a câmera fecha e pana pro popup,
  // chegando em S_ENTRAR exatamente em popupEnterEnd (quando o popup some
  // 100% aberto).
  const zoom1 = interpolate(
    frame,
    [0, TY.y09.downloadClick, TY.y09.downloadBarEnd, TY.y09.popupEnterEnd, TY.y09.cutLovable],
    [ZOOM_WIDE, ZOOM_WIDE, ZOOM_WIDE, 1.55, 1.55],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const foco1X = interpolate(
    frame,
    [0, TY.y09.downloadBarEnd, TY.y09.popupEnterEnd],
    [S_DOWNLOAD_WIDE.x, S_DOWNLOAD_WIDE.x, S_ENTRAR.x],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const foco1Y = interpolate(
    frame,
    [0, TY.y09.downloadBarEnd, TY.y09.popupEnterEnd],
    [S_DOWNLOAD_WIDE.y, S_DOWNLOAD_WIDE.y, S_ENTRAR.y],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const cam1 = camTo({x: foco1X, y: foco1Y});

  // --- Metade 2: Lovable ----------------------------------------------
  const infinito = frame >= TY.y09.infinityStart;
  const bloom = enter(frame, TY.y09.infinityStart, 26);
  const prompt = typewriter(PROMPT, frame, TY.y09.promptTypeStart, 2);
  const zoom2 = interpolate(frame, [TY.y09.cutLovable, TY.y09.dur], [1.12, 1.0], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  if (noLovable) {
    return (
      <AbsoluteFill>
        <Background beams={1} />
        <Camera zoom={zoom2}>
          <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
            <div
              className="rounded-2xl overflow-hidden border border-white/[0.08]"
              style={{
                width: 1500,
                height: 840,
                position: 'relative',
                boxShadow: '0 60px 160px -40px rgba(255,106,0,0.3)',
              }}
            >
              <LovableAppUI
                creditos={infinito ? 'infinito' : 0}
                bloom={bloom}
                prompt={prompt}
                resposta={frame >= TY.y09.promptTypeEnd}
              />
            </div>
          </AbsoluteFill>
        </Camera>
        <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 42}}>
          <span
            style={{
              fontFamily: fontMono,
              fontSize: 22,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              color: C.accent,
              opacity: bloom,
            }}
          >
            créditos infinitos · sem paywall
          </span>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  const cursorPath = [
    {x: SCREEN_CENTER.x, y: SCREEN_CENTER.y + 220, frame: 0},
    {x: S_DOWNLOAD.x, y: S_DOWNLOAD.y, frame: TY.y09.cursorDownloadEnd},
    {x: S_DOWNLOAD.x, y: S_DOWNLOAD.y, frame: TY.y09.downloadBarEnd},
    {x: S_ENTRAR.x, y: S_ENTRAR.y, frame: TY.y09.entrarClick - 20},
    {x: S_ENTRAR.x, y: S_ENTRAR.y, frame: TY.y09.cutLovable},
  ];

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom1} x={cam1.x} y={cam1.y}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI downloadPressed={downloadPressed}>
                <ContasCardUI
                  email=""
                  nome=""
                  validade="Vitalício"
                  focusField="none"
                  botaoDisabled
                  contas={[
                    {
                      email: EMAIL,
                      validade: 'Vitalício',
                      origem: 'Manual',
                      device: 'Sem dispositivo',
                    },
                  ]}
                />
              </LovablePageUI>

              {/* Barra de download ancorada no rodapé do viewport */}
              {downloadBar > 0 ? (
                <div
                  style={{
                    position: 'absolute',
                    left: 28,
                    bottom: 24,
                    width: 320,
                    padding: 14,
                    borderRadius: 14,
                    background: '#0d0906',
                    border: '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  <p style={{fontFamily: fontMono, fontSize: 12, color: 'rgba(255,255,255,0.6)'}}>
                    creditos-infinitos.zip
                  </p>
                  <div
                    style={{
                      marginTop: 8,
                      height: 5,
                      borderRadius: 999,
                      background: 'rgba(255,255,255,0.1)',
                    }}
                  >
                    <div
                      style={{
                        width: `${downloadBar * 100}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: C.brand,
                      }}
                    />
                  </div>
                </div>
              ) : null}

              {/* Popup da extensão ancorado no canto superior direito */}
              {popupProgress > 0 ? (
                <div style={{position: 'absolute', right: POPUP_RIGHT, top: POPUP_TOP}}>
                  <ExtensionPopupUI
                    email={emailDigitado}
                    senhaMascarada={senhaDigitada}
                    focusField={focusLogin}
                    caret={<Caret visible={focusLogin !== 'none'} />}
                    pressed={entrarPressed}
                    spinner={spinner}
                    connected={connected}
                    progress={popupProgress}
                  />
                </div>
              ) : null}
            </BrowserChrome>
          </div>
        </AbsoluteFill>
        <Cursor
          path={cursorPath}
          clickFrames={[TY.y09.downloadClick, TY.y09.entrarClick]}
        />
      </Camera>
    </AbsoluteFill>
  );
};

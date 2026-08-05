import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Mail} from 'lucide-react';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Toast} from '../../components/Toast';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI} from '../ui/ContasCardUI';
import {CheckoutUI} from '../ui/CheckoutUI';
import {WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {C, fontSans} from '../../lib/theme';
import {EASE_INOUT, EASE_OUT, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

/**
 * Y12 — fecha o ciclo: comprador paga, e-mail sai sozinho, conta aparece na
 * lista como "Venda · Sem dispositivo". O detalhe do dispositivo importa:
 * a conta vendida nasce SEM device, e quem vincula é o comprador no
 * primeiro login.
 */
export const Y12Venda: React.FC = () => {
  const frame = useCurrentFrame();
  const noPainel = frame >= TY.y12.cutPainelStart;

  const checkoutIn = enter(frame, 0, TY.y12.checkoutEnterEnd);
  const pagoProgress = enter(frame, TY.y12.pagoStart, 20);

  const toastProgress = interpolate(
    frame,
    [TY.y12.toastVendaStart, TY.y12.toastVendaStart + 14, TY.y12.toastVendaStart + 90, TY.y12.toastVendaStart + 104],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // Envelope: voa do card até o canto direito, encolhendo.
  const envelope = interpolate(frame, [TY.y12.envelopeStart, TY.y12.envelopeEnd], [0, 1], {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const envelopeVisivel = frame >= TY.y12.envelopeStart && frame <= TY.y12.envelopeEnd;

  const legenda = enter(frame, TY.y12.legendaStart, 20);

  if (!noPainel) {
    return (
      <AbsoluteFill>
        <Background beams={1} />
        <AbsoluteFill style={{opacity: checkoutIn, transform: `scale(${0.94 + checkoutIn * 0.06})`}}>
          <CheckoutUI
            titulo="Créditos Infinitos Lovable"
            valorCents={9700}
            pago={frame >= TY.y12.pagoStart}
            pagoProgress={pagoProgress}
          />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  // O brief original pedia zoom até 1.35, mas a linha da lista ("Minhas
  // contas") ocupa quase a largura inteira da janela (do e-mail até o
  // cluster de botões, ~1700px em 1920 de tela) — câmera é `scale()` em
  // torno do CENTRO da tela, sem pan horizontal, então qualquer zoom acima
  // de ~1.14 já projeta as duas pontas da linha pra fora do quadro. Still
  // em frame=3299 (último frame da cena) com zoom=1.35 mostrou o e-mail
  // "comprador@gmail.com" cortado à esquerda (só "rador@gmail.com" visível)
  // e o cluster de botões extrapolando a borda direita. Cap em 1.15 (medido:
  // ponta esquerda fica a ~58px da borda, ponta direita a ~91px — as duas
  // com folga) mantém o "empurrão" de câmera sem cortar conteúdo.
  const zoom = interpolate(frame, [TY.y12.cutPainelStart, TY.y12.dur], [1.05, 1.15], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Destaque da linha nova: sobe e desce num flash de ~60 frames em torno
  // do card inteiro (não dá pra animar só a linha sem tocar ContasCardUI,
  // que é geometria compartilhada por outras cenas — Y05/Y06/Y07/Y09/Y11).
  // Decai de volta a 0 pra não deixar o glow parado pelos ~150 frames que
  // faltam até o fim da cena.
  const linhaVenda = interpolate(
    frame,
    [TY.y12.linhaVendaStart, TY.y12.linhaVendaStart + 18, TY.y12.linhaVendaStart + 60],
    [0, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} y={-120}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI>
                <div
                  style={{
                    borderRadius: 24,
                    boxShadow: `0 0 0 2px rgba(255,106,0,${linhaVenda * 0.5}), 0 0 ${40 * linhaVenda}px rgba(255,106,0,${linhaVenda * 0.35})`,
                  }}
                >
                  <ContasCardUI
                    email=""
                    nome=""
                    validade="Vitalício"
                    focusField="none"
                    botaoDisabled
                    contas={
                      frame >= TY.y12.linhaVendaStart
                        ? [
                            {
                              email: 'comprador@gmail.com',
                              validade: '30 dias',
                              origem: 'Venda',
                              device: 'Sem dispositivo',
                            },
                            {
                              email: 'cliente@exemplo.com',
                              validade: 'Vitalício',
                              origem: 'Manual',
                              device: 'Dispositivo vinculado',
                            },
                          ]
                        : [
                            {
                              email: 'cliente@exemplo.com',
                              validade: 'Vitalício',
                              origem: 'Manual',
                              device: 'Dispositivo vinculado',
                            },
                          ]
                    }
                  />
                </div>
              </LovablePageUI>
            </BrowserChrome>
          </div>
        </AbsoluteFill>
      </Camera>

      {envelopeVisivel ? (
        <div
          style={{
            position: 'absolute',
            left: interpolate(envelope, [0, 1], [560, 1700], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
            top: interpolate(envelope, [0, 1], [620, 180], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
            transform: `scale(${interpolate(envelope, [0, 1], [1, 0.45], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}) rotate(${interpolate(envelope, [0, 1], [-6, 12], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}deg)`,
            opacity: interpolate(envelope, [0, 0.15, 0.85, 1], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
          }}
        >
          <Mail size={72} style={{color: C.brand, filter: 'drop-shadow(0 0 30px rgba(255,106,0,0.7))'}} />
        </div>
      ) : null}

      <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 54}}>
        <span
          style={{
            fontFamily: fontSans,
            fontSize: 34,
            fontWeight: 600,
            color: 'white',
            opacity: legenda,
            transform: `translateY(${(1 - legenda) * 12}px)`,
          }}
        >
          o comprador vincula o PC dele no primeiro login.
        </span>
      </AbsoluteFill>

      <div style={{position: 'absolute', right: 56, top: 56}}>
        <Toast title="Venda aprovada" value="R$ 77,60" icon="pix" progress={toastProgress} highlight />
      </div>
    </AbsoluteFill>
  );
};

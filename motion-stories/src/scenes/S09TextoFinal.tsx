import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../components/Background';
import {KineticText} from '../components/KineticText';
import {fontMono} from '../lib/theme';
import {T} from '../lib/timings';

export const S09TextoFinal: React.FC = () => {
  const frame = useCurrentFrame();

  const subOpacity = interpolate(frame, [T.s09.subStart, T.s09.subStart + 20], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill
        style={{
          justifyContent: 'center',
          alignItems: 'center',
          flexDirection: 'column',
          gap: 24,
        }}
      >
        <div style={{padding: '0 90px'}}>
          <KineticText
            words={[
              {text: 'Chave'},
              {text: 'PIX'},
              {text: 'temporária.', brand: true},
              {text: 'Não'},
              {text: 'só'},
              {text: 'QR'},
              {text: 'code.'},
            ]}
            startFrame={T.s09.headingStart}
            fontSize={60}
          />
        </div>
        <div
          style={{
            fontFamily: fontMono,
            textTransform: 'uppercase',
            letterSpacing: '0.14em',
            fontSize: 12,
            color: 'rgba(255,255,255,0.4)',
            opacity: subOpacity,
          }}
        >
          VÁLIDA POR 20 MINUTOS · GERADA EM 1 CLIQUE
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

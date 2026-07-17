import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Background} from '../components/Background';
import {KineticText} from '../components/KineticText';
import {C, fontMono} from '../lib/theme';
import {T} from '../lib/timings';

export const S04Interstitial: React.FC = () => {
  const frame = useCurrentFrame();

  const dotScale = 0.8 + Math.abs(Math.sin(frame / 10)) * 0.4;

  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill
        style={{
          justifyContent: 'center',
          alignItems: 'center',
          flexDirection: 'column',
          gap: 28,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontFamily: fontMono,
            textTransform: 'uppercase',
            letterSpacing: '0.14em',
            fontSize: 12,
            color: 'rgba(255,255,255,0.4)',
          }}
        >
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: C.ok,
              transform: `scale(${dotScale})`,
            }}
          />
          SAQUE AUTOMÁTICO ATIVO
        </div>
        <div style={{padding: '0 90px'}}>
          <KineticText
            words={[
              {text: 'Agora'},
              {text: 'é'},
              {text: 'só'},
              {text: 'vender.', brand: true},
            ]}
            startFrame={T.s04.headingStart}
            fontSize={64}
          />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

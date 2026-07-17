import {AbsoluteFill} from 'remotion';
import {Background} from '../components/Background';
import {KineticText} from '../components/KineticText';
import {fontMono} from '../lib/theme';
import {T} from '../lib/timings';

export const S06Interstitial: React.FC = () => {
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
            fontFamily: fontMono,
            textTransform: 'uppercase',
            letterSpacing: '0.14em',
            fontSize: 12,
            color: 'rgba(255,255,255,0.4)',
          }}
        >
          CHAVE PIX TEMPORÁRIA
        </div>
        <div style={{padding: '0 90px'}}>
          <KineticText
            words={[
              {text: 'E'},
              {text: 'pra'},
              {text: 'cobrar'},
              {text: 'no'},
              {text: 'privado?'},
            ]}
            startFrame={T.s06.headingStart}
            fontSize={64}
          />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

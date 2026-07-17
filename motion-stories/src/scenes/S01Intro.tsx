import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../components/Background';
import {KineticText} from '../components/KineticText';
import {fontMono} from '../lib/theme';
import {SPRING_POP} from '../lib/anim';
import {T} from '../lib/timings';

export const S01Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const logoScale = spring({
    frame,
    fps,
    config: SPRING_POP,
    durationInFrames: T.s01.logoScaleEnd,
  });
  const scale = interpolate(logoScale, [0, 1], [0.6, 1]);

  const glowPulse = 0.5 + Math.sin(frame / 12) * 0.3;
  const glowSize = 40 + glowPulse * 30;

  const eyebrowOpacity = interpolate(frame, [18, 30], [0, 1], {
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
          gap: 28,
        }}
      >
        <Img
          src={staticFile('laranjapay-icon.png')}
          style={{
            width: 160,
            height: 160,
            transform: `scale(${scale})`,
            filter: `drop-shadow(0 0 ${glowSize}px rgba(255,106,0,${glowPulse}))`,
          }}
        />
        <div
          style={{
            fontFamily: fontMono,
            textTransform: 'uppercase',
            letterSpacing: '0.14em',
            fontSize: 12,
            color: 'rgba(255,255,255,0.4)',
            opacity: eyebrowOpacity,
          }}
        >
          GATEWAY PIX
        </div>
        <div style={{padding: '0 90px'}}>
          <KineticText
            words={[
              {text: 'LaranjaPay'},
              {text: 'faz'},
              {text: 'o'},
              {text: 'que'},
              {text: 'você'},
              {text: 'precisa.', brand: true},
            ]}
            startFrame={T.s01.headingStart}
            fontSize={72}
          />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

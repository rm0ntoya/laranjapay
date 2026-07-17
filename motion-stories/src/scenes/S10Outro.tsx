import {AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../components/Background';
import {fontMono} from '../lib/theme';
import {SPRING_POP} from '../lib/anim';
import {T} from '../lib/timings';

export const S10Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const logoScale = spring({
    frame: frame - T.s10.logoScaleStart,
    fps,
    config: SPRING_POP,
    durationInFrames: 20,
  });
  const scale = interpolate(logoScale, [0, 1], [0.6, 1]);

  const glowPulse = 0.5 + Math.sin(frame / 20) * 0.3;
  const glowSize = 40 + glowPulse * 30;

  const taglineOpacity = interpolate(frame, [T.s10.taglineStart, T.s10.taglineStart + 20], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const fadeToBlackOpacity = interpolate(
    frame,
    [T.s10.fadeToBlackStart, T.s10.dur - 1],
    [0, 1],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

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
            opacity: taglineOpacity,
          }}
        >
          GATEWAY DE PAGAMENTOS PIX
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{background: '#000', opacity: fadeToBlackOpacity}} />
    </AbsoluteFill>
  );
};

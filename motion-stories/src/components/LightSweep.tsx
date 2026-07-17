import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {EASE_INOUT} from '../lib/anim';

/**
 * Overlay de transição — usada dentro de `TransitionSeries.Overlay`.
 * Usa `useCurrentFrame`/`useVideoConfig` locais pois, dentro do Overlay,
 * o frame já é relativo à duração da transição.
 */
export const LightSweep: React.FC = () => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();

  const translateX = interpolate(
    frame,
    [0, durationInFrames],
    [-120, 120],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  return (
    <AbsoluteFill style={{overflow: 'hidden', pointerEvents: 'none'}}>
      <div
        style={{
          position: 'absolute',
          inset: '-20%',
          background:
            'linear-gradient(105deg, transparent 30%, rgba(255,138,61,0.85) 50%, transparent 70%)',
          filter: 'blur(40px)',
          transform: `translateX(${translateX}%)`,
        }}
      />
    </AbsoluteFill>
  );
};

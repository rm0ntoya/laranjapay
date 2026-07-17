import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {C} from '../lib/theme';

type BackgroundProps = {
  beams?: number;
};

export const Background: React.FC<BackgroundProps> = ({beams = 2}) => {
  const frame = useCurrentFrame();

  const beamOpacity = (phase: number) =>
    0.35 + Math.sin(frame / 45 + phase) * 0.1;

  return (
    <AbsoluteFill style={{background: C.bg, overflow: 'hidden'}}>
      {/* Feixes radiais laranja respirando */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at 20% 15%, rgba(255,106,0,${beamOpacity(
            0,
          )}) 0%, transparent 45%)`,
        }}
      />
      {beams > 1 ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(circle at 80% 85%, rgba(255,138,61,${beamOpacity(
              Math.PI,
            )}) 0%, transparent 45%)`,
          }}
        />
      ) : null}

      {/* Grão via feTurbulence, renderizado inline (sem background-image) */}
      <svg
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0.05,
          mixBlendMode: 'overlay',
        }}
      >
        <filter id="grain-noise">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.9"
            numOctaves={2}
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter="url(#grain-noise)" />
      </svg>
    </AbsoluteFill>
  );
};

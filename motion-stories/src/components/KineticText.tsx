import {interpolate, useCurrentFrame} from 'remotion';
import {C, fontSans} from '../lib/theme';
import {EASE_OUT} from '../lib/anim';

export type KineticWord = {
  text: string;
  brand?: boolean;
};

type KineticTextProps = {
  words: KineticWord[];
  startFrame: number;
  fontSize?: number;
  staggerFrames?: number;
};

const WORD_DUR = 18;

export const KineticText: React.FC<KineticTextProps> = ({
  words,
  startFrame,
  fontSize = 64,
  staggerFrames = 4,
}) => {
  const frame = useCurrentFrame();

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        fontFamily: fontSans,
        fontWeight: 500,
        letterSpacing: '-0.02em',
        fontSize,
        color: 'white',
        textAlign: 'center',
        gap: '0.25em',
      }}
    >
      {words.map((word, i) => {
        const wordStart = startFrame + i * staggerFrames;
        const progress = interpolate(
          frame,
          [wordStart, wordStart + WORD_DUR],
          [0, 1],
          {easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
        );

        const translateY = interpolate(progress, [0, 1], [20, 0]);
        const opacity = interpolate(progress, [0, 1], [0, 1]);
        const blur = interpolate(progress, [0, 1], [8, 0]);

        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              transform: `translateY(${translateY}px)`,
              opacity,
              filter: `blur(${blur}px)`,
              color: word.brand ? C.brand : 'white',
            }}
          >
            {word.text}
          </span>
        );
      })}
    </div>
  );
};

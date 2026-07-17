import {useCurrentFrame} from 'remotion';

type CaretProps = {
  visible: boolean;
};

/**
 * Barra de cursor de digitação — 2px × 1em, branca, piscando.
 */
export const Caret: React.FC<CaretProps> = ({visible}) => {
  const frame = useCurrentFrame();

  if (!visible) return null;

  const blinkOn = Math.floor(frame / 15) % 2 === 0;

  return (
    <span
      style={{
        display: 'inline-block',
        width: 2,
        height: '1em',
        background: 'white',
        marginLeft: '0.05em',
        opacity: blinkOn ? 1 : 0,
        verticalAlign: 'text-bottom',
      }}
    />
  );
};

import type {PropsWithChildren} from 'react';
import {AbsoluteFill} from 'remotion';

type CameraProps = PropsWithChildren<{
  zoom: number;
  x?: number;
  y?: number;
  tilt?: number;
}>;

/**
 * Wrapper burro: recebe valores JÁ ANIMADOS (zoom/x/y/tilt calculados pela
 * cena por frame) e aplica o transform. Nenhum hook aqui.
 */
export const Camera: React.FC<CameraProps> = ({
  zoom,
  x = 0,
  y = 0,
  tilt = 0,
  children,
}) => {
  return (
    <AbsoluteFill
      style={{
        transform: `perspective(1600px) rotateX(${tilt}deg) scale(${zoom}) translate(${x}px, ${y}px)`,
        transformOrigin: 'center',
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

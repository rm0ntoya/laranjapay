import {Easing} from 'remotion';

export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_INOUT = Easing.bezier(0.45, 0, 0.55, 1);

export const SPRING_POP = {damping: 14, stiffness: 160};
export const SPRING_SOFT = {damping: 200};

/**
 * Substring determinística de `text` visível em `frame`, simulando digitação
 * char a char a partir de `startFrame`, ~`framesPerChar` frames por caractere.
 * Jitter humano: caracteres em índice múltiplo de 4 custam +1 frame extra.
 */
export const typewriter = (
  text: string,
  frame: number,
  startFrame: number,
  framesPerChar: number,
): string => {
  if (frame <= startFrame) return '';

  const elapsed = frame - startFrame;
  let cumulative = 0;
  let count = 0;

  for (let i = 0; i < text.length; i++) {
    const cost = framesPerChar + (i % 4 === 0 ? 1 : 0);
    cumulative += cost;
    if (elapsed >= cumulative) {
      count++;
    } else {
      break;
    }
  }

  return text.slice(0, count);
};

/**
 * Progresso 0→1 de uma animação de entrada, clampado e passado por EASE_OUT.
 */
export const enter = (frame: number, start: number, dur: number): number => {
  const raw = dur <= 0 ? 1 : (frame - start) / dur;
  const clamped = Math.min(1, Math.max(0, raw));
  return EASE_OUT(clamped);
};

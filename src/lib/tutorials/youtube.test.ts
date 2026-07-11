import { describe, expect, it } from 'vitest';
import { parseYoutubeId, youtubeThumbUrl } from './youtube';

describe('parseYoutubeId', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['  dQw4w9WgXcQ  ', 'dQw4w9WgXcQ'],
  ])('extrai de %s', (input, expected) => {
    expect(parseYoutubeId(input)).toBe(expected);
  });

  it.each([
    [''],
    ['abc'],                                     // curto demais
    ['https://vimeo.com/12345678901'],           // outro host
    ['https://www.youtube.com/watch?v=short'],   // id inválido
    ['dQw4w9WgXc$'],                             // char inválido
  ])('rejeita %s', (input) => {
    expect(parseYoutubeId(input)).toBeNull();
  });
});

describe('youtubeThumbUrl', () => {
  it('monta URL hqdefault', () => {
    expect(youtubeThumbUrl('dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  });
});

// ID de vídeo do YouTube: exatamente 11 chars [A-Za-z0-9_-].
const ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Extrai o ID de 11 chars de URL do YouTube (watch/youtu.be/embed/shorts) ou ID puro. */
export function parseYoutubeId(input: string): string | null {
  const s = input.trim();
  if (ID_RE.test(s)) return s;
  let url: URL;
  try { url = new URL(s); } catch { return null; }
  const host = url.hostname.replace(/^www\./, '');
  let candidate: string | null = null;
  if (host === 'youtu.be') {
    candidate = url.pathname.slice(1).split('/')[0] || null;
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') candidate = url.searchParams.get('v');
    else {
      const m = url.pathname.match(/^\/(?:embed|shorts)\/([^/?]+)/);
      candidate = m?.[1] ?? null;
    }
  }
  return candidate && ID_RE.test(candidate) ? candidate : null;
}

export function youtubeThumbUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

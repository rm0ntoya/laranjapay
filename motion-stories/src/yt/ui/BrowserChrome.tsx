import type {ReactNode} from 'react';
import {Lock} from 'lucide-react';
import {fontMono, fontSans} from '../../lib/theme';
import {CHROME_BAR, VIEWPORT_H, VIEWPORT_W, WINDOW_WIDTH} from '../lib/layout';

type BrowserChromeProps = {
  url: string;
  caret?: ReactNode;
  children: ReactNode;
};

/**
 * Moldura de navegador 16:9. Estática por definição — entrada/blur/câmera
 * são responsabilidade da cena. `url` já vem com o texto parcial quando a
 * cena está simulando digitação; `caret` é o <Caret/> renderizado pela cena.
 */
export const BrowserChrome: React.FC<BrowserChromeProps> = ({url, caret, children}) => (
  <div
    className="rounded-2xl overflow-hidden border border-white/[0.08]"
    style={{
      width: WINDOW_WIDTH,
      background: '#0a0705',
      boxShadow: '0 60px 160px -40px rgba(255,106,0,0.25), 0 40px 120px -30px rgba(0,0,0,0.85)',
    }}
  >
    <div
      className="flex items-center gap-4 px-5 border-b border-white/[0.06]"
      style={{height: CHROME_BAR, background: '#0d0906'}}
    >
      <div className="flex items-center gap-2">
        {['#ff5f57', '#febc2e', '#28c840'].map((bg) => (
          <span key={bg} style={{width: 12, height: 12, borderRadius: '50%', background: bg}} />
        ))}
      </div>
      <div
        className="rounded-lg flex items-center gap-2 px-4"
        style={{
          height: 36,
          flex: 1,
          maxWidth: 720,
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <Lock size={13} style={{color: 'rgba(255,255,255,0.35)'}} />
        <span style={{fontFamily: fontMono, fontSize: 14, color: 'rgba(255,255,255,0.75)'}}>
          {url}
        </span>
        {caret}
      </div>
      <span style={{fontFamily: fontSans, fontSize: 13, color: 'rgba(255,255,255,0.25)'}}>
        LaranjaPay
      </span>
    </div>
    <div style={{width: VIEWPORT_W, height: VIEWPORT_H, overflow: 'hidden', position: 'relative'}}>
      {children}
    </div>
  </div>
);

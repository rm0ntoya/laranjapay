import type {PropsWithChildren} from 'react';
import {fontMono} from '../lib/theme';

type DesktopWindowProps = PropsWithChildren<{
  width?: number;
}>;

/**
 * Janela de desktop estática (macOS-like) — sem animação própria. A cena que
 * a usa é responsável por animar entrada/câmera via Camera.
 */
export const DesktopWindow: React.FC<DesktopWindowProps> = ({
  width = 1600,
  children,
}) => {
  return (
    <div
      className="rounded-2xl overflow-hidden border border-white/[0.08]"
      style={{
        width,
        background: '#0a0705',
        boxShadow: '0 40px 120px -30px rgba(0,0,0,0.85)',
      }}
    >
      {/* Barra de título */}
      <div
        className="flex items-center px-5 border-b border-white/[0.06]"
        style={{height: 44, background: '#0d0906'}}
      >
        <div className="flex items-center gap-2">
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: '50%',
              background: '#ff5f57',
            }}
          />
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: '50%',
              background: '#febc2e',
            }}
          />
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: '50%',
              background: '#28c840',
            }}
          />
        </div>
        <div
          style={{
            flex: 1,
            textAlign: 'center',
            fontFamily: fontMono,
            fontSize: 13,
            color: 'rgba(255,255,255,0.45)',
            marginRight: 68,
          }}
        >
          app.laranja.site
        </div>
      </div>

      {/* Conteúdo */}
      <div>{children}</div>
    </div>
  );
};

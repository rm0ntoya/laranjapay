import {Interstitial} from './Interstitial';
import {TY} from '../lib/timings-yt';

/**
 * Y08 — interstitial "PASSO 02 · USAR A EXTENSÃO", 2/3 da barra de progresso.
 */
export const Y08Passo2: React.FC = () => (
  <Interstitial
    eyebrow="Passo 02"
    words={[{text: 'USAR'}, {text: 'A'}, {text: 'EXTENSÃO', brand: true}]}
    etapa={2}
    marcos={TY.y08}
  />
);

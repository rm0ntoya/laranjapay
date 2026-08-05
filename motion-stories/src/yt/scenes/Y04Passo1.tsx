import {Interstitial} from './Interstitial';
import {TY} from '../lib/timings-yt';

/**
 * Y04 — interstitial "PASSO 01 · CRIAR SUA CONTA", 1/3 da barra de progresso.
 */
export const Y04Passo1: React.FC = () => (
  <Interstitial
    eyebrow="Passo 01"
    words={[{text: 'CRIAR'}, {text: 'SUA'}, {text: 'CONTA', brand: true}]}
    etapa={1}
    marcos={TY.y04}
  />
);

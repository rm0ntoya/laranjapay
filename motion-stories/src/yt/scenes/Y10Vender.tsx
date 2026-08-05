import {Interstitial} from './Interstitial';
import {TY} from '../lib/timings-yt';

/**
 * Y10 — interstitial "E DÁ PRA VENDER ISSO.", 3/3 da barra de progresso.
 */
export const Y10Vender: React.FC = () => (
  <Interstitial
    eyebrow="Passo 03"
    words={[{text: 'E'}, {text: 'DÁ'}, {text: 'PRA'}, {text: 'VENDER', brand: true}, {text: 'ISSO.'}]}
    etapa={3}
    marcos={TY.y10}
  />
);

import {Interstitial} from './Interstitial';
import {TY} from '../lib/timings-yt';

/**
 * Y10 — interstitial "E DÁ PRA VENDER ISSO.", 3/3 da barra de progresso.
 * fontSize reduzido (default é 104): com 5 palavras, o tamanho padrão
 * estoura a lateral do quadro durante o zoom-through enquanto o texto
 * ainda está bem opaco — ver Interstitial.tsx.
 */
export const Y10Vender: React.FC = () => (
  <Interstitial
    eyebrow="Passo 03"
    words={[{text: 'E'}, {text: 'DÁ'}, {text: 'PRA'}, {text: 'VENDER', brand: true}, {text: 'ISSO.'}]}
    etapa={3}
    marcos={TY.y10}
    fontSize={68}
  />
);

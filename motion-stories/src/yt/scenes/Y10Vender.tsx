import {Interstitial} from './Interstitial';
import {TY} from '../lib/timings-yt';

/**
 * Y10 — interstitial "E DÁ PRA / VENDER ISSO.", 3/3 da barra de progresso.
 * Heading em duas linhas a 104px (igual Y04/Y08): as 5 palavras numa linha
 * só estourariam a lateral do quadro durante o zoom-through enquanto o
 * texto ainda está bem opaco — ver Interstitial.tsx. Quebra em "E DÁ PRA" /
 * "VENDER ISSO." fica mais equilibrada (8 vs. 12 caracteres) do que
 * isolar só a última palavra numa linha.
 */
export const Y10Vender: React.FC = () => (
  <Interstitial
    eyebrow="Passo 03"
    words={[
      [{text: 'E'}, {text: 'DÁ'}, {text: 'PRA'}],
      [{text: 'VENDER', brand: true}, {text: 'ISSO.'}],
    ]}
    etapa={3}
    marcos={TY.y10}
  />
);

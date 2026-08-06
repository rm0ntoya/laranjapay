import {TransitionSeries} from '@remotion/transitions';
import {TY, TOTAL_YT} from './lib/timings-yt';
import {LightSweep} from '../components/LightSweep';
import {Y01Hook} from './scenes/Y01Hook';
import {Y02Problema} from './scenes/Y02Problema';
import {Y03Solucao} from './scenes/Y03Solucao';
import {Y04Passo1} from './scenes/Y04Passo1';
import {Y05AbrirPainel} from './scenes/Y05AbrirPainel';
import {Y06CriarConta} from './scenes/Y06CriarConta';
import {Y07Senha} from './scenes/Y07Senha';
import {Y08Passo2} from './scenes/Y08Passo2';
import {Y09Extensao} from './scenes/Y09Extensao';
import {Y10Vender} from './scenes/Y10Vender';
import {Y11LinkRevenda} from './scenes/Y11LinkRevenda';
import {Y12Venda} from './scenes/Y12Venda';
import {Y13Gerenciar} from './scenes/Y13Gerenciar';
import {Y14Recap} from './scenes/Y14Recap';
import {Y15CTA} from './scenes/Y15CTA';

export {TOTAL_YT};

// Igual à composição vertical: os cortes usam TransitionSeries.Overlay (que
// NÃO encurta a timeline, ao contrário de TransitionSeries.Transition, que
// sobrepõe cenas e reduz a duração total), então a soma das Sequence
// continua batendo em TOTAL_YT=4500.
const SWEEP = 12;

export const VideoYT = () => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={TY.y01.dur}>
      <Y01Hook />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y02.dur}>
      <Y02Problema />
    </TransitionSeries.Sequence>
    {/* Y02→Y03: corte seco — o flash laranja no início da Y03 já É a
        transição; um sweep aqui brigaria com o flash. */}
    <TransitionSeries.Sequence durationInFrames={TY.y03.dur}>
      <Y03Solucao />
    </TransitionSeries.Sequence>
    {/* Y03→Y04: corte seco entrando no interstitial "PASSO 01". */}
    <TransitionSeries.Sequence durationInFrames={TY.y04.dur}>
      <Y04Passo1 />
    </TransitionSeries.Sequence>
    {/* Y04→Y05: zoom-through — já embutido no fim da Y04
        (zoomThroughStart), não adicionar sweep aqui. */}
    <TransitionSeries.Sequence durationInFrames={TY.y05.dur}>
      <Y05AbrirPainel />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y06.dur}>
      <Y06CriarConta />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y07.dur}>
      <Y07Senha />
    </TransitionSeries.Sequence>
    {/* Y07→Y08: corte seco entrando no interstitial "PASSO 02". */}
    <TransitionSeries.Sequence durationInFrames={TY.y08.dur}>
      <Y08Passo2 />
    </TransitionSeries.Sequence>
    {/* Y08→Y09: zoom-through — já embutido no fim da Y08, não adicionar
        sweep aqui. */}
    <TransitionSeries.Sequence durationInFrames={TY.y09.dur}>
      <Y09Extensao />
    </TransitionSeries.Sequence>
    {/* Y09→Y10: corte seco entrando no interstitial "E DÁ PRA VENDER". */}
    <TransitionSeries.Sequence durationInFrames={TY.y10.dur}>
      <Y10Vender />
    </TransitionSeries.Sequence>
    {/* Y10→Y11: zoom-through — já embutido no fim da Y10, não adicionar
        sweep aqui. */}
    <TransitionSeries.Sequence durationInFrames={TY.y11.dur}>
      <Y11LinkRevenda />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y12.dur}>
      <Y12Venda />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y13.dur}>
      <Y13Gerenciar />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y14.dur}>
      <Y14Recap />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={TY.y15.dur}>
      <Y15CTA />
    </TransitionSeries.Sequence>
  </TransitionSeries>
);

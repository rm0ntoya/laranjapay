import {TransitionSeries} from '@remotion/transitions';
import {TY, TOTAL_YT} from './lib/timings-yt';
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
// NÃO encurta a timeline), então a soma das Sequence continua 4500. Os
// overlays de LightSweep entram na Task 17, junto com o wiring final.
export const VideoYT = () => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={TY.y01.dur}>
      <Y01Hook />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y02.dur}>
      <Y02Problema />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y03.dur}>
      <Y03Solucao />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y04.dur}>
      <Y04Passo1 />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y05.dur}>
      <Y05AbrirPainel />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y06.dur}>
      <Y06CriarConta />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y07.dur}>
      <Y07Senha />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y08.dur}>
      <Y08Passo2 />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y09.dur}>
      <Y09Extensao />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y10.dur}>
      <Y10Vender />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y11.dur}>
      <Y11LinkRevenda />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y12.dur}>
      <Y12Venda />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y13.dur}>
      <Y13Gerenciar />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y14.dur}>
      <Y14Recap />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={TY.y15.dur}>
      <Y15CTA />
    </TransitionSeries.Sequence>
  </TransitionSeries>
);

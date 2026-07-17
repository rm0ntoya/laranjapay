import { TransitionSeries } from '@remotion/transitions';
import { T, TOTAL_FRAMES } from './lib/timings';
import { LightSweep } from './components/LightSweep';
import { S01Intro } from './scenes/S01Intro';
import { S02PainelZoom } from './scenes/S02PainelZoom';
import { S03SaqueConfig } from './scenes/S03SaqueConfig';
import { S04Interstitial } from './scenes/S04Interstitial';
import { S05Notificacoes } from './scenes/S05Notificacoes';
import { S06Interstitial } from './scenes/S06Interstitial';
import { S07TempKey } from './scenes/S07TempKey';
import { S08WhatsApp } from './scenes/S08WhatsApp';
import { S09TextoFinal } from './scenes/S09TextoFinal';
import { S10Outro } from './scenes/S10Outro';

export { TOTAL_FRAMES };

// Overlays de luz nos cortes de cena — NÃO encurtam a timeline (ao contrário
// de TransitionSeries.Transition, que sobrepõe cenas e reduz a duração
// total). Soma das 10 Sequences continua batendo em TOTAL_FRAMES=1440.
const SWEEP = 12;

export const Video = () => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={T.s01.dur}>
      <S01Intro />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={T.s02.dur}>
      <S02PainelZoom />
    </TransitionSeries.Sequence>
    {/* S02→S03: corte seco — zoom-through já embutido no fim da S02 */}
    <TransitionSeries.Sequence durationInFrames={T.s03.dur}>
      <S03SaqueConfig />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={T.s04.dur}>
      <S04Interstitial />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={T.s05.dur}>
      <S05Notificacoes />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    {/* S06→S07: corte seco intencional (storyboard) */}
    <TransitionSeries.Sequence durationInFrames={T.s06.dur}>
      <S06Interstitial />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={T.s07.dur}>
      <S07TempKey />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    <TransitionSeries.Sequence durationInFrames={T.s08.dur}>
      <S08WhatsApp />
    </TransitionSeries.Sequence>
    <TransitionSeries.Overlay durationInFrames={SWEEP}>
      <LightSweep />
    </TransitionSeries.Overlay>
    {/* S09→S10: corte seco intencional (storyboard) */}
    <TransitionSeries.Sequence durationInFrames={T.s09.dur}>
      <S09TextoFinal />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={T.s10.dur}>
      <S10Outro />
    </TransitionSeries.Sequence>
  </TransitionSeries>
);

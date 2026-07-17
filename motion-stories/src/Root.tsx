import './style.css';
import { AbsoluteFill, Composition, useCurrentFrame, spring, useVideoConfig, interpolate } from 'remotion';
import { Video, TOTAL_FRAMES } from './Video';
import { Background } from './components/Background';
import { KineticText } from './components/KineticText';
import { DesktopWindow } from './components/DesktopWindow';
import { Cursor } from './components/Cursor';
import { Toast } from './components/Toast';
import { PainelSidebar } from './ui/PainelSidebar';
import { DashboardUI } from './ui/DashboardUI';
import { SaqueAutomaticoUI } from './ui/SaqueAutomaticoUI';
import { TempKeyUI } from './ui/TempKeyUI';
import { WhatsAppUI } from './ui/WhatsAppUI';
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
import { T } from './lib/timings';

const TEMP_KEY = 'a3f9c2e1-7b4d-4e88-9f21-c0d5a6b83e47';

const DevKinetic = () => (
  <AbsoluteFill>
    <Background />
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: '0 80px' }}>
      <KineticText
        words={[
          { text: 'LaranjaPay' },
          { text: 'faz' },
          { text: 'o' },
          { text: 'que' },
          { text: 'você' },
          { text: 'precisa.', brand: true },
        ]}
        startFrame={10}
        fontSize={72}
      />
    </AbsoluteFill>
  </AbsoluteFill>
);

const DevWindow = () => (
  <AbsoluteFill>
    <Background />
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ transform: 'scale(0.6)', transformOrigin: 'center' }}>
        <DesktopWindow width={1600}>
          <div
            style={{
              width: 1600,
              height: 900,
              background: '#111',
            }}
          />
        </DesktopWindow>
      </div>
    </AbsoluteFill>
    <Cursor
      path={[
        { x: 200, y: 400, frame: 0 },
        { x: 540, y: 900, frame: 40 },
      ]}
      clickFrames={[44]}
    />
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'flex-end', padding: 60 }}>
      <Toast
        title="PIX recebido"
        value="R$ 89,90 · Maria S."
        icon="pix"
        progress={1}
      />
    </AbsoluteFill>
  </AbsoluteFill>
);

const DevPainel = () => (
  <AbsoluteFill>
    <Background />
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ transform: 'scale(0.6)', transformOrigin: 'center' }}>
        <DesktopWindow width={1600}>
          <div style={{ display: 'flex', width: 1600, height: 1000 }}>
            <PainelSidebar active="dashboard" />
            <DashboardUI saldo={12847.32} />
          </div>
        </DesktopWindow>
      </div>
    </AbsoluteFill>
  </AbsoluteFill>
);

const DevSaque = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const toggleProgress = spring({
    frame: frame - 30,
    fps,
    config: { damping: 200 },
  });
  const toggleOn = toggleProgress > 0.5;

  const saved = frame >= 60;
  const savedProgress = spring({
    frame: frame - 60,
    fps,
    config: { damping: 200 },
  });

  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ transform: 'scale(0.6)', transformOrigin: 'center' }}>
          <DesktopWindow width={1600}>
            <div style={{ display: 'flex', width: 1600, height: 1000 }}>
              <PainelSidebar active="saque" />
              <SaqueAutomaticoUI
                toggleOn={toggleOn}
                toggleProgress={toggleProgress}
                gatilhoText="500,00"
                chaveText="ruan@laranja.site"
                focusField="chave"
                saved={saved}
                savedProgress={savedProgress}
              />
            </div>
          </DesktopWindow>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const DevTempKey = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const state = frame < 30 ? 'empty' : frame < 45 ? 'loading' : 'active';

  const keyRevealProgress = interpolate(frame, [45, 75], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const secondsLeft = interpolate(frame, [45, 150], [1200, 1197], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const copied = frame >= 120;
  const copiedProgress = spring({
    frame: frame - 120,
    fps,
    config: { damping: 200 },
  });

  return (
    <AbsoluteFill>
      <TempKeyUI
        state={state}
        keyText={TEMP_KEY}
        keyRevealProgress={keyRevealProgress}
        secondsLeft={secondsLeft}
        copied={copied}
        copiedProgress={copiedProgress}
      />
    </AbsoluteFill>
  );
};

const DevZap = () => {
  const frame = useCurrentFrame();
  const step = Math.min(5, Math.floor(frame / 30));
  const local = frame % 30;

  // Leitura de cada janela de 30 frames: dots digitando (local 10-29,
  // preparando a PRÓXIMA mensagem) -> bolha nova pousa com pop (local 0-9 da
  // janela seguinte, quando `step` já incrementou) -> dots de novo -> ...
  const typingProgress = local >= 10 ? interpolate(local, [10, 29], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  }) : 0;

  // Pop-in explícito da bolha mais nova: sobe de 0 a 1 nos primeiros 10
  // frames da janela (local 0-9), fica assentada em 1 pelo resto da janela
  // (local 10-29), independente do que `typingProgress` fizer para os dots
  // da PRÓXIMA mensagem.
  const entranceProgress = interpolate(local, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <WhatsAppUI step={step} typingProgress={typingProgress} entranceProgress={entranceProgress} />
    </AbsoluteFill>
  );
};

export const RemotionRoot = () => (
  <>
    <Composition
      id="StoriesLaranjaPay"
      component={Video}
      durationInFrames={TOTAL_FRAMES}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevKinetic"
      component={DevKinetic}
      durationInFrames={120}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevWindow"
      component={DevWindow}
      durationInFrames={90}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevPainel"
      component={DevPainel}
      durationInFrames={60}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevSaque"
      component={DevSaque}
      durationInFrames={90}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevTempKey"
      component={DevTempKey}
      durationInFrames={150}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevZap"
      component={DevZap}
      durationInFrames={150}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevS01"
      component={S01Intro}
      durationInFrames={T.s01.dur}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevS02"
      component={S02PainelZoom}
      durationInFrames={T.s02.dur}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevS03"
      component={S03SaqueConfig}
      durationInFrames={T.s03.dur}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevS04"
      component={S04Interstitial}
      durationInFrames={T.s04.dur}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevS05"
      component={S05Notificacoes}
      durationInFrames={T.s05.dur}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevS06"
      component={S06Interstitial}
      durationInFrames={T.s06.dur}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevS07"
      component={S07TempKey}
      durationInFrames={T.s07.dur}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevS08"
      component={S08WhatsApp}
      durationInFrames={T.s08.dur}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevS09"
      component={S09TextoFinal}
      durationInFrames={T.s09.dur}
      fps={30}
      width={1080}
      height={1920}
    />
    <Composition
      id="DevS10"
      component={S10Outro}
      durationInFrames={T.s10.dur}
      fps={30}
      width={1080}
      height={1920}
    />
  </>
);

import './style.css';
import { AbsoluteFill, Composition, useCurrentFrame, spring, useVideoConfig } from 'remotion';
import { Video, TOTAL_FRAMES } from './Video';
import { Background } from './components/Background';
import { KineticText } from './components/KineticText';
import { DesktopWindow } from './components/DesktopWindow';
import { Cursor } from './components/Cursor';
import { Toast } from './components/Toast';
import { PainelSidebar } from './ui/PainelSidebar';
import { DashboardUI } from './ui/DashboardUI';
import { SaqueAutomaticoUI } from './ui/SaqueAutomaticoUI';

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
  </>
);

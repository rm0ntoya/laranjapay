import './style.css';
import { AbsoluteFill, Composition } from 'remotion';
import { Video, TOTAL_FRAMES } from './Video';
import { Background } from './components/Background';
import { KineticText } from './components/KineticText';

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
  </>
);

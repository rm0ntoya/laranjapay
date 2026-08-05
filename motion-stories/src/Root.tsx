import './style.css';
import { Composition } from 'remotion';
import { Video, TOTAL_FRAMES } from './Video';
import { VideoYT, TOTAL_YT } from './yt/VideoYT';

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
      id="YTLovable"
      component={VideoYT}
      durationInFrames={TOTAL_YT}
      fps={30}
      width={1920}
      height={1080}
    />
  </>
);

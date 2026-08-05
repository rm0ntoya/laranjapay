import {AbsoluteFill} from 'remotion';
import {Background} from '../../components/Background';
import {fontMono} from '../../lib/theme';

type PlaceholderProps = {
  id: string;
};

/**
 * Cena temporária do scaffold: marca visualmente qual slot da timeline está
 * ocupado antes da cena real existir. Cada task substitui um destes.
 */
export const Placeholder: React.FC<PlaceholderProps> = ({id}) => (
  <AbsoluteFill>
    <Background />
    <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
      <span style={{fontFamily: fontMono, fontSize: 96, color: 'white', opacity: 0.35}}>
        {id}
      </span>
    </AbsoluteFill>
  </AbsoluteFill>
);

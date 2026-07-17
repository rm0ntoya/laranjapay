import {fontMono} from '../lib/theme';
import {formatBRL} from '../lib/format';

type RollingNumberProps = {
  value: number;
  fontSize?: number;
};

/**
 * Renderiza `formatBRL(value)` com números tabulares. `value` já vem
 * interpolado pela cena chamadora, frame a frame — este componente não
 * anima nada por conta própria, apenas formata e estiliza.
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  fontSize = 40,
}) => {
  return (
    <span
      style={{
        fontFamily: fontMono,
        fontSize,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        color: 'white',
      }}
    >
      {formatBRL(value)}
    </span>
  );
};

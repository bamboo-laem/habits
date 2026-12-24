import type { Palette } from '../../theme/palettes';
import styles from './PaletteStrip.module.css';

/** The colors of a palette, side by side. */
export const PaletteStrip = ({ palette }: { palette: Palette }) =>
  <span className={styles.strip} aria-hidden>{palette.stops.map((stop, i) => <i key={i} style={{ background: stop }} />)}</span>;

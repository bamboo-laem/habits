import { memo, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { usePalette } from '../../app/usePalette';
import type { Palette } from '../../theme/palettes';
import { prefersCalm } from '../prefersCalm';
import { waveColor } from '../waveColor';
import styles from './Light.module.css';
import { lineReach, place } from './lines';
import { blaze, sunlight } from './pictures';

export interface LightLine {
  id: string;
  wave: number;
  /** How much of the day's goal is done, 0 to 1. */
  share: number;
  /** Not due, so not shown. It keeps its place for the days when it is. */
  off: boolean;
}

interface Props {
  lines: LightLine[];
  /** Everything is done, so the whole spectrum shines. */
  full: boolean;
  /** What the light shows. Only a change within one scene is celebrated. */
  scene?: string;
  /** Left out, it is the one the user chose. */
  palette?: Palette;
  /** Plays once at the start: the lines light up one by one, and then it is full. */
  isOpening?: boolean;
  className?: string | undefined;
}

/** When all lines are lit. Light.module.css says how they get there. */
const LINES_LIT_MS = 560;

export function Light({ lines, full, scene, palette: given, isOpening = false, className = '' }: Props) {
  const chosen = usePalette();
  const palette = given ?? chosen;
  const sun = useRef<HTMLElement>(null);
  const flare = useRef<HTMLElement>(null);
  const last = useRef({ full, scene });

  useLayoutEffect(() => {
    const before = last.current;
    last.current = { full, scene };
    if (full && !before.full && scene === before.scene && !prefersCalm()) burst(sun.current!, flare.current!);
  }, [full, scene]);

  useLayoutEffect(() => {
    if (isOpening && !prefersCalm()) burst(sun.current!, flare.current!, LINES_LIT_MS);
  }, [isOpening]);

  const image = { backgroundImage: sunlight(palette) };
  return (
    <div className={`${styles.light} ${full ? styles.full : ''} ${isOpening ? styles.opening : ''} ${className}`} aria-hidden>
      <i ref={sun} className={styles.sun} style={image} />
      <i ref={flare} className={styles.sun} style={image} />
      <div className={styles.lines} style={{ '--reach': lineReach(lines.length) } as CSSProperties}>
        {lines.map(({ id, wave, share, off }) => <Line key={id} palette={palette} wave={wave} count={lines.length} share={share} off={off} />)}
      </div>
    </div>
  );
}

const Line = memo(function Line({ palette, wave, count, share, off }: Omit<LightLine, 'id'> & { palette: Palette; count: number }) {
  return (
    <i className={`${styles.line} ${share === 1 ? styles.lit : ''} ${off ? styles.off : ''}`}
      style={{ '--wave': waveColor(palette, wave), '--share': share, left: `${place(wave) * 100}%` } as CSSProperties}>
      <b style={{ backgroundImage: blaze(palette, wave, count) }} />
    </i>
  );
});

/** Like a slit opening: light spreads up and down, flares once, and stays. */
function burst(sun: HTMLElement, flare: HTMLElement, wait = 0) {
  sun.animate(
    [{ opacity: 0, transform: 'scaleY(0.55)' }, { opacity: 1, offset: 0.3 }, { opacity: 1, transform: 'none' }],
    { duration: 1000, delay: wait + 140, fill: 'backwards', easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
  );
  flare.animate(
    [{ opacity: 0 }, { opacity: 0.8, offset: 0.25 }, { opacity: 0, transform: 'scaleY(1.7)' }],
    { duration: 1200, delay: wait + 380, easing: 'ease-out' },
  );
}

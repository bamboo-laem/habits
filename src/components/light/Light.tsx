import { memo, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { usePalette } from '../../app/usePalette';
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
  className?: string | undefined;
}

export function Light({ lines, full, scene, className = '' }: Props) {
  const palette = usePalette();
  const sun = useRef<HTMLElement>(null);
  const flare = useRef<HTMLElement>(null);
  const last = useRef({ full, scene });

  useLayoutEffect(() => {
    const before = last.current;
    last.current = { full, scene };
    if (full && !before.full && scene === before.scene && !prefersCalm()) burst(sun.current!, flare.current!);
  }, [full, scene]);

  const image = { backgroundImage: sunlight(palette) };
  return (
    <div className={`${styles.light} ${full ? styles.full : ''} ${className}`} aria-hidden>
      <i ref={sun} className={styles.sun} style={image} />
      <i ref={flare} className={styles.sun} style={image} />
      <div className={styles.lines} style={{ '--reach': lineReach(lines.length) } as CSSProperties}>
        {lines.map(({ id, wave, share, off }) => <Line key={id} wave={wave} count={lines.length} share={share} off={off} />)}
      </div>
    </div>
  );
}

const Line = memo(function Line({ wave, count, share, off }: Omit<LightLine, 'id'> & { count: number }) {
  const palette = usePalette();
  return (
    <i className={`${styles.line} ${share === 1 ? styles.lit : ''} ${off ? styles.off : ''}`}
      style={{ '--wave': waveColor(palette, wave), '--share': share, left: `${place(wave) * 100}%` } as CSSProperties}>
      <b style={{ backgroundImage: blaze(palette, wave, count) }} />
    </i>
  );
});

/** Like a slit opening: light spreads up and down, flares once, and stays. */
function burst(sun: HTMLElement, flare: HTMLElement) {
  sun.animate(
    [{ opacity: 0, transform: 'scaleY(0.55)' }, { opacity: 1, offset: 0.3 }, { opacity: 1, transform: 'none' }],
    { duration: 1000, delay: 140, fill: 'backwards', easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
  );
  flare.animate(
    [{ opacity: 0 }, { opacity: 0.8, offset: 0.25 }, { opacity: 0, transform: 'scaleY(1.7)' }],
    { duration: 1200, delay: 380, easing: 'ease-out' },
  );
}

import { memo, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { usePalette } from '../../app/usePalette';
import type { Palette } from '../../theme/palettes';
import { prefersCalm } from '../prefersCalm';
import { waveColor } from '../waveColor';
import styles from './Light.module.css';
import { playJoining } from './joining';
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

/** On the opening, the joining starts as the last of its lines lights up, and is quicker. Light.module.css lights them. */
const OPENING = { wait: 400, pace: 0.65 };

export function Light({ lines, full, scene, palette: given, isOpening = false, className = '' }: Props) {
  const chosen = usePalette();
  const palette = given ?? chosen;
  const sun = useRef<HTMLElement>(null);
  const flare = useRef<HTMLElement>(null);
  const stages = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const last = useRef({ full, scene, lines });
  const stop = useRef<() => void>(undefined);

  function join(from: number, timing?: typeof OPENING) {
    const shown = lines.flatMap(({ wave, off }, i) => (off ? [] : [{ wave, blaze: row.current!.children[i]!.firstElementChild! }]));
    if (shown.length === 0) return;
    stop.current?.();
    stop.current = playJoining({
      sun: sun.current!, flare: flare.current!, stages: stages.current!, lines: shown, from, image: sunlight(palette), stageClass: styles.stage!,
    }, timing);
  }

  useLayoutEffect(() => {
    const before = last.current;
    last.current = { full, scene, lines };
    if (full === before.full && scene === before.scene) return;
    stop.current?.();
    if (!full || before.full || scene !== before.scene || prefersCalm()) return;
    const finished = lines.find(({ id, share }) => share === 1 && before.lines.find((line) => line.id === id)?.share !== 1);
    join(finished?.wave ?? 0.5);
  });

  useLayoutEffect(() => {
    if (isOpening && !prefersCalm()) join(lines.at(-1)!.wave, OPENING);
    // Once, at the start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const image = { backgroundImage: sunlight(palette) };
  return (
    <div className={`${styles.light} ${full ? styles.full : ''} ${isOpening ? styles.opening : ''} ${className}`} aria-hidden>
      <i ref={sun} className={styles.sun} style={image} />
      <i ref={flare} className={styles.sun} style={image} />
      <div ref={stages} />
      <div ref={row} className={styles.lines} style={{ '--reach': lineReach(lines.length) } as CSSProperties}>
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

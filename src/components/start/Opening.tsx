import { useEffect, useRef, useState } from 'react';
import { Light } from '../light/Light';
import { prefersCalm } from '../prefersCalm';
import styles from './Opening.module.css';

const LINES = Array.from({ length: 8 }, (_, i) => ({ id: `${i}`, wave: i / 7, share: 1, off: false }));
/** Until the whole spectrum has shone for a moment. */
const PLAYS_MS = 1350;
const FADES_MS = 300;

/**
 * Covers the app while it starts: the lines light up one by one, and then the whole spectrum shines, as on a day when
 * everything is done. It stays longer only while the app is not ready. A tap ends it, and so does reduced motion.
 */
export function Opening({ isReady }: { isReady: boolean }) {
  const [played, setPlayed] = useState(prefersCalm);
  const [gone, setGone] = useState(prefersCalm);
  const cover = useRef<HTMLDivElement>(null);
  const isOver = played && isReady;

  useEffect(() => {
    const timer = setTimeout(() => setPlayed(true), PLAYS_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!isOver || gone) return;
    // A timer rather than the end of the animation, which a phone may never report. The cover must always go.
    cover.current!.animate({ opacity: [1, 0] }, { duration: FADES_MS, easing: 'ease-out', fill: 'forwards' });
    const timer = setTimeout(() => setGone(true), FADES_MS);
    return () => clearTimeout(timer);
  }, [isOver, gone]);

  return !gone && (
    <div ref={cover} className={styles.cover} data-opening aria-hidden onClick={() => setPlayed(true)}>
      <Light className={styles.light} lines={LINES} full isOpening />
      <p className={styles.name}>Habits</p>
    </div>
  );
}

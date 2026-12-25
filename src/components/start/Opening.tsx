import { useEffect, useRef, useState } from 'react';
import { Light } from '../light/Light';
import { prefersCalm } from '../prefersCalm';
import { playOpening } from '../sound/player';
import styles from './Opening.module.css';

const LINES = Array.from({ length: 8 }, (_, i) => ({ id: `${i}`, wave: i / 7, share: 1, off: false }));
/** The lines have joined after about 2.5 seconds. The rest is time to look at it. */
const PLAYS_MS = 3600;
/** The light comes closer and goes dark, and only then does the app appear. After a tap it is simply gone. */
const LEAVES_MS = 900;
const SKIPS_MS = 220;

/**
 * Covers the app while it starts: the lines light up one by one and join into the whole spectrum, as on a day when
 * everything is done. It stays longer only while the app is not ready. A tap ends it, and so does reduced motion.
 */
export function Opening({ isReady }: { isReady: boolean }) {
  const [played, setPlayed] = useState(prefersCalm);
  const [gone, setGone] = useState(prefersCalm);
  const [skipped, setSkipped] = useState(false);
  const cover = useRef<HTMLDivElement>(null);
  const isOver = played && isReady;
  const stopSound = useRef<() => void>(undefined);

  useEffect(() => {
    const timer = setTimeout(() => setPlayed(true), PLAYS_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (prefersCalm()) return;
    const stop = playOpening();
    stopSound.current = stop;
    // Not when the cover goes, because the last chord rings on into the app.
    return stop;
  }, []);
  useEffect(() => {
    if (!isOver || gone) return;
    // A timer rather than the end of the animation, which a phone may never report. The cover must always go.
    const duration = skipped ? SKIPS_MS : LEAVES_MS;
    cover.current!.animate({ opacity: skipped ? [1, 0] : [1, 1, 0], offset: skipped ? [0, 1] : [0, 0.62, 1] }, { duration, fill: 'forwards' });
    if (!skipped) {
      cover.current!.firstElementChild!.animate({ opacity: [1, 0], scale: ['1', '1.25'] }, { duration: duration * 0.6, easing: 'ease-in', fill: 'forwards' });
    }
    const timer = setTimeout(() => setGone(true), duration);
    return () => clearTimeout(timer);
  }, [isOver, gone, skipped]);

  return !gone && (
    <div ref={cover} className={styles.cover} data-opening aria-hidden onClick={() => { stopSound.current?.(); setSkipped(true); setPlayed(true); }}>
      <div className={styles.scene}>
        <Light className={styles.light} lines={LINES} full isOpening />
        <p className={styles.name}>Habits</p>
      </div>
    </div>
  );
}

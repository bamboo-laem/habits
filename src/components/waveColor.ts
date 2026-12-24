import type { CSSProperties } from 'react';

const LAST_STOP = 7;

/** The color at a place in the spectrum, mixed from the two nearest --wave stops in tokens.css. */
export function waveColor(wave: number): string {
  const stop = Math.min(LAST_STOP - 1, Math.floor(wave * LAST_STOP));
  const share = Math.round((wave * LAST_STOP - stop) * 1000) / 10;
  return `color-mix(in oklab, var(--wave-${stop}), var(--wave-${stop + 1}) ${share}%)`;
}

/** Sets --wave, the color that everything inside the element is drawn in. */
export const waveStyle = (wave: number) => ({ '--wave': waveColor(wave) }) as CSSProperties;

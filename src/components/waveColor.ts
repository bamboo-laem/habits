import type { CSSProperties } from 'react';
import { stopsAround, type Palette } from '../theme/palettes';

/** The color at a place in the palette. */
export function waveColor(palette: Palette, wave: number): string {
  const { from, to, share } = stopsAround(palette, wave);
  return `color-mix(in oklab, ${from}, ${to} ${Math.round(share * 1000) / 10}%)`;
}

/** Sets --wave, the color that everything inside the element is drawn in. */
export const waveStyle = (palette: Palette, wave: number) => ({ '--wave': waveColor(palette, wave) }) as CSSProperties;

import type { Palette } from '../../theme/palettes';
import type { Picture } from './film';
import { paintBlaze, paintSunlight } from './lines';

/** A picture as a CSS image. A canvas on the page would cost a layer of its own, and there is one for each habit. */
function toImage({ width, height, pixels }: Picture) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.putImageData(new ImageData(pixels, width, height), 0, 0);
  return `url(${canvas.toDataURL()})`;
}

const MOST_KEPT = 200;
const blazes = new Map<string, string>();

/** One burning line among `count`. */
export function blaze(palette: Palette, wave: number, count: number): string {
  const key = `${palette.stops.join()} ${wave} ${count}`;
  const known = blazes.get(key);
  if (known) return known;
  // Each new number of habits changes every width, so old pictures would pile up.
  if (blazes.size >= MOST_KEPT) blazes.clear();
  const image = toImage(paintBlaze(palette, wave, count));
  blazes.set(key, image);
  return image;
}

const MOST_SUNS = 20;
const suns = new Map<string, string>();

/** The unbroken palette. */
export function sunlight(palette: Palette): string {
  const key = palette.stops.join();
  const image = suns.get(key) ?? toImage(paintSunlight(palette));
  // Someone who mixes their own colors goes through many.
  if (suns.size >= MOST_SUNS) suns.clear();
  suns.set(key, image);
  return image;
}

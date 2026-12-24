import { linear, type Picture, type Rgb } from './film';
import { paintBlaze, paintSunlight } from './lines';

const LAST_STOP = 7;

/** Runs `make` only on first use, because the page's styles must have loaded. */
function once<T>(make: () => T) {
  let made: { value: T } | undefined;
  return () => (made ??= { value: make() }).value;
}

/** The --wave stops of tokens.css as linear light. */
const palette = once((): Rgb[] => {
  const styles = getComputedStyle(document.documentElement);
  return Array.from({ length: LAST_STOP + 1 }, (_, stop) => {
    const hex = styles.getPropertyValue(`--wave-${stop}`).trim();
    const channel = (at: number) => linear(parseInt(hex.slice(at, at + 2), 16) / 255);
    return [channel(1), channel(3), channel(5)];
  });
});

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
export function blaze(wave: number, count: number): string {
  const key = `${wave} ${count}`;
  const known = blazes.get(key);
  if (known) return known;
  // Each new number of habits changes every width, so old pictures would pile up.
  if (blazes.size >= MOST_KEPT) blazes.clear();
  const image = toImage(paintBlaze(palette(), wave, count));
  blazes.set(key, image);
  return image;
}

/** The unbroken spectrum. */
export const sunlight = once(() => toImage(paintSunlight(palette())));

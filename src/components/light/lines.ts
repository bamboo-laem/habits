import type { Palette, Rgb } from '../../theme/palettes';
import { emission, expose, type Picture } from './film';

/** Where a wave sits across a picture, 0 to 1. The margin keeps the outermost lines whole. */
export const place = (wave: number) => 0.05 + wave * 0.9;

export const byWave = <T extends { wave: number }>(list: readonly T[]) => [...list].sort((a, b) => a.wave - b.wave);

// Lines get narrower as they get more: half the picture for one habit, a few pixels for sixty.
// Both are shares of the picture's width.
export const lineReach = (count: number) => Math.max(0.018, 0.55 / count ** 0.9);
export const lineCore = (count: number) => 0.012 / count ** 0.42;

/** Brightest a little above the middle, gone at both ends. */
const along = (v: number) => Math.sin(Math.PI * v ** 0.9) ** 1.6;

function across(u: number, core: number) {
  if (u >= 1) return 0;
  return (6 / (1 + (u / core) ** 2) + 0.5 / (1 + (u / 0.25) ** 2) ** 2) * (1 - u * u) ** 2;
}

/** One burning line among `count`, to be shown twice lineReach wide. */
export function paintBlaze(palette: Palette, wave: number, count: number): Picture {
  const width = count > 12 ? 61 : 241;
  const color = emission(palette, wave);
  const core = lineCore(count) / lineReach(count);
  return paint(width, 48, (x) => {
    const energy = across(Math.abs((2 * x) / (width - 1) - 1), core);
    return [energy * color[0], energy * color[1], energy * color[2]];
  }, along);
}

const DARK_LINES = Array.from({ length: 64 }, (_, i) => ({
  at: (i * 0.618034) % 1, depth: 0.25 + ((i * 7) % 11) / 16, width: 0.0008 + ((i * 5) % 7) / 4000,
}));

/** The unbroken palette, with fine dark lines like those in real sunlight. */
export function paintSunlight(palette: Palette): Picture {
  const width = 800;
  return paint(width, 120, (x) => {
    const at = x / (width - 1);
    const passed = DARK_LINES.reduce((light, line) => light * (1 - line.depth * Math.exp(-(((at - line.at) / line.width) ** 2))), 1);
    const energy = passed * (0.45 + 0.75 * Math.sin(Math.PI * at));
    const [r, g, b] = emission(palette, at);
    return [r * energy, g * energy, b * energy];
  }, (v) => along(v) ** 1.5);
}

/** A picture whose columns all fade in the same way from top to bottom. */
function paint(width: number, height: number, column: (x: number) => Rgb, fade: (v: number) => number): Picture {
  const columns = Array.from({ length: width }, (_, x) => column(x));
  const energies = new Float32Array(width * height * 3);
  for (let y = 0, at = 0; y < height; y++) {
    const light = fade(y / (height - 1));
    for (const color of columns) for (const channel of color) energies[at++] = channel * light;
  }
  return expose(width, height, energies);
}

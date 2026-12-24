/** Three shares from 0 to 1. */
export type Rgb = readonly [red: number, green: number, blue: number];

export interface Palette {
  id: string;
  name: string;
  /** Evenly spaced, from the first habit's place (0) to the last (1). At least two. */
  stops: readonly string[];
}

const SPECTRUM: Palette = {
  id: 'spectrum', name: 'Spectrum', stops: ['#ff4338', '#ff8a1f', '#ffd92e', '#4fe05a', '#20e0c8', '#2f9dff', '#6f6bff', '#c04dff'],
};

/** Phones have saved these ids, so never rename one. */
export const PALETTES: readonly Palette[] = [
  SPECTRUM,
  { id: 'silver', name: 'Silver', stops: ['#6f757b', '#8e9398', '#adb2b5', '#ced2d2', '#f5f5f3'] },
  { id: 'harbor', name: 'Harbor', stops: ['#536ea0', '#6288bc', '#75a3d2', '#90bde3', '#b2d7f0', '#d8effc'] },
  { id: 'moss', name: 'Moss', stops: ['#56764f', '#6f8e59', '#8ba665', '#abbe78', '#cad595', '#ecf0be'] },
  { id: 'ashrose', name: 'Ash rose', stops: ['#8e5f6d', '#ad7382', '#c88b97', '#dfa6ad', '#f0c4c7', '#fee4e3'] },
  { id: 'seaglass', name: 'Sea glass', stops: ['#2b7994', '#2d96a4', '#43b2ac', '#6cccb2', '#9ae4bf', '#c9f9d5'] },
  { id: 'dusk', name: 'Dusk', stops: ['#a74a72', '#d35570', '#f46f64', '#ff9a64', '#ffc573', '#ffeba1'] },
  { id: 'nightfilm', name: 'Night film', stops: ['#267a91', '#3f9eac', '#78c4c3', '#c3e8d7', '#ecd78a', '#edb345', '#d58d25'] },
  { id: 'orchard', name: 'Orchard', stops: ['#488055', '#76a46b', '#abc58a', '#e8e7c8', '#fbbbb5', '#eb8a99', '#c95e7e'] },
  { id: 'wildflower', name: 'Wildflower', stops: ['#d17273', '#e59e77', '#efd689', '#a5cb90', '#62afa0', '#88c0dc', '#8c8aca', '#dfabd2'] },
  { id: 'strata', name: 'Strata', stops: ['#37759e', '#2b9095', '#5ca477', '#a5b14d', '#e7b643', '#ffbc8b', '#ffd0cf'] },
];

/** The id of the palette that the user mixes. Its stops are kept apart, in the settings. */
export const OWN_ID = 'own';
export const FEWEST_STOPS = 2;
export const MOST_STOPS = 8;

/** The user's own palette, or null if these cannot be one. */
export function ownPalette(stops: readonly string[] | null): Palette | null {
  const isWhole = !!stops && stops.length >= FEWEST_STOPS && stops.every((stop) => /^#[0-9a-f]{6}$/i.test(stop));
  return isWhole ? { id: OWN_ID, name: 'My colors', stops } : null;
}

let own: { stops: readonly string[]; palette: Palette | null } | undefined;

/** The same object as long as the choice stays the same. */
export function paletteOf(id: string, ownStops: readonly string[] | null = null): Palette {
  if (id !== OWN_ID || !ownStops) return PALETTES.find((palette) => palette.id === id) ?? SPECTRUM;
  if (own?.stops !== ownStops) own = { stops: ownStops, palette: ownPalette(ownStops) };
  return own.palette ?? SPECTRUM;
}

/** The two stops around a place, and how far it is from the first to the second. Every color starts here. */
export function stopsAround({ stops }: Palette, wave: number): { from: string; to: string; share: number } {
  const at = wave * (stops.length - 1);
  const first = Math.min(stops.length - 2, Math.floor(at));
  return { from: stops[first]!, to: stops[first + 1]!, share: at - first };
}

// The matrices and the curve are those of CSS Color 4, so that canvas and color-mix() agree.
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toScreen = (c: number) => Math.min(1, Math.max(0, c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));

function oklabOf(hex: string): Rgb {
  const channel = (at: number) => toLinear(parseInt(hex.slice(at, at + 2), 16) / 255);
  const [r, g, b] = [channel(1), channel(3), channel(5)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function screenOf([lightness, a, b]: Rgb): Rgb {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    toScreen(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toScreen(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toScreen(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const hexOf = (color: Rgb) => `#${color.map((share) => Math.round(share * 255).toString(16).padStart(2, '0')).join('')}`;

/** About as dark as the darkest color of the palettes above. */
const DARKEST = 0.53;

/** The same color, or a lighter one if it could hardly be seen on black. */
export function brightEnough(hex: string): string {
  const [, a, b] = oklabOf(hex);
  const isBright = (color: string) => oklabOf(color)[0] >= DARKEST - 0.005;
  let color = hex;
  // A strong blue comes out darker than asked for, because no screen can show it that light. So it takes a few steps.
  for (let lightness = DARKEST; !isBright(color); lightness += 0.02) color = hexOf(screenOf([lightness, a, b]));
  return color;
}

/** The screen color at a place, for a canvas. In CSS, use waveColor(). */
export function colorAt(palette: Palette, wave: number): Rgb {
  const { from, to, share } = stopsAround(palette, wave);
  const [a, b] = [oklabOf(from), oklabOf(to)];
  const mix = (i: 0 | 1 | 2) => a[i] + (b[i] - a[i]) * share;
  return screenOf([mix(0), mix(1), mix(2)]);
}

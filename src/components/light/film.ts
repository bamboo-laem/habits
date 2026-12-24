/** Linear light, not screen color. */
export type Rgb = readonly [red: number, green: number, blue: number];

const GAMMA = 2.2;
/** Every line adds a little to all three channels, so that its core burns out to white. */
const SPILL = 0.05;

export const linear = (screenShare: number) => screenShare ** GAMMA;

/** The light at a place in the spectrum, mixed from the evenly spaced colors of the palette. */
export function emission(palette: readonly Rgb[], wave: number): Rgb {
  const at = wave * (palette.length - 1);
  const [a, b] = [palette[Math.floor(at)]!, palette[Math.ceil(at)]!];
  const mix = (c: 0 | 1 | 2) => a[c] + (b[c] - a[c]) * (at % 1) + SPILL;
  return [mix(0), mix(1), mix(2)];
}

// The film curve, looked up because a picture has tens of thousands of values to develop.
// Its steps are finest in the dark, where the eye sees banding.
const STEPS = 2048;
const BRIGHTEST = 8;
const CURVE = Float32Array.from({ length: STEPS + 1 }, (_, i) => (1 - Math.exp(-((i / STEPS) ** 2) * BRIGHTEST)) ** (1 / GAMMA));
const develop = (energy: number) => CURVE[Math.min(STEPS, Math.round(Math.sqrt(energy / BRIGHTEST) * STEPS))]!;

export interface Picture {
  width: number;
  height: number;
  /** RGBA, transparent where it is dark. */
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

/**
 * Records light the way film does: energies add up, then strong light burns out to white. CSS gradients
 * cannot do that. Takes three linear energies for each pixel.
 */
export function expose(width: number, height: number, energies: Float32Array): Picture {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let from = 0, to = 0; from < energies.length; from += 3, to += 4) {
    const r = develop(energies[from]!);
    const g = develop(energies[from + 1]!);
    const b = develop(energies[from + 2]!);
    const peak = Math.max(r, g, b, 1e-6);
    pixels[to] = (r / peak) * 255;
    pixels[to + 1] = (g / peak) * 255;
    pixels[to + 2] = (b / peak) * 255;
    pixels[to + 3] = peak * 255 + Math.random() - 0.5; // noise hides banding on black
  }
  return { width, height, pixels };
}

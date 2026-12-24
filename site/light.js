// Paints light the way film records it: energies add up, then strong light burns out to white. CSS gradients cannot do that.
const GAMMA = 2.2;
const PALETTE = ['#ff4338', '#ff8a1f', '#ffd92e', '#4fe05a', '#20e0c8', '#2f9dff', '#6f6bff', '#c04dff'];
export const RED_TO_VIOLET = PALETTE.length - 1;
const SPILL = 0.05; // light every line adds to all three channels, so that its core turns white

const primaries = PALETTE.map((hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** GAMMA));
const emission = (hue) => {
  const [a, b] = [primaries[Math.floor(hue)], primaries[Math.ceil(hue)]];
  return a.map((v, i) => v + (b[i] - v) * (hue % 1) + SPILL);
};

// The film curve, looked up because a picture has a million values to develop. Steps are finest in the dark, where the eye sees banding.
const STEPS = 2048;
const BRIGHTEST = 8;
const CURVE = Float32Array.from({ length: STEPS + 1 }, (_, i) => (1 - Math.exp(-((i / STEPS) ** 2) * BRIGHTEST)) ** (1 / GAMMA));
const develop = (energy) => CURVE[Math.min(STEPS, Math.round(Math.sqrt(energy / BRIGHTEST) * STEPS))];

/** energyAt(x, y, rgb) fills rgb with linear energy. */
function expose(width, height, energyAt) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d');
  const image = pen.createImageData(width, height);
  const rgb = [0, 0, 0];
  for (let y = 0, at = 0; y < height; y++) {
    for (let x = 0; x < width; x++, at += 4) {
      energyAt(x, y, rgb);
      for (let c = 0; c < 3; c++) rgb[c] = develop(rgb[c]);
      const peak = Math.max(rgb[0], rgb[1], rgb[2], 1e-6);
      for (let c = 0; c < 3; c++) image.data[at + c] = (rgb[c] / peak) * 255;
      image.data[at + 3] = peak * 255 + Math.random() - 0.5; // noise hides banding on black
    }
  }
  pen.putImageData(image, 0, 0);
  return canvas;
}

/** Lines get narrower as they get more: half the picture for one habit, a few pixels for sixty. Shares of the picture's width. */
export const reach = (count) => Math.max(0.018, 0.55 / count ** 0.9);
const core = (count) => 0.012 / count ** 0.42;

function profile(u, coreWidth) {
  if (u >= 1) return 0;
  return (6 / (1 + (u / coreWidth) ** 2) + 0.5 / (1 + (u / 0.25) ** 2) ** 2) * (1 - u * u) ** 2;
}

/** One burning line, drawn 2 x reach wide and as tall as the light. */
export function blaze(hue, count) {
  const [width, height] = [count > 12 ? 61 : 241, 48];
  const color = emission(hue);
  const across = Float32Array.from({ length: width }, (_, x) => profile(Math.abs((2 * x) / (width - 1) - 1), core(count) / reach(count)));
  return expose(width, height, (x, y, rgb) => {
    const energy = across[x] * along(y / (height - 1));
    for (let c = 0; c < 3; c++) rgb[c] = energy * color[c];
  });
}

/** Brightest a little above the middle, gone at both ends. */
const along = (v) => Math.sin(Math.PI * v ** 0.9) ** 1.6;

const FRAUNHOFER = Array.from({ length: 64 }, (_, i) => ({ at: (i * 0.618034) % 1, depth: 0.25 + ((i * 7) % 11) / 16, width: 0.0008 + ((i * 5) % 7) / 4000 }));

/** Unbroken sunlight, with the fine dark lines real sunlight has. */
export function sunlight() {
  const [width, height] = [800, 120];
  const columns = Array.from({ length: width }, (_, x) => {
    const at = x / (width - 1);
    const passed = FRAUNHOFER.reduce((light, f) => light * (1 - f.depth * Math.exp(-(((at - f.at) / f.width) ** 2))), 1);
    return emission(at * RED_TO_VIOLET).map((c) => c * passed * (0.45 + 0.75 * Math.sin(Math.PI * at)));
  });
  return expose(width, height, (x, y, rgb) => {
    const energy = along(y / (height - 1)) ** 1.5;
    for (let c = 0; c < 3; c++) rgb[c] = columns[x][c] * energy;
  });
}

/**
 * Days run down, wavelength runs across. Each line is { hue, shares } with one share (0 to 1) per day.
 * The core eases from day to day, so days in a row join and a missed day dims to a thread. The halo
 * averages the days around it, so it stays soft where the core breaks.
 */
export function spectrogram(lines, fullDays, dayHeight) {
  const width = 600;
  const height = fullDays.length * dayHeight;
  const sigma = core(lines.length) * width;
  const half = Math.floor(sigma * HALO);
  const energies = new Float32Array(width * height * 3);
  for (const { hue, shares } of lines) {
    const color = emission(hue);
    const center = Math.round(place(hue) * width);
    const strength = shares.map((share, day) => 0.035 + (share === 1 ? (fullDays[day] ? 1.8 : 1) : share * 0.2));
    const nearby = strength.map((_, day) => average(strength.slice(Math.max(0, day - 2), day + 3)));
    const downDays = (values) => Float32Array.from({ length: height }, (_, y) => easeBetween(values, (y + 0.5) / dayHeight - 0.5));
    const [lit, around] = [downDays(strength), downDays(nearby)];
    for (let x = Math.max(0, center - half); x <= Math.min(width - 1, center + half); x++) {
      const d = (x - center) / sigma;
      const thread = 2.6 * Math.exp((-d * d) / 2);
      const halo = (0.2 / (1 + (d / 4) ** 2) ** 2) * (1 - (d / HALO) ** 2) ** 2;
      for (let y = 0; y < height; y++) {
        const energy = thread * lit[y] + halo * around[y];
        const at = (y * width + x) * 3;
        for (let c = 0; c < 3; c++) energies[at + c] += energy * color[c];
      }
    }
  }
  return expose(width, height, (x, y, rgb) => { for (let c = 0; c < 3; c++) rgb[c] = energies[(y * width + x) * 3 + c]; });
}

const HALO = 14; // how far the glow reaches, in line widths

function easeBetween(values, position) {
  const at = Math.max(0, Math.min(values.length - 1, position));
  const [from, to] = [values[Math.floor(at)], values[Math.ceil(at)]];
  const t = at % 1;
  return from + (to - from) * t * t * (3 - 2 * t);
}

const average = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Where a hue sits across the picture, 0 to 1. The margin keeps the end lines whole. */
export const place = (hue) => 0.05 + (hue / RED_TO_VIOLET) * 0.9;
export const palette = PALETTE.map((color) => [color, '#000']);

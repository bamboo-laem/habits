import { expect, test } from 'vitest';
import { waveColor } from '../src/components/waveColor';
import { waveForNewHabit } from '../src/domain/spectrum';
import { brightEnough, colorAt, PALETTES, paletteOf } from '../src/theme/palettes';

test('a new habit goes in the middle of the widest gap, ends included', () => {
  expect(waveForNewHabit([0.8])).toBeCloseTo(0.4);
  expect(waveForNewHabit([0.7, 0.1])).toBeCloseTo(0.4);
  expect(waveForNewHabit([0, 0.2, 0.4])).toBeCloseTo(0.7);
});
test('the first habit is amber', () => expect(waveForNewHabit([])).toBeCloseTo(0.2));
test('habits added one at a time stay spread over the whole width', () => {
  const waves: number[] = [];
  for (let count = 1; count <= 60; count++) {
    waves.push(waveForNewHabit(waves));
    if (count < 12) continue;
    const perThird = [0, 1, 2].map((third) => waves.filter((wave) => Math.min(2, Math.floor(wave * 3)) === third).length);
    expect(Math.max(...perThird) - Math.min(...perThird), `${count} habits`).toBeLessThanOrEqual(count / 4);
  }
  const sorted = [...waves].sort((a, b) => a - b);
  expect(Math.min(...sorted.slice(1).map((wave, i) => wave - sorted[i]!))).toBeGreaterThan(1 / 130);
  expect(sorted[0]).toBeGreaterThan(0);
  expect(sorted.at(-1)).toBeLessThan(1);
});

const spectrum = paletteOf('spectrum');
const bytes = (color: readonly number[]) => color.map((share) => Math.round(share * 255));

test('a color is mixed from the two nearest stops', () => {
  expect(waveColor(spectrum, 0)).toBe('color-mix(in oklab, #ff4338, #ff8a1f 0%)');
  expect(waveColor(spectrum, 0.5)).toBe('color-mix(in oklab, #4fe05a, #20e0c8 50%)');
  expect(waveColor(spectrum, 1)).toBe('color-mix(in oklab, #6f6bff, #c04dff 100%)');
  expect(waveColor(paletteOf('silver'), 0.5)).toBe('color-mix(in oklab, #adb2b5, #ced2d2 0%)');
});
test('a canvas gets every stop of every palette exactly', () => {
  for (const palette of PALETTES) palette.stops.forEach((stop, i) => {
    const hex = bytes(colorAt(palette, i / (palette.stops.length - 1))).map((byte) => byte.toString(16).padStart(2, '0')).join('');
    expect(`#${hex}`, palette.name).toBe(stop);
  });
});
test('a canvas mixes as the browser does', () => {
  expect(bytes(colorAt({ id: '', name: '', stops: ['#ff0000', '#0000ff'] }, 0.5))).toEqual([140, 83, 162]);
});
test('a palette that is not known shows as the spectrum', () => {
  expect(paletteOf('from-a-newer-version')).toBe(spectrum);
  expect(paletteOf('ashrose').name).toBe('Ash rose');
  expect(new Set(PALETTES.map(({ id }) => id)).size).toBe(11);
});

test("the user's own colors are a palette like the others, and the same object until they change", () => {
  const stops = ['#ff0000', '#00ff00'];
  const own = paletteOf('own', stops);
  expect(own.stops).toEqual(stops);
  expect(paletteOf('own', stops)).toBe(own);
  expect(paletteOf('own', ['#0000ff', '#00ff00'])).not.toBe(own);
});
test('own colors that are missing or damaged show as the spectrum', () => {
  for (const stops of [null, [], ['#ff0000'], ['#ff0000', 'red']]) expect(paletteOf('own', stops)).toBe(spectrum);
  expect(paletteOf('dusk', ['#ff0000', '#00ff00']).name).toBe('Dusk');
});
test('a color that would not show on black gets lighter, once, and every other one stays', () => {
  for (const dark of ['#000000', '#0000ff', '#3a0010']) {
    const light = brightEnough(dark);
    expect(light).toMatch(/^#[0-9a-f]{6}$/);
    expect(light).not.toBe(dark);
    expect(brightEnough(light)).toBe(light);
  }
  for (const { stops } of PALETTES) for (const stop of stops) expect(brightEnough(stop)).toBe(stop);
});

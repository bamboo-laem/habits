import { expect, test } from 'vitest';
import { waveColor } from '../src/components/waveColor';
import { waveForNewHabit } from '../src/domain/spectrum';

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
test('a color is mixed from the two nearest stops', () => {
  expect(waveColor(0)).toBe('color-mix(in oklab, var(--wave-0), var(--wave-1) 0%)');
  expect(waveColor(0.5)).toBe('color-mix(in oklab, var(--wave-3), var(--wave-4) 50%)');
  expect(waveColor(1)).toBe('color-mix(in oklab, var(--wave-6), var(--wave-7) 100%)');
});

import { expect, test } from 'vitest';
import { spreadOf, STAGES } from '../src/components/light/joining';
import { place } from '../src/components/light/lines';

const columnOf = (wave: number, count: number) => Math.round(place(wave) * (count - 1));

test.each([[[0.62], 0.62], [[0, 0.3, 1], 0.3], [Array.from({ length: 60 }, (_, i) => i / 59), 1]] as const)(
  'the light starts at the finished line and in the end is everywhere', (waves, from) => {
    const spread = spreadOf(waves, from);
    expect(spread).toHaveLength(STAGES);
    expect(spread.flat().every((strength) => strength >= 0 && strength <= 1)).toBe(true);
    const total = spread[0]!.map((_, x) => spread.reduce((sum, stage) => sum + stage[x]!, 0));
    expect(Math.min(...total)).toBeGreaterThanOrEqual(0.99);
    const first = spread[0]!;
    expect(first[columnOf(from, first.length)]).toBeGreaterThan(Math.max(...first) * 0.9);
  });

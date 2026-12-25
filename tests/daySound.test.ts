import { expect, test } from 'vitest';
import { soundOf } from '../src/components/sound/daySound';

/** A day of this many habits, with the first ones done. */
const day = (of: number, done: number) => new Map(Array.from({ length: of }, (_, i) => [`h${i}`, i < done] as const));

test('each tick is higher than the last, and the last one is everything done', () => {
  expect([1, 2, 3, 4, 5, 6].map((done) => soundOf(day(6, done - 1), day(6, done)))).toEqual([
    { play: 'tick', step: 0 }, { play: 'tick', step: 1 }, { play: 'tick', step: 2 }, { play: 'tick', step: 3 }, { play: 'tick', step: 4 }, { play: 'finale' },
  ]);
});

test('on a day with very many habits the ticks climb slowly and never go down', () => {
  const steps = Array.from({ length: 59 }, (_, i) => soundOf(day(60, i), day(60, i + 1))).map((sound) => (sound?.play === 'tick' ? sound.step : -1));
  expect(steps[0]).toBe(0);
  expect(steps.at(-1)).toBe(5);
  expect(steps).toEqual(steps.toSorted((a, b) => a - b));
});

test('a single habit is everything', () => expect(soundOf(day(1, 0), day(1, 1))).toEqual({ play: 'finale' }));
test('taking a tick back has its own sound', () => expect(soundOf(day(3, 3), day(3, 2))).toEqual({ play: 'untick' }));

test('nothing sounds when nothing was done or taken back', () => {
  expect(soundOf(day(3, 1), day(3, 1))).toBeNull();
  // The app has just loaded.
  expect(soundOf(new Map(), day(3, 2))).toBeNull();
  // A done habit was skipped, deleted or archived.
  expect(soundOf(day(3, 1), new Map([['h1', false], ['h2', false]]))).toBeNull();
  // One was added.
  expect(soundOf(day(2, 1), day(3, 1))).toBeNull();
});

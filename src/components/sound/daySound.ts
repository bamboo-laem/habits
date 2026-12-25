import { LAST_STEP } from './glow';

/** The habits of one day that are due, and whether each is done. */
export type DayDone = ReadonlyMap<string, boolean>;
export type DaySound = { play: 'tick'; step: number } | { play: 'untick' } | { play: 'finale' };

/** What a change to a day sounds like. The more of the day is done, the higher the tick. */
export function soundOf(before: DayDone, after: DayDone): DaySound | null {
  const isNew = [...after].some(([id, done]) => done && before.get(id) === false);
  const isBack = [...after].some(([id, done]) => !done && before.get(id) === true);
  if (!isNew) return isBack ? { play: 'untick' } : null;
  const done = [...after.values()].filter(Boolean).length;
  if (done === after.size) return { play: 'finale' };
  return { play: 'tick', step: Math.round((LAST_STEP * (done - 1)) / (after.size - 1)) };
}

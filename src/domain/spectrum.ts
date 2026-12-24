/** The amber of a sodium lamp, which looks good alone. */
const FIRST_WAVE = 0.2;
const GOLDEN_RATIO = 0.618034;

export const isWave = (value: number) => value >= 0 && value <= 1;

/**
 * The place for a new habit: the middle of the widest gap, so it looks as different as it can from the
 * others. Of equally wide gaps it picks one by the golden ratio, or habits would crowd at the red end.
 */
export function waveForNewHabit(used: readonly number[]): number {
  if (used.length === 0) return FIRST_WAVE;
  const places = [0, ...[...used].sort((a, b) => a - b), 1];
  const gaps = places.slice(1).map((end, i) => ({ start: places[i]!, width: end - places[i]! }));
  const widest = Math.max(...gaps.map((gap) => gap.width));
  const equal = gaps.filter((gap) => gap.width > widest - 1e-9);
  const { start, width } = equal[Math.floor(((used.length * GOLDEN_RATIO) % 1) * equal.length)]!;
  return start + width / 2;
}

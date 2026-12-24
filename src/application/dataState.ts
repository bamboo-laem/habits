import type { LocalDate } from '../domain/localDate';

/** The number of habits last seen, kept apart from the habits. Zero means the user removed them. */
export interface KnownHabits {
  count: number;
  date: LocalDate;
}

/** "missing": there were habits, and nothing the user did explains why there are none now. */
export type DataState = 'present' | 'empty' | 'missing';

export function dataState(habits: number, known: KnownHabits | null, copies: number): DataState {
  if (habits > 0) return 'present';
  // The copies are a second witness, for when the known count was lost together with the habits.
  const expected = known ? known.count : copies;
  return expected > 0 ? 'missing' : 'empty';
}

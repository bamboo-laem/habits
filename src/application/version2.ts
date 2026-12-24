import type { Habit } from '../domain/habit';

export type HabitV2 = Omit<Habit, 'categoryId' | 'cue'>;

/** Version 3 added categories and cues. The database upgrade and old backup files both use this. */
export const habitsFromVersion2 = (habits: HabitV2[]) => habits.map((habit): Habit => ({ ...habit, categoryId: null, cue: '' }));

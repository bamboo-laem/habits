import { useMemo } from 'react';
import { daysOf } from '../domain/avoid';
import type { Habit, HabitLog } from '../domain/habit';
import type { LocalDate, WeekStart } from '../domain/localDate';
import { habitStats, recentStreak } from '../domain/stats';
import { useApp } from './AppContext';
import { useWatch } from './useWatch';

/** A habit's whole history. For screens about one habit. */
export function useFullLog(habit: Habit, today: LocalDate, enabled = true): HabitLog | undefined {
  const { repository } = useApp();
  const { id } = habit;
  const entries = useWatch(useMemo(() => (enabled ? repository.watchLog(id, null) : null), [repository, id, enabled]));
  return useMemo(() => entries && daysOf(habit, new Map(entries.map((entry) => [entry.date, entry])), habit.createdOn, today), [entries, habit, today]);
}

/** The current streak. Loads older days only when it runs past the ones in the log, which must start with a week. */
export function useStreak(habit: Habit, log: HabitLog | undefined, from: LocalDate, today: LocalDate, weekStart: WeekStart) {
  const recent = useMemo(() => log && recentStreak(habit, log, from, today, weekStart), [habit, log, from, today, weekStart]);
  const full = useFullLog(habit, today, recent?.mayBeLonger ?? false);
  const longStreak = useMemo(() => full && habitStats(habit, full, today, weekStart).streak, [habit, full, today, weekStart]);
  return { streak: longStreak ?? recent?.streak ?? 0, period: recent?.period ?? 'day' };
}

import { useMemo } from 'react';
import type { Habit, HabitLog } from '../domain/habit';
import type { LocalDate, WeekStart } from '../domain/localDate';
import { habitStats, recentStreak } from '../domain/stats';
import { useApp } from './AppContext';
import { useWatch } from './useWatch';

function useLog(habitId: string, from: LocalDate | null, enabled = true): HabitLog | undefined {
  const { repository } = useApp();
  const watch = useMemo(() => (enabled ? repository.watchLog(habitId, from) : null), [repository, habitId, from, enabled]);
  const entries = useWatch(watch);
  return useMemo(() => entries && new Map(entries.map((entry) => [entry.date, entry])), [entries]);
}

/** A habit's whole history. For screens about one habit. */
export const useFullLog = (habitId: string) => useLog(habitId, null);

/** The current streak. Loads older days only when it runs past the ones in the log, which must start with a week. */
export function useStreak(habit: Habit, log: HabitLog | undefined, from: LocalDate, today: LocalDate, weekStart: WeekStart) {
  const recent = useMemo(() => log && recentStreak(habit, log, from, today, weekStart), [habit, log, from, today, weekStart]);
  const full = useLog(habit.id, null, recent?.mayBeLonger ?? false);
  const longStreak = useMemo(() => full && habitStats(habit, full, today, weekStart).streak, [habit, full, today, weekStart]);
  return { streak: longStreak ?? recent?.streak ?? 0, period: recent?.period ?? 'day' };
}

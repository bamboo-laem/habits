import { useMemo } from 'react';
import { watchLogs } from '../application/watchLogs';
import type { Habit, HabitLog, Logs } from '../domain/habit';
import { addDays, startOfWeek, type LocalDate, type WeekStart } from '../domain/localDate';
import { habitStatus, type HabitStatus } from '../domain/status';
import { useApp } from './AppContext';
import { useStreak } from './useHabitLog';
import { useWatch } from './useWatch';

/** Whole weeks that always cover the last 35 days, the longest stretch that a screen about all habits shows. */
export const recentFrom = (today: LocalDate, weekStart: WeekStart) => addDays(startOfWeek(today, weekStart), -35);

/** The last five to six weeks of every habit. A log stays the same object until its own habit changes. */
export function useLogs(today: LocalDate, weekStart: WeekStart): Logs | undefined {
  const { repository } = useApp();
  const from = recentFrom(today, weekStart);
  return useWatch(useMemo(() => watchLogs(repository, from, today), [repository, from, today]));
}

/** How a habit is going, from its log in useLogs. Loads older days only for a streak that runs past those. */
export function useStatus(habit: Habit, log: HabitLog, today: LocalDate, weekStart: WeekStart): HabitStatus {
  const { streak } = useStreak(habit, log, recentFrom(today, weekStart), today, weekStart);
  return useMemo(() => habitStatus(habit, log, streak, today, weekStart), [habit, log, streak, today, weekStart]);
}

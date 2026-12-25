import { useMemo } from 'react';
import { watchLogs } from '../application/watchLogs';
import { daysOfAll } from '../domain/avoid';
import type { Habit, HabitLog, Logs } from '../domain/habit';
import { addDays, startOfWeek, type LocalDate, type WeekStart } from '../domain/localDate';
import { habitStatus, type HabitStatus } from '../domain/status';
import { useApp, useHabits } from './AppContext';
import { useStreak } from './useHabitLog';
import { useWatch } from './useWatch';

/** Whole weeks that always cover the last 35 days, the longest stretch that a screen about all habits shows. */
export const recentFrom = (today: LocalDate, weekStart: WeekStart) => addDays(startOfWeek(today, weekStart), -35);

/** The last five to six weeks of every habit. A log stays the same object until its own habit changes. */
export function useLogs(today: LocalDate, weekStart: WeekStart): Logs | undefined {
  return useLogsOf(recentFrom(today, weekStart), today);
}

/** Every habit's log from one day to another, or nothing to load if the first is null. */
export function useLogsOf(from: LocalDate | null, to: LocalDate): Logs | undefined {
  const { repository } = useApp();
  const habits = useHabits();
  const logs = useWatch(useMemo(() => from && watchLogs(repository, from, to), [repository, from, to]));
  return useMemo(() => (from && habits && logs ? daysOfAll(habits, logs, from, to) : undefined), [habits, logs, from, to]);
}

/** How a habit is going, from its log in useLogs. Loads older days only for a streak that runs past those. */
export function useStatus(habit: Habit, log: HabitLog, today: LocalDate, weekStart: WeekStart): HabitStatus {
  const { streak } = useStreak(habit, log, recentFrom(today, weekStart), today, weekStart);
  return useMemo(() => habitStatus(habit, log, streak, today, weekStart), [habit, log, streak, today, weekStart]);
}

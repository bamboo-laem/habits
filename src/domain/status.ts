import { doneBetween, skippedBetween, weekGoal, type Habit, type HabitLog } from './habit';
import { addDays, daysBetween, startOfWeek, type LocalDate, type WeekStart } from './localDate';

/** How a habit is going, at its most encouraging. The screen puts it into words. */
export type HabitStatus =
  | { type: 'streak'; count: number; period: 'day' | 'week' }
  | { type: 'week'; done: number; times: number }
  | { type: 'last30'; done: number; of: number };

/** How many of the last 30 days were done, today included. */
export const doneInLast30 = (log: HabitLog, today: LocalDate) => doneBetween(log, addDays(today, -29), today);

/** Skipped days, and those before a new habit was made, are not days it could have been done. */
export function possibleInLast30(habit: Habit, log: HabitLog, today: LocalDate): number {
  const skipped = skippedBetween(log, addDays(today, -29), today);
  const age = daysBetween(habit.createdOn, today) + 1;
  return Math.min(30, Math.max(age, doneInLast30(log, today) + skipped)) - skipped;
}

/** The streak is passed in because it can reach further back than the log. */
export function habitStatus(habit: Habit, log: HabitLog, streak: number, today: LocalDate, weekStart: WeekStart): HabitStatus {
  const { schedule } = habit;
  if (streak > 1) return { type: 'streak', count: streak, period: schedule.type === 'weekly' ? 'week' : 'day' };
  if (schedule.type !== 'weekly') return { type: 'last30', done: doneInLast30(log, today), of: possibleInLast30(habit, log, today) };
  const week = startOfWeek(today, weekStart);
  // A week that was mostly skipped asks for nothing, and "0 of 0" would say nothing.
  return { type: 'week', done: doneBetween(log, week, today), times: weekGoal(schedule.times, log, week) || schedule.times };
}

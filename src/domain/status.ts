import { doneBetween, type Habit, type HabitLog } from './habit';
import { addDays, startOfWeek, type LocalDate, type WeekStart } from './localDate';

/** How a habit is going, at its most encouraging. The screen puts it into words. */
export type HabitStatus =
  | { type: 'streak'; count: number; period: 'day' | 'week' }
  | { type: 'week'; done: number; times: number }
  | { type: 'last30'; done: number };

/** How many of the last 30 days were done, today included. */
export const doneInLast30 = (log: HabitLog, today: LocalDate) => doneBetween(log, addDays(today, -29), today);

/** The streak is passed in because it can reach further back than the log. */
export function habitStatus({ schedule }: Habit, log: HabitLog, streak: number, today: LocalDate, weekStart: WeekStart): HabitStatus {
  const weekly = schedule.type === 'weekly';
  if (streak > 1) return { type: 'streak', count: streak, period: weekly ? 'week' : 'day' };
  if (weekly) return { type: 'week', done: doneBetween(log, startOfWeek(today, weekStart), today), times: schedule.times };
  return { type: 'last30', done: doneInLast30(log, today) };
}

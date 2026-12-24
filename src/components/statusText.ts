import type { Habit } from '../domain/habit';
import { daysBetween, type LocalDate } from '../domain/localDate';
import type { HabitStatus } from '../domain/status';
import { formatNumber } from './habitText';

/** Puts how a habit is going into a few words. */
export function statusText(status: HabitStatus, habit: Habit, today: LocalDate): string {
  if (status.type === 'streak') return `${formatNumber(status.count)} ${status.period}s in a row`;
  if (status.type === 'week') return `${status.done} of ${status.times} this week`;
  const age = daysBetween(habit.createdOn, today) + 1;
  if (age <= 1 && status.done === 0) return 'Starts today';
  if (status.of === 0) return 'Skipped so far';
  return `${status.done} of ${status.of} ${status.of === 1 ? 'day' : 'days'}`;
}

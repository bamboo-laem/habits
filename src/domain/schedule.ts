import type { Habit, Schedule } from './habit';
import { addDays, type LocalDate } from './localDate';
import { same } from './same';

/** A habit has to stay small enough for the online backup. Days from before the oldest one kept go by that one. */
export const MOST_KEPT = 15;

/** The habit with a new schedule from today on. The days before it keep the one they had. */
export function withSchedule<T extends Pick<Habit, 'schedule' | 'past' | 'createdOn'>>(habit: T, schedule: Schedule, today: LocalDate): T {
  if (same(habit.schedule, schedule)) return habit;
  const yesterday = addDays(today, -1);
  const past = habit.past ?? [];
  const latest = past.at(-1);
  // A schedule that began today, or a habit that did, has no day behind it to keep.
  if (latest && latest.until >= yesterday) {
    // Back to the one before it, as if nothing had changed. Emptied and not removed, so that the online backup hears of it.
    return { ...habit, schedule, past: same(latest.schedule, schedule) ? past.slice(0, -1) : past };
  }
  if (habit.createdOn > yesterday) return { ...habit, schedule };
  return { ...habit, schedule, past: [...past, { schedule: habit.schedule, until: yesterday }].slice(-MOST_KEPT) };
}

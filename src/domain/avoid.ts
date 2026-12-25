import { isDue, isSkipped, type Entry, type Habit, type HabitLog, type Logs } from './habit';
import { eachDay, type LocalDate } from './localDate';

/** A day of a habit to avoid on which it happened anyway. Only daysOf makes these. */
export const isSlip = (entry: Entry | null | undefined) => entry?.value === 0 && !isSkipped(entry);

/**
 * What the days of a habit came to, for everything that counts or shows them. Of a habit to avoid only the slips
 * are saved: here they become days that were not done, and the days without one become done.
 */
export function daysOf(habit: Habit, log: HabitLog, from: LocalDate, to: LocalDate): HabitLog {
  if (!habit.avoid) return log;
  const { id: habitId, createdOn, target } = habit;
  const days = new Map<LocalDate, Entry>();
  for (const date of eachDay(createdOn > from ? createdOn : from, to)) {
    const entry = log.get(date);
    if (isSkipped(entry)) days.set(date, entry!);
    else if (entry) days.set(date, { habitId, date, value: 0, target });
    else if (isDue(habit, date)) days.set(date, { habitId, date, value: target, target });
  }
  return days;
}

/** The same for many habits. The logs of the others stay the same objects. */
export function daysOfAll(habits: Habit[], logs: Logs, from: LocalDate, to: LocalDate): Logs {
  const avoided = habits.filter(({ avoid }) => avoid);
  if (avoided.length === 0) return logs;
  const all = new Map(logs);
  for (const habit of avoided) all.set(habit.id, daysOf(habit, logs.get(habit.id) ?? new Map<LocalDate, Entry>(), from, to));
  return all;
}

const ALREADY_SAYS_NO = /^(no|not|never|don['’]?t|do not|stop|quit|avoid|without|less)\b/i;

/** "Junk food" becomes "No junk food", so that a check beside it reads as something good. */
export function avoidName(typed: string): string {
  const name = typed.trim();
  if (!name || ALREADY_SAYS_NO.test(name)) return name;
  // TikTok and TV keep their capitals.
  const isPlainWord = /^\p{Lu}\p{Ll}*(?!\p{L})/u.test(name);
  return `No ${isPlainWord ? name[0]!.toLowerCase() + name.slice(1) : name}`;
}

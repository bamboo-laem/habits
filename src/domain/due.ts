import { doneBetween, EMPTY_LOG, isDone, isDue, type Habit, type HabitLog, type Logs } from './habit';
import { addDays, startOfWeek, type LocalDate, type WeekStart } from './localDate';

function isExpected(habit: Habit, log: HabitLog, date: LocalDate, weekStart: WeekStart): boolean {
  if (date < habit.createdOn && !log.has(date)) return false;
  if (habit.schedule.type !== 'weekly') return isDue(habit, date);
  return isDone(log.get(date)) || doneBetween(log, startOfWeek(date, weekStart), addDays(date, -1)) < habit.schedule.times;
}

/**
 * The habits to show for a day. One done "N times a week" leaves once the week's count was met on earlier
 * days, but stays on the day that met it. The logs must reach back to the start of that week.
 */
export const dueHabits = (habits: Habit[], logs: Logs, date: LocalDate, weekStart: WeekStart) =>
  habits.filter((habit) => !habit.archived && isExpected(habit, logs.get(habit.id) ?? EMPTY_LOG, date, weekStart));

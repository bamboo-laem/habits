import { doneBetween, EMPTY_LOG, isDone, isDue, isSkipped, scheduleOn, weekGoal, type Habit, type HabitLog, type Logs } from './habit';
import { addDays, startOfWeek, type LocalDate, type WeekStart } from './localDate';

/** The habits to show for a day. Skipped ones are not due, so a day can be fully done without them. */
export interface DayHabits {
  date: LocalDate;
  due: Habit[];
  skipped: Habit[];
}

function isExpected(habit: Habit, log: HabitLog, date: LocalDate, weekStart: WeekStart): boolean {
  if (date < habit.createdOn && !log.has(date)) return false;
  const schedule = scheduleOn(habit, date);
  if (schedule.type !== 'weekly' || isSkipped(log.get(date))) return isDue(habit, date);
  const week = startOfWeek(date, weekStart);
  return isDone(log.get(date)) || doneBetween(log, week, addDays(date, -1)) < weekGoal(schedule.times, log, week);
}

/**
 * One done "N times a week" leaves once the week's count was met on earlier days, but stays on the day that
 * met it. The logs must hold the whole week, as far as it has gone.
 */
export function habitsOn(habits: Habit[], logs: Logs, date: LocalDate, weekStart: WeekStart): DayHabits {
  const logOf = (habit: Habit) => logs.get(habit.id) ?? EMPTY_LOG;
  const expected = habits.filter((habit) => !habit.archived && isExpected(habit, logOf(habit), date, weekStart));
  const skipped = expected.filter((habit) => isSkipped(logOf(habit).get(date)));
  return { date, due: expected.filter((habit) => !skipped.includes(habit)), skipped };
}

export const dueHabits = (habits: Habit[], logs: Logs, date: LocalDate, weekStart: WeekStart) =>
  habitsOn(habits, logs, date, weekStart).due;

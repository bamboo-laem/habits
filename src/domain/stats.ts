import { isSlip } from './avoid';
import { doneBetween, isDone, isDue, isSkipped, startDate, weekGoal, type Habit, type HabitLog } from './habit';
import { addDays, daysBetween, eachDay, startOfWeek, weekdayOf, weekdaysFrom, type LocalDate, type Weekday, type WeekStart } from './localDate';

export interface HabitStats {
  streak: number;
  bestStreak: number;
  /** Streaks count days, except for "N times a week" habits, which count weeks. */
  period: 'day' | 'week';
  completions: number;
  missed: number;
  /** Share of finished periods that were kept, or null before the first one ends. */
  keptRate: number | null;
  daysSinceStart: number;
  totalAmount: number;
}

type Outcome = 'kept' | 'missed' | 'open';

/**
 * Every period from the start day until now, oldest first. The current period is "open" until it is
 * kept: it must not break a streak while there is still time to do it. Skipped days and weeks are left out.
 */
function outcomes(habit: Habit, log: HabitLog, start: LocalDate, today: LocalDate, weekStart: WeekStart): Outcome[] {
  const { schedule } = habit;

  if (schedule.type !== 'weekly') {
    return eachDay(start, today)
      .filter((day) => isDue(habit, day) && !isSkipped(log.get(day)))
      .map((day) => (isDone(log.get(day)) ? 'kept' : day === today && !isSlip(log.get(day)) ? 'open' : 'missed'));
  }

  const result: Outcome[] = [];
  for (let week = startOfWeek(start, weekStart); week <= today; week = addDays(week, 7)) {
    const end = addDays(week, 6);
    const goal = weekGoal(schedule.times, log, week);
    if (doneBetween(log, week, end) >= Math.max(1, goal)) result.push('kept');
    else if (goal === 0) continue;
    // A habit started midweek may not have had enough days left, so that week is not held against it.
    else result.push(end >= today || week < start ? 'open' : 'missed');
  }
  return result;
}

const periodOf = (habit: Habit) => (habit.schedule.type === 'weekly' ? 'week' : 'day');

export interface RecentStreak {
  streak: number;
  period: 'day' | 'week';
  /** True when the streak may have begun before the days given, so older ones are needed to count it. */
  mayBeLonger: boolean;
}

/** The current streak from recent days only. `from` must be the start of a week. */
export function recentStreak(habit: Habit, log: HabitLog, from: LocalDate, today: LocalDate, weekStart: WeekStart): RecentStreak {
  const first = startDate(habit, log);
  const start = first > from ? first : from;
  const periods = outcomes(habit, log, start, today, weekStart);
  const lastMiss = periods.lastIndexOf('missed');
  return {
    streak: periods.slice(lastMiss + 1).filter((outcome) => outcome === 'kept').length,
    period: periodOf(habit),
    // Up to a week can pass before the first due day, so a gap that short proves nothing.
    mayBeLonger: lastMiss === -1 && start < addDays(from, 7),
  };
}

export function habitStats(habit: Habit, log: HabitLog, today: LocalDate, weekStart: WeekStart): HabitStats {
  const start = startDate(habit, log);
  let streak = 0;
  let bestStreak = 0;
  let kept = 0;
  let missed = 0;
  for (const outcome of outcomes(habit, log, start, today, weekStart)) {
    if (outcome === 'kept') {
      kept++;
      bestStreak = Math.max(bestStreak, ++streak);
    } else if (outcome === 'missed') {
      missed++;
      streak = 0;
    }
  }
  const entries = [...log.values()];
  return {
    streak,
    bestStreak,
    period: periodOf(habit),
    completions: entries.filter(isDone).length,
    missed,
    keptRate: kept + missed === 0 ? null : kept / (kept + missed),
    daysSinceStart: daysBetween(start, today) + 1,
    totalAmount: entries.reduce((sum, entry) => sum + entry.value, 0),
  };
}

export interface WeekdayCount {
  weekday: Weekday;
  done: number;
  of: number;
}

/** How often each weekday was done, to show which days tend to slip. */
export function weekdayCounts(habit: Habit, log: HabitLog, today: LocalDate, weekStart: WeekStart): WeekdayCount[] {
  const counts = weekdaysFrom(weekStart).map((weekday) => ({ weekday, done: 0, of: 0 }));
  const byWeekday = new Map(counts.map((count) => [count.weekday, count]));
  for (const day of eachDay(startDate(habit, log), today)) {
    const done = isDone(log.get(day));
    if (!isDue(habit, day) || isSkipped(log.get(day)) || (day === today && !done && !isSlip(log.get(day)))) continue;
    const count = byWeekday.get(weekdayOf(day))!;
    count.of++;
    if (done) count.done++;
  }
  return counts;
}

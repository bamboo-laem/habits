import type { Category } from '../domain/category';
import type { Habit } from '../domain/habit';
import { formatDate, localDate, type Weekday } from '../domain/localDate';

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
export const formatNumber = (value: number) => number.format(value);

export const plural = (count: number, word: string) => `${formatNumber(count)} ${word}${count === 1 ? '' : 's'}`;

export const sectionName = (category: Category | null) => category?.name ?? 'No category';

// 2023-01-01 was a Sunday, which is weekday 0.
export const weekdayName = (weekday: Weekday, style: 'long' | 'short' | 'narrow') =>
  formatDate(localDate(`2023-01-0${weekday + 1}`), { weekday: style });

export function scheduleText({ schedule, avoid }: Pick<Habit, 'schedule' | 'avoid'>): string {
  if (avoid) return 'Kept every day, unless you slip';
  if (schedule.type === 'daily') return 'Every day';
  if (schedule.type === 'weekly') return `${plural(schedule.times, 'time')} a week`;
  return [...schedule.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((day) => weekdayName(day, 'short')).join(', ');
}

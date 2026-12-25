import { addDays, addMonths, localDate, startOfMonth, type LocalDate } from './localDate';

/** The stretches of time that Progress can show. */
export const PERIODS = ['week', 'twoWeeks', 'month', 'year'] as const;
export type Period = (typeof PERIODS)[number];

export interface Range {
  from: LocalDate;
  to: LocalDate;
}

/** Weeks end today, so that the days just lived are always in view. Months and years are those of the calendar. */
export function rangeOf(period: Period, today: LocalDate, back: number): Range {
  if (period === 'month') {
    const from = addMonths(startOfMonth(today), -back);
    return { from, to: addDays(addMonths(from, 1), -1) };
  }
  if (period === 'year') {
    const year = String(Number(today.slice(0, 4)) - back).padStart(4, '0');
    return { from: localDate(`${year}-01-01`), to: localDate(`${year}-12-31`) };
  }
  const days = period === 'week' ? 7 : 14;
  const to = addDays(today, -back * days);
  return { from: addDays(to, 1 - days), to };
}

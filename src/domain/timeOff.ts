import { daysBetween, isLocalDate } from './localDate';

export const MAX_DAYS_OFF = 366;

/** Why these cannot be days off, or null if they can. They come from date fields, which can be empty. */
export function daysOffProblem(from: string, to: string): { field: 'first' | 'last'; text: string } | null {
  if (!isLocalDate(from)) return { field: 'first', text: 'Choose the first day.' };
  if (!isLocalDate(to)) return { field: 'last', text: 'Choose the last day.' };
  if (to < from) return { field: 'last', text: 'This is before the first day.' };
  if (daysBetween(from, to) >= MAX_DAYS_OFF) return { field: 'last', text: 'Choose at most a year.' };
  return null;
}

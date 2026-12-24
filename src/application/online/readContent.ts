import type { Category } from '../../domain/category';
import type { Entry, Habit } from '../../domain/habit';
import { isLocalDate, type LocalDate } from '../../domain/localDate';
import { readCategory, readHabit } from '../backup';
import type { Content, DayEntry } from './ports';

/** Checked before they are saved, because a habit with a missing field could stop the whole app from opening. */
export const habitOf = (id: string, content: Content): Habit => readHabit({ categoryId: null, cue: '', ...content, id });
export const categoryOf = (id: string, { name, order }: Content): Category => readCategory({ id, name, order });

export function entryOf(habitId: string, date: LocalDate, { value, target, skipped }: DayEntry): Entry {
  const isSkip = skipped === true;
  if (!isLocalDate(date) || !(target > 0) || !(isSkip ? value === 0 : value > 0)) throw new Error('A day in the online backup cannot be read.');
  return isSkip ? { habitId, date, value, target, skipped } : { habitId, date, value, target };
}

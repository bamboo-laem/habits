import type { Category } from './category';
import type { DayHabits } from './due';
import { isDone, type Habit, type Logs } from './habit';

export const UNCATEGORIZED = 'uncategorized';

export interface Section {
  /** The id of the category, or UNCATEGORIZED. */
  key: string;
  category: Category | null;
  due: Habit[];
  skipped: Habit[];
  done: number;
  /** How many are due. Skipped habits are not counted. */
  total: number;
}

/**
 * A day's habits by category, in the order the categories are given, and the uncategorized ones last. Sections
 * without habits are left out. A single section without a category needs no header.
 */
export function groupByCategory({ date, due, skipped }: DayHabits, categories: readonly Category[], logs: Logs): Section[] {
  const known = new Set(categories.map(({ id }) => id));
  const keyOf = ({ categoryId }: Habit) => (categoryId !== null && known.has(categoryId) ? categoryId : UNCATEGORIZED);

  return [...categories, null].map((category): Section => {
    const key = category?.id ?? UNCATEGORIZED;
    const dueHere = due.filter((habit) => keyOf(habit) === key);
    return {
      key,
      category,
      due: dueHere,
      skipped: skipped.filter((habit) => keyOf(habit) === key),
      done: dueHere.filter(({ id }) => isDone(logs.get(id)?.get(date))).length,
      total: dueHere.length,
    };
  }).filter((section) => section.total + section.skipped.length > 0);
}

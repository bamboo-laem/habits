import type { Category } from '../../domain/category';
import { isSkipped, type Entry, type Habit } from '../../domain/habit';
import type { LocalDate } from '../../domain/localDate';
import { same } from '../../domain/same';
import type { Content, DayEntry } from './ports';

/** The id goes beside the content, and the server leaves out what is null. Otherwise the two would never look the same. */
export const withoutNulls = (content: object): Content => Object.fromEntries(Object.entries(content).filter(([key, value]) => key !== 'id' && value !== null && value !== undefined));

export const contentOfHabit = (habit: Habit): Content => withoutNulls(habit);
export const contentOfCategory = ({ name, order }: Category): Content => ({ kind: 'category', name, order });
export const isCategory = (content: Content) => content.kind === 'category';

/** The only fields that a habit can be without. Another one that is missing here was added by a newer version of the app. */
const CAN_BE_MISSING = ['categoryId'];

/** The fields that differ from what the server holds. A null takes one away. */
export function changedFields(known: Content | undefined, now: Content): Content {
  if (!known) return now;
  const gone = CAN_BE_MISSING.filter((field) => Object.hasOwn(known, field) && !Object.hasOwn(now, field)).map((field) => [field, null]);
  const changed = Object.entries(now).filter(([field, value]) => !same(value, known[field]));
  return Object.fromEntries([...changed, ...gone]) as Content;
}

/** What the server holds, with what was changed here since `base` on top. */
export function mergeContent(base: Content | undefined, local: Content, remote: Content): Content {
  return withoutNulls({ ...remote, ...changedFields(base ?? remote, local) });
}

export const dayEntryOf = (entry: Entry): DayEntry =>
  isSkipped(entry) ? { value: entry.value, target: entry.target, skipped: true } : { value: entry.value, target: entry.target };

export const sameDay = (a: DayEntry | null | undefined, b: DayEntry | null | undefined) =>
  a?.value === b?.value && a?.target === b?.target && a?.skipped === b?.skipped;

export interface Day {
  habitId: string;
  date: LocalDate;
}
export const dayKey = ({ habitId, date }: Day) => `day/${habitId}/${date}`;

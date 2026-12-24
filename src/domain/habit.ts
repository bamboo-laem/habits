import { weekdayOf, type LocalDate, type Weekday } from './localDate';

export const HABIT_DISPLAYS = ['grid', 'bars', 'line'] as const;
export type HabitDisplay = (typeof HABIT_DISPLAYS)[number];

export type Schedule =
  | { type: 'daily' }
  | { type: 'weekdays'; days: Weekday[] }
  | { type: 'weekly'; times: number };

/** The part of a habit the user chooses. */
export interface HabitDraft {
  name: string;
  icon: string;
  /** Its place in the spectrum, from 0 (red) to 1 (violet). Left out, a new habit is given one and an old one keeps its own. */
  wave?: number;
  /** "check" is done or not. "amount" counts towards a target. */
  kind: 'check' | 'amount';
  unit: string;
  target: number;
  /** How much one tap of the add button logs. */
  step: number;
  schedule: Schedule;
  display: HabitDisplay;
}

export interface Habit extends HabitDraft {
  id: string;
  wave: number;
  createdOn: LocalDate;
  order: number;
  archived: boolean;
}

export interface Entry {
  habitId: string;
  date: LocalDate;
  value: number;
  /** The target on that day, so raising a target later does not undo past days. */
  target: number;
}

/** One habit's entries by day. */
export type HabitLog = ReadonlyMap<LocalDate, Entry>;
/** Logs by habit id. A habit without entries is not in it. */
export type Logs = ReadonlyMap<string, HabitLog>;
export const EMPTY_LOG: HabitLog = new Map();

export const isDone = (entry: Entry | undefined) => entry !== undefined && entry.value >= entry.target;

export const progress = (entry: Entry | undefined) =>
  entry ? Math.min(1, entry.value / entry.target) : 0;

/** For two entries of the same habit and day. */
export const isSameEntry = (a: Entry | null | undefined, b: Entry | null | undefined) =>
  a?.value === b?.value && a?.target === b?.target;

/** Compares dates as text, because working out each day would be the slowest part of a tap. */
export function doneBetween(log: HabitLog, from: LocalDate, to: LocalDate): number {
  let done = 0;
  for (const [date, entry] of log) if (date >= from && date <= to && isDone(entry)) done++;
  return done;
}

/** "N times a week" habits can be done on any day, so every day is due. */
export const isDue = ({ schedule }: Pick<Habit, 'schedule'>, date: LocalDate) =>
  schedule.type !== 'weekdays' || schedule.days.includes(weekdayOf(date));

/** Entries can be backfilled to before the habit was created. */
export function startDate(habit: Habit, log: HabitLog): LocalDate {
  let first = habit.createdOn;
  for (const date of log.keys()) if (date < first) first = date;
  return first;
}

export type DraftErrors = Partial<Record<'name' | 'unit' | 'target' | 'step' | 'schedule', string>>;

export function validateDraft(draft: HabitDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.name.trim()) errors.name = 'Give the habit a name.';
  else if (draft.name.trim().length > 40) errors.name = 'Keep the name to 40 characters.';
  if (draft.kind === 'amount') {
    if (!draft.unit.trim()) errors.unit = 'Say what you are counting, such as pages.';
    if (!(draft.target > 0 && Number.isFinite(draft.target))) errors.target = 'Enter a number above 0.';
    if (!(draft.step > 0 && Number.isFinite(draft.step))) errors.step = 'Enter a number above 0.';
  }
  const { schedule } = draft;
  if (schedule.type === 'weekdays' && schedule.days.length === 0) errors.schedule = 'Pick at least one day.';
  if (schedule.type === 'weekly' && !(Number.isInteger(schedule.times) && schedule.times >= 1 && schedule.times <= 7))
    errors.schedule = 'Pick between 1 and 7 times.';
  return errors;
}

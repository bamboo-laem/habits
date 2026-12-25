import { addDays, weekdayOf, type LocalDate, type Weekday } from './localDate';

export const HABIT_DISPLAYS = ['grid', 'bars', 'line'] as const;
export type HabitDisplay = (typeof HABIT_DISPLAYS)[number];

export type Schedule =
  | { type: 'daily' }
  | { type: 'weekdays'; days: Weekday[] }
  | { type: 'weekly'; times: number };

/** A schedule from before a change, with the last day on which it held. */
export interface PastSchedule {
  schedule: Schedule;
  until: LocalDate;
}

/** The part of a habit the user chooses. */
export interface HabitDraft {
  name: string;
  icon: string;
  /** Its place in the palette, from 0 to 1. Left out, a new habit is given one and an old one keeps its own. */
  wave?: number;
  /** "check" is done or not. "amount" counts towards a target. */
  kind: 'check' | 'amount';
  unit: string;
  target: number;
  /** How much one tap of the add button logs. */
  step: number;
  schedule: Schedule;
  display: HabitDisplay;
  /** Null for none, and so is the id of a category that no longer exists. Left out, it does not change. */
  categoryId?: string | null;
  /** What it follows, such as "After breakfast". Empty for none. Left out, it does not change. */
  cue?: string;
  /** Something not to do. Only the days on which it happened anyway are saved, and avoid.ts makes the others. */
  avoid?: true | undefined;
}

export interface Habit extends HabitDraft {
  id: string;
  wave: number;
  categoryId: string | null;
  cue: string;
  createdOn: LocalDate;
  /** Oldest first. Left out by a habit whose schedule never changed. */
  past?: PastSchedule[] | undefined;
  order: number;
  archived: boolean;
}

export interface Entry {
  habitId: string;
  date: LocalDate;
  value: number;
  /** The target on that day, so raising a target later does not undo past days. */
  target: number;
  /** The day was let off on purpose. Its value is 0, so nothing that only looks at the value can take it for done. */
  skipped?: true;
}

/** One habit's entries by day. */
export type HabitLog = ReadonlyMap<LocalDate, Entry>;
/** Logs by habit id. A habit without entries is not in it. */
export type Logs = ReadonlyMap<string, HabitLog>;
export const EMPTY_LOG: HabitLog = new Map();

export const isDone = (entry: Entry | null | undefined) => !!entry && entry.value >= entry.target;

export const isSkipped = (entry: Entry | null | undefined) => entry?.skipped === true;

export const progress = (entry: Entry | undefined) =>
  entry ? Math.min(1, entry.value / entry.target) : 0;

/** For two entries of the same habit and day. */
export const isSameEntry = (a: Entry | null | undefined, b: Entry | null | undefined) =>
  a?.value === b?.value && a?.target === b?.target && isSkipped(a) === isSkipped(b);

/** Compares dates as text, because working out each day would be the slowest part of a tap. */
function countBetween(log: HabitLog, from: LocalDate, to: LocalDate, counts: (entry: Entry) => boolean): number {
  let count = 0;
  for (const [date, entry] of log) if (date >= from && date <= to && counts(entry)) count++;
  return count;
}
export const doneBetween = (log: HabitLog, from: LocalDate, to: LocalDate) => countBetween(log, from, to, isDone);
export const skippedBetween = (log: HabitLog, from: LocalDate, to: LocalDate) => countBetween(log, from, to, isSkipped);

/**
 * How often an "N times a week" habit is asked for in the week that starts on the given day. Skipping part of
 * the week lowers it by the same share, to the nearest whole number. Zero means the week does not count.
 */
export const weekGoal = (times: number, log: HabitLog, week: LocalDate) =>
  Math.round((times * (7 - skippedBetween(log, week, addDays(week, 6)))) / 7);

/** "N times a week" habits can be done on any day, so every day is due. */
const isDueBy = (schedule: Schedule, date: LocalDate) => schedule.type !== 'weekdays' || schedule.days.includes(weekdayOf(date));

type Scheduled = Pick<Habit, 'schedule' | 'past'>;

/** The schedule that held on a day, so that a change leaves the days before it alone. */
export const scheduleOn = ({ schedule, past }: Scheduled, date: LocalDate) => past?.find(({ until }) => date <= until)?.schedule ?? schedule;

export const isDue = (habit: Scheduled, date: LocalDate) => isDueBy(scheduleOn(habit, date), date);

/** What was done on the day of a change still counts if the schedule that just ended asked for it. */
export const isDueOrWas = (habit: Scheduled, date: LocalDate) =>
  isDue(habit, date) || !!habit.past?.some(({ schedule, until }) => addDays(until, 1) === date && isDueBy(schedule, date));

/** Entries can be backfilled to before the habit was created. A skipped day does not start a habit. */
export function startDate(habit: Habit, log: HabitLog): LocalDate {
  let first = habit.createdOn;
  for (const [date, entry] of log) if (date < first && !isSkipped(entry)) first = date;
  return first;
}

export type DraftErrors = Partial<Record<'name' | 'unit' | 'target' | 'step' | 'schedule' | 'cue', string>>;

export function validateDraft(draft: HabitDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.name.trim()) errors.name = 'Give the habit a name.';
  else if (draft.name.trim().length > 40) errors.name = 'Keep the name to 40 characters.';
  if (draft.kind === 'amount') {
    if (!draft.unit.trim()) errors.unit = 'Say what you are counting, such as pages.';
    if (!(draft.target > 0 && Number.isFinite(draft.target))) errors.target = 'Enter a number above 0.';
    if (!(draft.step > 0 && Number.isFinite(draft.step))) errors.step = 'Enter a number above 0.';
  }
  if (draft.cue && draft.cue.trim().length > 60) errors.cue = 'Keep the cue to 60 characters.';
  const { schedule } = draft;
  if (draft.avoid && (draft.kind !== 'check' || schedule.type === 'weekly')) errors.schedule = 'Something to avoid is avoided every day.';
  if (schedule.type === 'weekdays' && schedule.days.length === 0) errors.schedule = 'Pick at least one day.';
  if (schedule.type === 'weekly' && !(Number.isInteger(schedule.times) && schedule.times >= 1 && schedule.times <= 7))
    errors.schedule = 'Pick between 1 and 7 times.';
  return errors;
}

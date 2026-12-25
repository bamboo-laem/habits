import { z } from 'zod';
import type { Category } from '../domain/category';
import { HABIT_DISPLAYS, type Entry, type Habit } from '../domain/habit';
import { isLocalDate, type Weekday } from '../domain/localDate';
import type { Snapshot } from './ports';
import { COLORS_V1, habitsFromVersion1, type HabitV1 } from './version1';
import { habitsFromVersion2, type HabitV2 } from './version2';
import { BACKUP_VERSION } from './writeBackup';

const date = z.string().refine(isLocalDate);
const positive = z.number().positive();
const weekday = z.number().int().min(0).max(6).transform((n) => n as Weekday);

const schedule = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily') }),
  z.object({ type: z.literal('weekdays'), days: z.array(weekday).min(1) }),
  z.object({ type: z.literal('weekly'), times: z.number().int().min(1).max(7) }),
]);
const shared = {
  id: z.string().min(1),
  name: z.string().min(1),
  icon: z.string(),
  kind: z.enum(['check', 'amount']),
  unit: z.string(),
  target: positive,
  step: positive,
  schedule,
  display: z.enum(HABIT_DISPLAYS),
  createdOn: date,
  order: z.number(),
  archived: z.boolean(),
};
const habitV2 = z.object({ ...shared, wave: z.number().min(0).max(1) }) satisfies z.ZodType<HabitV2>;
const habitV3 = habitV2.extend({ categoryId: z.string().nullable(), cue: z.string() });
const habitV4 = habitV3.extend({ avoid: z.literal(true).optional() });
const habit = habitV4.extend({ past: z.array(z.object({ schedule, until: date })).optional() }) satisfies z.ZodType<Habit>;
const habitV1 = z.object({ ...shared, color: z.enum(COLORS_V1) }) satisfies z.ZodType<HabitV1>;

const category = z.object({ id: z.string().min(1), name: z.string().min(1), order: z.number() }) satisfies z.ZodType<Category>;

const logged = z.object({ habitId: z.string(), date, value: positive, target: positive });
const entry = z.union([
  logged.extend({ skipped: z.undefined().optional() }),
  logged.extend({ value: z.literal(0), skipped: z.literal(true) }),
]) satisfies z.ZodType<Entry>;

function read<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error('This was made by a newer version of the app. Update the app, then try again.');
  return result.data;
}
/** For what comes from the online backup. */
export const readHabit = (value: unknown): Habit => read(habit, value);
export const readCategory = (value: unknown): Category => read(category, value);

const file = { app: z.literal('habit-tracker'), exportedAt: z.string() };
const backup = z.discriminatedUnion('version', [
  z.object({ ...file, version: z.literal(1), habits: z.array(habitV1), entries: z.array(logged) }),
  z.object({ ...file, version: z.literal(2), habits: z.array(habitV2), entries: z.array(logged) }),
  z.object({ ...file, version: z.literal(3), habits: z.array(habitV3), entries: z.array(entry), categories: z.array(category) }),
  z.object({ ...file, version: z.literal(4), habits: z.array(habitV4), entries: z.array(entry), categories: z.array(category) }),
  z.object({ ...file, version: z.literal(BACKUP_VERSION), habits: z.array(habit), entries: z.array(entry), categories: z.array(category) }),
]);

type BackupFile = z.infer<typeof backup>;

function toSnapshot(data: BackupFile): Snapshot {
  // Versions 4 and 5 only added what a habit can have. The ones before need no change.
  if (data.version >= 3 && 'categories' in data) return { habits: data.habits, entries: data.entries, categories: data.categories };
  const habits = data.version === 1 ? habitsFromVersion1(data.habits) : data.habits;
  return { habits: habitsFromVersion2(habits), entries: data.entries, categories: [] };
}

const hasRepeats = (keys: string[]) => new Set(keys).size !== keys.length;

/** Throws an error with a message fit to show the user. Nothing is saved here. */
export function readBackup(text: string): Snapshot {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('That file is not a habit backup.');
  }
  const result = backup.safeParse(json);
  if (!result.success) {
    const where = result.error.issues[0]?.path.join('.');
    throw new Error(where ? `That backup is damaged or not from this app (problem at “${where}”).` : 'That file is not a habit backup.');
  }
  const snapshot = toSnapshot(result.data);
  const { habits, entries, categories } = snapshot;
  const ids = new Set(habits.map((h) => h.id));
  if (hasRepeats(habits.map((h) => h.id)) || hasRepeats(entries.map((e) => `${e.date} ${e.habitId}`)) || entries.some((e) => !ids.has(e.habitId)))
    throw new Error('That backup is damaged: its history does not match its habits.');
  if (hasRepeats(categories.map((c) => c.id))) throw new Error('That backup is damaged: it has a category twice.');
  return snapshot;
}

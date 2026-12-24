import { z } from 'zod';
import { HABIT_DISPLAYS, type Habit } from '../domain/habit';
import { isLocalDate, type Weekday } from '../domain/localDate';
import type { Snapshot } from './ports';
import { COLORS_V1, habitsFromVersion1, type HabitV1 } from './version1';
import { BACKUP_VERSION } from './writeBackup';

const date = z.string().refine(isLocalDate);
const positive = z.number().positive();
const weekday = z.number().int().min(0).max(6).transform((n) => n as Weekday);

const shared = {
  id: z.string().min(1),
  name: z.string().min(1),
  icon: z.string(),
  kind: z.enum(['check', 'amount']),
  unit: z.string(),
  target: positive,
  step: positive,
  schedule: z.discriminatedUnion('type', [
    z.object({ type: z.literal('daily') }),
    z.object({ type: z.literal('weekdays'), days: z.array(weekday).min(1) }),
    z.object({ type: z.literal('weekly'), times: z.number().int().min(1).max(7) }),
  ]),
  display: z.enum(HABIT_DISPLAYS),
  createdOn: date,
  order: z.number(),
  archived: z.boolean(),
};
const habit = z.object({ ...shared, wave: z.number().min(0).max(1) }) satisfies z.ZodType<Habit>;
const habitV1 = z.object({ ...shared, color: z.enum(COLORS_V1) }) satisfies z.ZodType<HabitV1>;

const entry = z.object({ habitId: z.string(), date, value: positive, target: positive });

const file = { app: z.literal('habit-tracker'), exportedAt: z.string(), entries: z.array(entry) };
const backup = z.discriminatedUnion('version', [
  z.object({ ...file, version: z.literal(1), habits: z.array(habitV1) }),
  z.object({ ...file, version: z.literal(BACKUP_VERSION), habits: z.array(habit) }),
]);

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
  const { data } = result;
  const { entries } = data;
  const habits = data.version === 1 ? habitsFromVersion1(data.habits) : data.habits;
  const ids = new Set(habits.map((h) => h.id));
  const days = new Set(entries.map((e) => `${e.date} ${e.habitId}`));
  if (ids.size !== habits.length || days.size !== entries.length || entries.some((e) => !ids.has(e.habitId)))
    throw new Error('That backup is damaged: its history does not match its habits.');
  return { habits, entries };
}

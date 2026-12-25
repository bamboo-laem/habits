import Dexie from 'dexie';
import { CategoryService } from '../src/application/categoryService';
import { HabitService } from '../src/application/habitService';
import { SafetyService } from '../src/application/safetyService';
import type { HabitRepository, Watch } from '../src/application/ports';
import { DexieHabitRepository } from '../src/data/dexieHabitRepository';
import { DexieSafetyCopies } from '../src/data/dexieSafetyCopies';
import type { Entry, Habit } from '../src/domain/habit';
import { localDate, type LocalDate } from '../src/domain/localDate';

export const d = localDate;

export const habit = (change: Partial<Habit> = {}): Habit => ({
  id: 'h1', name: 'Gym', icon: 'dumbbell', wave: 0.5, kind: 'check', unit: '', target: 1, step: 1,
  schedule: { type: 'daily' }, display: 'grid', createdOn: d('2026-12-01'), order: 0, archived: false, categoryId: null, cue: '', ...change,
});

export const skipped = (date: string, habitId = 'h1'): Entry => ({ habitId, date: d(date), value: 0, target: 1, skipped: true });
/** A log with some days skipped. */
export const withSkips = (log: Map<LocalDate, Entry>, ...days: string[]) => {
  for (const day of days) log.set(d(day), skipped(day));
  return log;
};

export const logOf = (...days: string[]): Map<LocalDate, Entry> =>
  new Map(days.map((day) => [d(day), { habitId: 'h1', date: d(day), value: 1, target: 1 }]));

/** The app's classes on databases of their own. Pass a name to open existing ones. */
export function openApp(name: string = crypto.randomUUID(), now?: () => Date) {
  const copies = new DexieSafetyCopies(`${name}-copies`);
  const repo = new DexieHabitRepository(copies, name);
  const safety = new SafetyService(repo, copies, now);
  const service = new HabitService(repo, safety, () => crypto.randomUUID());
  const categoryService = new CategoryService(repo, () => crypto.randomUUID());
  /** The repository's own connection, for breaking it. */
  const { db } = repo as unknown as { db: Dexie };
  return { copies, repo, safety, service, categoryService, db };
}

/** Adds to an amount, reading and writing in one go. Resolves to what undoDay needs. */
export const addStep = async (repo: HabitRepository, { id, step, target }: Habit, date: LocalDate) => ({
  habitId: id, date, entry: await repo.updateEntry(id, date, (current) => ({ habitId: id, date, value: (current?.value ?? 0) + step, target })),
});

export const firstOf = <T>(watch: Watch<T>) => new Promise<T>((resolve, reject) => {
  const stop = watch((data) => { stop(); resolve(data); }, reject);
});

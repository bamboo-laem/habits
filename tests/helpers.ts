import Dexie from 'dexie';
import { HabitService } from '../src/application/habitService';
import { SafetyService } from '../src/application/safetyService';
import type { Watch } from '../src/application/ports';
import { DexieHabitRepository } from '../src/data/dexieHabitRepository';
import { DexieSafetyCopies } from '../src/data/dexieSafetyCopies';
import type { Entry, Habit } from '../src/domain/habit';
import { localDate, type LocalDate } from '../src/domain/localDate';

export const d = localDate;

export const habit = (change: Partial<Habit> = {}): Habit => ({
  id: 'h1', name: 'Gym', icon: 'dumbbell', wave: 0.5, kind: 'check', unit: '', target: 1, step: 1,
  schedule: { type: 'daily' }, display: 'grid', createdOn: d('2026-12-01'), order: 0, archived: false, ...change,
});

export const logOf = (...days: string[]): Map<LocalDate, Entry> =>
  new Map(days.map((day) => [d(day), { habitId: 'h1', date: d(day), value: 1, target: 1 }]));

/** The app's classes on databases of their own. Pass a name to open existing ones. */
export function openApp(name: string = crypto.randomUUID(), now?: () => Date) {
  const copies = new DexieSafetyCopies(`${name}-copies`);
  const repo = new DexieHabitRepository(copies, name);
  const safety = new SafetyService(repo, copies, now);
  const service = new HabitService(repo, safety, () => crypto.randomUUID());
  /** The repository's own connection, for breaking it. */
  const { db } = repo as unknown as { db: Dexie };
  return { copies, repo, safety, service, db };
}

export const firstOf = <T>(watch: Watch<T>) => new Promise<T>((resolve, reject) => {
  const stop = watch((data) => { stop(); resolve(data); }, reject);
});

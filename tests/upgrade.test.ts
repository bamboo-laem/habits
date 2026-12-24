import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { expect, test, vi } from 'vitest';
import { readBackup } from '../src/application/backup';
import { COLORS_V1, habitsFromVersion1 } from '../src/application/version1';
import { DexieHabitRepository } from '../src/data/dexieHabitRepository';
import type { Entry } from '../src/domain/habit';
import { addDays } from '../src/domain/localDate';
import { d, firstOf, habit, openApp } from './helpers';

function habitV1(i: number, color: string) {
  const { id, name, icon, kind, unit, target, step, schedule, display, createdOn, order, archived } = habit({ id: `h${i}`, order: i });
  return { id, name, icon, color, kind, unit, target, step, schedule, display, createdOn, order, archived };
}
type RowV1 = ReturnType<typeof habitV1>;

/** Every color, then red and pink once more. */
const habits = [...COLORS_V1, 'red', 'pink'].map((color, i) => habitV1(i, color));
const entriesFor = (rows: RowV1[], days: number) => rows.flatMap(({ id }) =>
  Array.from({ length: days }, (_, i): Entry => ({ habitId: id, date: addDays(d('2016-01-01'), i), value: 1, target: 1 })));

function version1(name: string) {
  const db = new Dexie(name);
  db.version(1).stores({ habits: 'id', entries: '[habitId+date], date' });
  return db;
}

async function savedByVersion1(rows: RowV1[], entries: Entry[]) {
  const name = crypto.randomUUID();
  const db = version1(name);
  await db.table('habits').bulkAdd(rows);
  await db.table('entries').bulkAdd(entries);
  db.close();
  return name;
}

test('the upgrade keeps every entry and gives every habit its own place', async () => {
  const entries = entriesFor(habits, 3);
  const { repo, copies } = openApp(await savedByVersion1(habits, entries));
  const after = await repo.readAll();
  expect(after.entries).toHaveLength(entries.length);
  expect(after.entries).toEqual(expect.arrayContaining(entries));
  expect(after.habits.map((h) => ({ ...h, wave: 0 }))).toEqual(habits.map((h) => ({ ...habit({ id: h.id, order: h.order }), wave: 0 })));
  expect(new Set(after.habits.map((h) => h.wave)).size).toBe(habits.length);
  expect(after.habits[0]!.wave).toBe(0);
  expect(await copies.list()).toMatchObject([{ reason: 'upgrade', habits: habits.length, entries: entries.length }]);
});

test('a version 1 file and the copy made before the upgrade give the same habits as the upgrade', async () => {
  const entries = entriesFor(habits, 2);
  const { repo, copies } = openApp(await savedByVersion1(habits, entries));
  const upgraded = await repo.readAll();
  const text = await copies.readText((await copies.list())[0]!.id);
  expect(JSON.parse(text)).toMatchObject({ version: 1, habits: expect.arrayContaining(habits) as unknown });
  expect(readBackup(text)).toEqual(upgraded);
  expect(readBackup(JSON.stringify({ app: 'habit-tracker', version: 1, exportedAt: '', habits, entries })).habits).toEqual(upgraded.habits);
});

test('habits of one color stay in their stretch of the spectrum', () => {
  const reds = habitsFromVersion1(Array.from({ length: 20 }, (_, i) => ({ ...habitV1(i, 'red'), color: 'red' as const })));
  const waves = reds.map((h) => h.wave);
  expect(new Set(waves).size).toBe(20);
  expect(Math.max(...waves)).toBeLessThan(0.14);
});

test('an upgrade that throws leaves the version 1 data as it was, and says so', async () => {
  const rows = [habits[0]!, habitV1(1, 'plaid')];
  const entries = entriesFor(rows, 3);
  const name = await savedByVersion1(rows, entries);
  await expect(firstOf(openApp(name).repo.watchHabits)).rejects.toThrow();

  const old = version1(name);
  expect(await old.table('habits').toArray()).toEqual(rows);
  expect(await old.table('entries').toArray()).toEqual(entries);
  expect(old.verno).toBe(1);
});

test('without a safety copy there is no upgrade', async () => {
  const name = await savedByVersion1(habits, entriesFor(habits, 1));
  const { copies } = openApp(name);
  vi.spyOn(copies, 'save').mockRejectedValue(new Error('Disk full'));
  await expect(new DexieHabitRepository(copies, name).readAll()).rejects.toThrow('Disk full');
  const old = version1(name);
  expect(await old.table('habits').toArray()).toEqual(expect.arrayContaining(habits));
});

test('60,000 entries survive the upgrade', { timeout: 60_000 }, async () => {
  const rows = habits.slice(0, 12);
  const { repo, copies } = openApp(await savedByVersion1(rows, entriesFor(rows, 5000)));
  expect((await repo.readAll()).entries).toHaveLength(60_000);
  expect((await copies.list())[0]!.entries).toBe(60_000);
});

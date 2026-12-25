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

function habitV2(i: number, wave: number) {
  const { id, name, icon, kind, unit, target, step, schedule, display, createdOn, order, archived } = habitV1(i, 'red');
  return { id, name, icon, wave, kind, unit, target, step, schedule, display, createdOn, order, archived };
}

/** Every color, then red and pink once more. */
const habits = [...COLORS_V1, 'red', 'pink'].map((color, i) => habitV1(i, color));
const entriesFor = (rows: { id: string }[], days: number) => rows.flatMap(({ id }) =>
  Array.from({ length: days }, (_, i): Entry => ({ habitId: id, date: addDays(d('2016-01-01'), i), value: 1, target: 1 })));

/** The database as released, without the code that came after it. Version 2 changed rows and not tables. */
function released(name: string, version: 1 | 2) {
  const db = new Dexie(name);
  db.version(version).stores({ habits: 'id', entries: '[habitId+date], date' });
  return db;
}

async function savedByVersion(version: 1 | 2, rows: object[], entries: Entry[]) {
  const name = crypto.randomUUID();
  const db = released(name, version);
  await db.table('habits').bulkAdd(rows);
  await db.table('entries').bulkAdd(entries);
  db.close();
  return name;
}

test('the upgrade keeps every entry and gives every habit its own place', async () => {
  const entries = entriesFor(habits, 3);
  const { repo, copies } = openApp(await savedByVersion(1, habits, entries));
  const after = await repo.readAll();
  expect(after.entries).toHaveLength(entries.length);
  expect(after.entries).toEqual(expect.arrayContaining(entries));
  expect(after.habits.map((h) => ({ ...h, wave: 0 }))).toEqual(habits.map((h) => ({ ...habit({ id: h.id, order: h.order }), wave: 0 })));
  expect(new Set(after.habits.map((h) => h.wave)).size).toBe(habits.length);
  expect(after.habits[0]!.wave).toBe(0);
  expect(await copies.list()).toMatchObject([{ reason: 'upgrade', habits: habits.length, entries: entries.length }]);
});

test('version 2 rows come through exactly, with room for a category and a cue', async () => {
  const rows = [habitV2(0, 0.123456789), habitV2(1, 1), habitV2(2, 0)];
  const entries = entriesFor(rows, 400);
  const { repo, copies } = openApp(await savedByVersion(2, rows, entries));
  expect(await repo.readAll()).toEqual({ habits: rows.map((row) => ({ ...row, categoryId: null, cue: '' })), entries, categories: [] });

  const [copy] = await copies.list();
  expect(copy).toMatchObject({ reason: 'upgrade', habits: 3, entries: 1200 });
  const text = await copies.readText(copy!.id);
  expect(JSON.parse(text)).toMatchObject({ version: 2, habits: rows, entries });
  expect(readBackup(text)).toEqual(await repo.readAll());
});

test.each([3, 4])('version %d rows come through exactly, with a copy from before the upgrade', async (version) => {
  const name = crypto.randomUUID();
  const old = new Dexie(name);
  old.version(version).stores({ habits: 'id', entries: '[habitId+date], date', categories: 'id' });
  const rows = [habit({ id: 'a', categoryId: 'c', cue: 'After lunch' }), habit({ id: 'b', order: 1, archived: true, ...(version === 4 && { avoid: true as const }) })];
  const entries = [...entriesFor(rows, 300), { habitId: 'a', date: d('2020-01-01'), value: 0, target: 1, skipped: true as const }];
  const categories = [{ id: 'c', name: 'Work', order: 0 }];
  await old.table('habits').bulkAdd(rows);
  await old.table('entries').bulkAdd(entries);
  await old.table('categories').bulkAdd(categories);
  old.close();

  const { repo, copies } = openApp(name);
  const after = await repo.readAll();
  expect(after).toMatchObject({ habits: rows, categories });
  expect(after.entries).toHaveLength(601);
  expect(after.entries).toEqual(expect.arrayContaining(entries));
  const [copy] = await copies.list();
  expect(copy).toMatchObject({ reason: 'upgrade', habits: 2, entries: 601 });
  const text = await copies.readText(copy!.id);
  expect(JSON.parse(text)).toMatchObject({ version });
  expect(readBackup(text)).toEqual(after);
});

test('a version 2 upgrade that fails midway leaves the data as it was', async () => {
  const rows = [habitV2(0, 0.2), habitV2(1, 0.7)];
  const entries = entriesFor(rows, 3);
  const name = await savedByVersion(2, rows, entries);
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new Error('Disk full'); });
  await expect(openApp(name).repo.readAll()).rejects.toThrow('Disk full');
  expect(put).toHaveBeenCalled();
  put.mockRestore();

  const old = released(name, 2);
  expect(await old.table('habits').toArray()).toEqual(rows);
  expect(await old.table('entries').toArray()).toEqual(entries);
  expect((await indexedDB.databases()).find((database) => database.name === name)!.version).toBe(20);
  old.close();
  expect((await openApp(name).repo.readAll()).entries).toEqual(entries);
});

test('a version 1 file and the copy made before the upgrade give the same habits as the upgrade', async () => {
  const entries = entriesFor(habits, 2);
  const { repo, copies } = openApp(await savedByVersion(1, habits, entries));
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
  const name = await savedByVersion(1, rows, entries);
  await expect(firstOf(openApp(name).repo.watchHabits)).rejects.toThrow();

  const old = released(name, 1);
  expect(await old.table('habits').toArray()).toEqual(rows);
  expect(await old.table('entries').toArray()).toEqual(entries);
  expect(old.verno).toBe(1);
});

test('without a safety copy there is no upgrade', async () => {
  const name = await savedByVersion(1, habits, entriesFor(habits, 1));
  const { copies } = openApp(name);
  vi.spyOn(copies, 'save').mockRejectedValue(new Error('Disk full'));
  await expect(new DexieHabitRepository(copies, name).readAll()).rejects.toThrow('Disk full');
  const old = released(name, 1);
  expect(await old.table('habits').toArray()).toEqual(expect.arrayContaining(habits));
});

test('60,000 entries survive the upgrade', { timeout: 60_000 }, async () => {
  const rows = habits.slice(0, 12);
  const { repo, copies } = openApp(await savedByVersion(1, rows, entriesFor(rows, 5000)));
  expect((await repo.readAll()).entries).toHaveLength(60_000);
  expect((await copies.list())[0]!.entries).toBe(60_000);
});

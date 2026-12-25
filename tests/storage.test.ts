import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { readBackup } from '../src/application/backup';
import type { CategoryService } from '../src/application/categoryService';
import type { HabitService } from '../src/application/habitService';
import { writeBackup } from '../src/application/writeBackup';
import type { DexieHabitRepository } from '../src/data/dexieHabitRepository';
import type { Entry } from '../src/domain/habit';
import { addStep, d, firstOf, habit, openApp } from './helpers';

const today = d('2026-12-24');
let repo: DexieHabitRepository;
let service: HabitService;
let categoryService: CategoryService;
beforeEach(() => {
  ({ repo, service, categoryService } = openApp());
});

async function add(change = {}) {
  const [id] = await service.create([habit(change)], today);
  return (await repo.readAll()).habits.find((h) => h.id === id)!;
}

test('new habits go to the end', async () => {
  await service.create([habit({ name: 'A' }), habit({ name: 'B' })], today);
  await add({ name: ' C ' });
  expect((await repo.readAll()).habits.map((h) => h.name)).toEqual(['A', 'B', 'C']);
});
test('toggling twice leaves the day empty', async () => {
  const h = await add();
  await service.toggle(h, today);
  expect((await repo.readAll()).entries).toHaveLength(1);
  await service.toggle(h, today);
  expect((await repo.readAll()).entries).toHaveLength(0);
});
test('finishing reaches the goal of that day, and never takes away', async () => {
  const h = await add({ kind: 'amount', unit: 'minutes', target: 60, step: 5 });
  await service.setAmount(h, today, 35);
  const before = await service.finish({ ...h, target: 90 }, today);
  expect((await repo.readAll()).entries[0]).toMatchObject({ value: 60, target: 60 });
  await service.undoDay(before);
  expect((await repo.readAll()).entries[0]!.value).toBe(35);
  await service.setAmount(h, today, 75);
  await service.finish(h, today);
  expect((await repo.readAll()).entries[0]!.value).toBe(75);
});
test('additions at the same moment all count', async () => {
  const h = await add({ kind: 'amount', unit: 'litres', target: 2, step: 0.1 });
  await Promise.all([addStep(repo, h, today), addStep(repo, h, today), addStep(repo, h, today)]);
  expect((await repo.readAll()).entries[0]!.value).toBeCloseTo(0.3);
});
test('editing cannot change the kind', async () => {
  const h = await add();
  await service.edit(h, { ...h, name: 'Lift', kind: 'amount', unit: 'kg' }, today);
  expect((await repo.readAll()).habits[0]).toMatchObject({ name: 'Lift', kind: 'check' });
});
test('deleting removes only that habit and its history', async () => {
  const [a, b] = [await add(), await add()];
  await service.toggle(a, today);
  await service.toggle(b, today);
  await service.delete(a);
  const left = await repo.readAll();
  expect(left.habits.map((h) => h.id)).toEqual([b.id]);
  expect(left.entries.map((e) => e.habitId)).toEqual([b.id]);
});
test('logging one habit does not reload another', async () => {
  const [a, b] = [await add(), await add()];
  const seenA: Entry[][] = [];
  const seenB: Entry[][] = [];
  const fail = (e: unknown) => { throw e; };
  const stops = [repo.watchLog(a.id, null)((e) => seenA.push(e), fail), repo.watchLog(b.id, null)((e) => seenB.push(e), fail)];
  await expect.poll(() => seenA.length + seenB.length).toBe(2);
  await service.toggle(a, today);
  await expect.poll(() => seenA.at(-1)?.length).toBe(1);
  expect(seenB).toHaveLength(1);
  stops.forEach((stop) => stop());
});
test('a log can start from a given day', async () => {
  const h = await add();
  for (const day of ['2026-12-01', '2026-12-10', '2026-12-24']) await service.toggle(h, d(day));
  const entries = await firstOf(repo.watchLog(h.id, d('2026-12-10')));
  expect(entries.map((e) => e.date)).toEqual(['2026-12-10', '2026-12-24']);
});
test('a backup restores everything', async () => {
  const categoryId = await categoryService.create('Morning');
  const h = await add({ schedule: { type: 'weekdays', days: [1, 5] }, categoryId, cue: 'After breakfast' });
  await service.toggle(h, today);
  await service.setSkipped(h, d('2026-12-23'), true);
  const before = await repo.readAll();
  const text = writeBackup(before, new Date());
  await repo.replaceAll({ habits: [], entries: [], categories: [] });
  await repo.replaceAll(readBackup(text));
  expect(await repo.readAll()).toEqual(before);
});
test('bad backups are refused', () => {
  expect(() => readBackup('hello')).toThrow('not a habit backup');
  expect(() => readBackup('{"app":"other"}')).toThrow();
  const entry = { habitId: 'h1', date: today, value: 1, target: 1 };
  const file = (change: object) =>
    JSON.stringify({ app: 'habit-tracker', version: 3, exportedAt: '', habits: [habit()], entries: [entry], categories: [], ...change });
  expect(readBackup(file({})).entries).toEqual([entry]);
  expect(() => readBackup(file({ habits: [] }))).toThrow('does not match');
  expect(() => readBackup(file({ entries: [entry, entry] }))).toThrow('does not match');
  expect(() => readBackup(file({ habits: [habit({ wave: 1.2 })] }))).toThrow('habits.0.wave');
  expect(() => readBackup(file({ categories: undefined }))).toThrow('categories');
  const category = { id: 'c1', name: 'Morning', order: 0 };
  expect(() => readBackup(file({ categories: [category, category] }))).toThrow('category twice');
  expect(() => readBackup(file({ entries: [{ ...entry, skipped: true }] }))).toThrow('entries.0');
  expect(() => readBackup(file({ entries: [{ ...entry, value: 0 }] }))).toThrow('entries.0');
  expect(() => readBackup(file({ version: 6 }))).toThrow('version');
});
test('every backup the app writes can be read again', () => {
  const orphan = { habitId: 'gone', date: today, value: 1, target: 1 };
  const nothing = { habitId: 'h1', date: today, value: 0, target: 1 };
  expect(readBackup(writeBackup({ habits: [habit()], entries: [orphan, nothing], categories: [] }, new Date())).entries).toEqual([]);
});
test('an amount that rounds to nothing clears the day', async () => {
  const h = await add({ kind: 'amount', unit: 'litres', target: 2, step: 0.001 });
  await addStep(repo, h, today);
  await service.setAmount(h, today, 0.004);
  expect((await repo.readAll()).entries).toEqual([]);
});
test('habits made together or at the same moment all get their own place', async () => {
  const draft = { ...habit(), wave: undefined };
  await Promise.all([service.create([draft, draft, draft], today), service.create([draft], today)]);
  const { habits } = await repo.readAll();
  expect(new Set(habits.map((h) => h.wave)).size).toBe(4);
  expect(habits.map((h) => h.order)).toEqual([0, 1, 2, 3]);
});
test('a habit keeps its place unless the user moves it', async () => {
  const h = await add({ wave: 0.3 });
  await service.edit(h, { ...h, name: 'Lift', wave: undefined }, today);
  expect((await repo.readAll()).habits[0]).toMatchObject({ name: 'Lift', wave: 0.3 });
  await service.edit(h, { ...h, wave: 0.7 }, today);
  expect((await repo.readAll()).habits[0]!.wave).toBe(0.7);
  await expect(service.edit(h, { ...h, wave: 2 }, today)).rejects.toThrow('not valid');
});
test('an archived habit keeps its place', async () => {
  const first = await add({ wave: undefined });
  await service.setArchived(first, true);
  expect((await add({ wave: undefined })).wave).not.toBe(first.wave);
});
test('undo brings a deleted habit back with all its entries', async () => {
  const [a, b] = [await add(), await add()];
  for (const day of ['2026-12-01', '2026-12-24']) await service.toggle(a, d(day));
  await service.toggle(b, today);
  const before = await repo.readAll();
  const removed = await service.delete(a);
  expect((await repo.readAll()).entries).toHaveLength(1);
  await service.undoDelete(removed);
  await service.undoDelete(removed);
  expect(await repo.readAll()).toEqual(before);
});
test('a cue is trimmed, and stays when an edit leaves it out', async () => {
  const h = await add({ cue: ' After breakfast ', categoryId: 'c1' });
  expect(h).toMatchObject({ cue: 'After breakfast', categoryId: 'c1' });
  await service.edit(h, { ...h, cue: undefined, categoryId: undefined }, today);
  expect((await repo.readAll()).habits[0]).toMatchObject({ cue: 'After breakfast', categoryId: 'c1' });
  await service.edit(h, { ...h, cue: '', categoryId: null }, today);
  expect((await repo.readAll()).habits[0]).toMatchObject({ cue: '', categoryId: null });
  await expect(service.edit(h, { ...h, cue: 'x'.repeat(61) }, today)).rejects.toThrow('not valid');
});

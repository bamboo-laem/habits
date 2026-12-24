import 'fake-indexeddb/auto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { readBackup } from '../src/application/backup';
import { isSafeId } from '../src/application/safeId';
import type { Entry, Habit } from '../src/domain/habit';
import { addDays, localDate } from '../src/domain/localDate';
import { d, habit } from './helpers';
import { newPhone as openPhone, type Phone } from './onlinePhone';
import { hasServer, openServer, type TestServer } from './onlineServer';

let online: TestServer;
let people = 0;

const newPhone = (name?: string) => openPhone(online, name);
const newEmail = () => `person${++people}@example.com`;
const add = (phone: Phone, ...habits: Habit[]) => phone.repo.addHabits(() => habits);

/** Two phones of one person, both with Gym and one logged day. */
async function twoPhones() {
  const email = newEmail();
  const a = newPhone();
  await add(a, habit());
  await a.log('h1', '2026-12-20', 5, { target: 10 });
  await a.signIn(email);
  await a.sync();
  const b = newPhone();
  expect(await b.signIn(email)).toEqual({ isNew: false });
  await b.sync();
  expect(await b.contents()).toEqual(await a.contents());
  return [a, b, email] as const;
}
const settle = async (...phones: Phone[]) => { for (const phone of [...phones, ...phones]) await phone.sync(); };

describe.skipIf(!hasServer)('online backup, against the real server', () => {
  beforeAll(async () => { online = await openServer(); }, 30_000);
  afterAll(() => online.close());

  test('everything comes back on a new phone: skips, categories, cues and archived habits', async () => {
    const a = newPhone();
    const id = await a.categoryService.create('Morning');
    await add(a, habit({ categoryId: id, cue: 'After breakfast' }), habit({ id: 'h2', name: 'Read', kind: 'amount', unit: 'pages', target: 20, archived: true, order: 1 }));
    await a.log('h1', '2026-12-20', 1);
    await a.service.setSkipped(habit(), d('2026-12-21'), true);
    await a.log('h2', '2024-02-29', 12.5, { target: 20 });
    const email = newEmail();
    expect(await a.signIn(email)).toEqual({ isNew: true });
    await a.sync();
    const b = newPhone();
    await b.signIn(email);
    await b.sync();
    expect(await b.contents()).toEqual(await a.contents());
    expect((await b.contents()).entries).toHaveLength(3);
  });

  test('changes made on both phones are merged, field by field', async () => {
    const [a, b] = await twoPhones();
    const [mine] = (await a.contents()).habits;
    await a.save({ ...mine!, name: 'Lift' });
    await a.log('h1', '2026-12-21', 1);
    await b.save({ ...mine!, icon: 'book', cue: 'After work' });
    await b.log('h1', '2026-12-22', 1);
    await settle(b, a);
    await settle(b, a);
    expect(await a.contents()).toEqual(await b.contents());
    expect((await a.contents()).habits[0]).toMatchObject({ name: 'Lift', icon: 'book', cue: 'After work' });
    expect((await a.contents()).entries.map(({ date }) => date)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
  });

  test('a day cleared here is cleared there, and the larger of two amounts wins', async () => {
    const [a, b] = await twoPhones();
    await a.log('h1', '2026-12-20', null);
    await settle(a, b);
    expect((await b.contents()).entries).toEqual([]);
    await a.log('h1', '2026-12-23', 3, { target: 10 });
    await b.log('h1', '2026-12-23', 7, { target: 10 });
    await settle(a, b);
    for (const phone of [a, b]) expect((await phone.contents()).entries.map(({ value }) => value)).toEqual([7]);
  });

  test('a deleted habit goes from both, after a safety copy, and undo brings it back with its days', async () => {
    const [a, b] = await twoPhones();
    const before = await a.contents();
    const removed = await a.service.delete(habit());
    await settle(a, b);
    expect((await b.contents()).habits).toEqual([]);
    const [copy] = await b.copies.list();
    expect(copy).toMatchObject({ reason: 'delete', habits: 1, entries: 1 });
    await a.service.undoDelete(removed);
    await settle(a, b);
    expect(await a.contents()).toEqual(before);
    expect(await b.contents()).toEqual(before);
  });

  test('a deletion that is undone before it travels changes nothing', async () => {
    const [a, b] = await twoPhones();
    const before = await a.contents();
    await a.service.undoDelete(await a.service.delete(habit()));
    await settle(a, b);
    expect(await b.contents()).toEqual(before);
  });

  test('a phone that lost its habits gets them back, and never deletes the backup', async () => {
    const [a, b] = await twoPhones();
    const before = await a.contents();
    a.stop();
    await Promise.all(a.db.tables.map((table) => table.clear()));
    const again = newPhone(a.name);
    await again.store.readState();
    await new Promise((resolve) => setTimeout(resolve, 20));
    await again.sync();
    expect(await again.contents()).toEqual(before);
    await b.sync();
    expect(await b.contents()).toEqual(before);
  });

  test('a phone that lost its notes about the backup joins again without doubling anything', async () => {
    const [a, b, email] = await twoPhones();
    const before = await a.contents();
    await a.store.clear();
    await a.signIn(email);
    await settle(a, b);
    expect(await a.contents()).toEqual(before);
    expect(await b.contents()).toEqual(before);
  });

  test('a new phone with habits of its own adds them', async () => {
    const [a, , email] = await twoPhones();
    const c = newPhone();
    await add(c, habit({ id: 'c1', name: 'Swim' }));
    await c.log('c1', '2026-12-24', 1);
    await c.signIn(email);
    await settle(c, a);
    expect((await a.contents()).habits.map(({ name }) => name).sort()).toEqual(['Gym', 'Swim']);
    expect(await a.contents()).toEqual(await c.contents());
  });

  test('a lost answer is sent again, and a tap meanwhile is not lost', async () => {
    const [a, b] = await twoPhones();
    await a.log('h1', '2026-12-24', 1);
    online.network.fails = (path) => (path.endsWith('/push') ? 'after' : null);
    await a.backup.run();
    online.network.fails = null;
    expect(a.backup.getStatus()).toMatchObject({ sync: 'failed' });
    await a.log('h1', '2026-12-24', null);
    await a.log('h1', '2026-12-25', 1);
    await settle(a, b);
    expect((await b.contents()).entries.map(({ date }) => date)).toEqual(['2026-12-20', '2026-12-25']);
    expect(await a.contents()).toEqual(await b.contents());
  });

  test('without a network the app goes on, and says so', async () => {
    const [a] = await twoPhones();
    online.network.fails = () => 'before';
    await a.log('h1', '2026-12-24', 1);
    await a.backup.run();
    online.network.fails = null;
    expect(a.backup.getStatus()).toMatchObject({ sync: 'failed', problem: expect.stringContaining('safe on this phone') as string });
    expect((await a.contents()).entries).toHaveLength(2);
    await a.sync();
  });

  test('restoring a file replaces what is online too, whatever ids it holds', async () => {
    const [a, b] = await twoPhones();
    const file = JSON.stringify({
      app: 'habit-tracker', version: 3, exportedAt: '2026-12-01T00:00:00Z', categories: [{ id: 'k 1', name: 'Work', order: 0 }],
      habits: [habit({ id: 'my habit/1', name: 'Old', categoryId: 'k 1' })], entries: [{ habitId: 'my habit/1', date: '2026-11-30', value: 1, target: 1 }],
    });
    await a.safety.restore(readBackup(file));
    await settle(a, b);
    const now = await b.contents();
    expect(now).toEqual(await a.contents());
    expect(now.habits.map(({ name }) => name)).toEqual(['Old']);
    expect(isSafeId(now.habits[0]!.id)).toBe(true);
    expect(now.habits[0]!.categoryId).toBe(now.categories[0]!.id);
    expect(now.entries).toHaveLength(1);
  });

  test('categories are renamed, moved and deleted on both', async () => {
    const [a, b] = await twoPhones();
    const one = await a.categoryService.create('One');
    const two = await a.categoryService.create('Two');
    await settle(a, b);
    await b.categoryService.rename({ id: one }, 'First');
    await b.categoryService.reorder([two, one]);
    await settle(b, a);
    expect((await a.contents()).categories.toSorted((x, y) => x.order - y.order).map(({ name }) => name)).toEqual(['Two', 'First']);
    await a.categoryService.delete({ id: two });
    await settle(a, b);
    expect((await b.contents()).categories.map(({ name }) => name)).toEqual(['First']);
  });

  test('a field that only a newer version of the app knows is kept online', async () => {
    const [a, b] = await twoPhones();
    const state = (await a.store.readState())!;
    await online.server.push(state.token, JSON.stringify({ number: state.number + 1, habits: [{ id: 'h1', base: state.cursor, set: { mood: 'calm' } }], days: [] }));
    await a.store.saveState({ ...state, number: state.number + 1 });
    await a.sync();
    await a.save({ ...habit(), name: 'Lift' });
    await settle(a, b);
    const { habits } = await online.server.changes(state.token, 0, null);
    expect(habits[0]!.habit).toMatchObject({ name: 'Lift', mood: 'calm' });
  });

  test('nothing is sent when nothing changed', async () => {
    const [a] = await twoPhones();
    const { number } = (await a.store.readState())!;
    await a.sync();
    a.stop();
    const again = newPhone(a.name);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await again.sync();
    expect((await again.store.readState())!.number).toBe(number);
  });

  test('signing out keeps the habits, and deleting the backup does too', async () => {
    const [a, , email] = await twoPhones();
    const before = await a.contents();
    await a.backup.signOut();
    expect(a.backup.getStatus()).toEqual({ is: 'off' });
    expect(await a.contents()).toEqual(before);
    await a.signIn(email);
    await a.sync();
    const sent = await a.backup.sendDeleteCode();
    await a.backup.deleteOnline(sent, online.codeFor(email));
    expect(a.backup.getStatus()).toEqual({ is: 'off' });
    expect(await a.contents()).toEqual(before);
    const c = newPhone();
    expect(await c.signIn(email)).toEqual({ isNew: true });
  });

  test('a phone that was signed out elsewhere asks for a code, and then carries on', async () => {
    const [a, b, email] = await twoPhones();
    await b.backup.signOutOthers();
    await b.sync();
    await a.log('h1', '2026-12-24', 1);
    await a.backup.run();
    expect(a.backup.getStatus()).toMatchObject({ is: 'on', sync: 'signed-out' });
    await a.signIn(email);
    await settle(a, b);
    expect((await b.contents()).entries).toHaveLength(2);
  });

  test('five years of twenty habits travel, and come back the same', { timeout: 60_000 }, async () => {
    const habits = Array.from({ length: 20 }, (_, i) => habit({ id: `big${i}`, name: `Habit ${i}`, order: i }));
    const start = localDate('2022-01-01');
    const entries = habits.flatMap(({ id }) => Array.from({ length: 1000 }, (_, i): Entry => ({ habitId: id, date: addDays(start, i), value: 1, target: 1 })));
    const a = newPhone();
    await a.repo.replaceAll({ habits, entries, categories: [] });
    const email = newEmail();
    await a.signIn(email);
    await a.sync();
    const b = newPhone();
    await b.signIn(email);
    await b.sync();
    expect(await b.contents()).toEqual(await a.contents());
    // A tap then sends one small request, and asks for news.
    const before = online.network.requests;
    await a.log('big3', '2026-12-24', 1);
    await a.sync();
    expect(online.network.requests - before).toBeLessThanOrEqual(4);
  });
});

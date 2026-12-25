import 'fake-indexeddb/auto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { readBackup } from '../src/application/backup';
import type { Content } from '../src/application/online/ports';
import type { Habit } from '../src/domain/habit';
import { addDays } from '../src/domain/localDate';
import { d, habit } from './helpers';
import { newPhone as openPhone, type Phone } from './onlinePhone';
import { hasServer, openServer, type TestServer } from './onlineServer';
let online: TestServer; let people = 0;
const newPhone = (name?: string) => openPhone(online, name);
const newEmail = () => `person${++people}@example.com`;
const add = (p: Phone, ...h: Habit[]) => p.repo.addHabits(() => h);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const dates = async (p: Phone) => (await p.contents()).entries.map((e) => e.date);
const names = async (p: Phone) => (await p.contents()).habits.map((h) => h.name);
async function two() {
  const email = newEmail(); const a = newPhone();
  await add(a, habit()); await a.log('h1', '2026-12-20', 5, { target: 10 });
  await a.signIn(email); await a.sync();
  const b = newPhone(); await b.signIn(email); await b.sync();
  return [a, b, email] as const;
}

/** Each of these once lost or reverted something, or stopped the backup for good. */
describe.skipIf(!hasServer)('online backup, when things go wrong', () => {
  beforeAll(async () => { online = await openServer(); }, 30_000);
  afterAll(() => online.close());

  test('a habit that the server rejects does not stop the rest, and is named', async () => {
    const [a, b] = await two();
    await add(a, habit({ id: 'long', name: 'x'.repeat(2500) }));
    await a.backup.run();
    await a.log('h1', '2026-12-23', 1);
    await a.backup.run();
    expect(a.backup.getStatus()).toMatchObject({ sync: 'failed', problem: expect.stringContaining('“xxx') as string });
    await b.sync();
    expect(await dates(b)).toContain('2026-12-23');
    await a.service.delete({ id: 'long' });
    await a.log('h1', '2026-12-24', 1);
    await a.backup.run(); await a.backup.run();
    await b.sync();
    expect(await dates(b)).toContain('2026-12-24');
  });
  test('a phone that lost its days, but not its habits, gets them back', async () => {
    const [a, b] = await two(); a.stop();
    await a.db.table('entries').clear();
    const again = newPhone(a.name); await wait(30); await again.sync(); await b.sync();
    expect([await dates(again), await dates(b)]).toEqual([['2026-12-20'], ['2026-12-20']]);
  });
  test('restoring an older copy on a wiped phone deletes no newer days', async () => {
    const [a, b] = await two();
    await a.safety.copyNow('daily');
    await a.log('h1', '2026-12-24', 1); await a.sync(); await b.sync(); a.stop();
    await Promise.all(a.db.tables.map((t) => t.clear()));
    const again = newPhone(a.name); await wait(30);
    await again.safety.restoreCopy((await again.copies.list())[0]!.id);
    await again.sync(); await b.sync();
    expect(await dates(b)).toEqual(['2026-12-20', '2026-12-24']);
  });
  test('a day logged while signed out is kept, also one that was cleared before', async () => {
    const [a, , email] = await two();
    await a.log('h1', '2026-12-24', 1); await a.sync();
    await a.log('h1', '2026-12-24', null); await a.sync();
    await a.backup.signOut();
    await a.log('h1', '2026-12-24', 1);
    await a.signIn(email); await a.sync();
    expect(await dates(a)).toContain('2026-12-24');
  });
  test('a rename made while signed out is kept', async () => {
    const [a, , email] = await two();
    await a.backup.signOut();
    await a.save(habit({ name: 'Lift' }));
    await a.signIn(email); await a.sync();
    expect(await names(a)).toEqual(['Lift']);
  });
  test('a habit deleted while its news arrives stays deleted', async () => {
    const [a, b] = await two();
    await b.save(habit({ name: 'Lift' })); await b.sync();
    const real = a.store.removed.bind(a.store); let n = 0;
    a.store.removed = async () => { const r = await real(); if (++n === 2) await a.repo.deleteHabit('h1'); return r; };
    await a.backup.run(); await a.backup.run(); await a.backup.run();
    await b.sync();
    expect(await names(a)).toEqual([]);
  });
  test('a day cleared elsewhere during a long download is cleared here', async () => {
    const email = newEmail(); const a = newPhone();
    await add(a, habit());
    const start = d('2005-01-01');
    await a.repo.replaceAll({ habits: [habit()], categories: [], entries: Array.from({ length: 200 }, (_, i) => ({ habitId: 'h1', date: addDays(start, i * 31), value: 1, target: 1 })) });
    await a.signIn(email); await a.sync();
    const first = (await dates(a))[0]!;
    const b = newPhone();
    // the first changes page is answered, then a clears a day
    const real = online.server.changes; let pages = 0;
    online.server.changes = async (t, after, page) => { const r = await real(t, after, page); if (++pages === 1) { online.server.changes = real; await a.log('h1', first, null); await a.log('h1', addDays(first, 1), 1); await a.sync(); } return r; };
    await b.signIn(email); await b.sync(); await b.sync(); await a.sync();
    expect(await dates(a)).not.toContain(first);
    expect((await dates(b)).filter((x) => x < '2005-02')).toEqual((await dates(a)).filter((x) => x < '2005-02'));
  });
  test('a lost habit is fetched even if the app closes in the middle of it', async () => {
    const [a] = await two(); a.stop();
    await Promise.all(a.db.tables.map((t) => t.clear()));
    const again = newPhone(a.name); await wait(30);
    const real = again.store.saveState.bind(again.store);
    again.store.saveState = (s) => (s.mustReadAll ? Promise.reject(new Error('closed')) : real(s));
    await again.backup.run(); again.stop();
    const third = newPhone(a.name); await wait(30); await third.sync();
    expect(await names(third)).toEqual(['Gym']);
  });
  test('a deletion that was undone after its answer was lost stays undone after signing in again', async () => {
    const [a, b, email] = await two();
    const removed = await a.service.delete(habit());
    online.network.fails = (p) => (p.endsWith('/push') ? 'after' : null);
    await a.backup.run(); online.network.fails = null;
    await a.service.undoDelete(removed);
    await b.backup.signOutOthers();
    await a.backup.run();
    expect(a.backup.getStatus()).toMatchObject({ sync: 'signed-out' });
    await a.signIn(email); await a.sync();
    expect(await names(a)).toEqual(['Gym']);
  });
  test('a tap during the first download is kept', async () => {
    const [a, , email] = await two();
    await a.log('h1', '2026-12-24', 1); await a.sync();
    await a.log('h1', '2026-12-24', null); await a.sync();
    const c = newPhone(); const real = c.store.saveMonths.bind(c.store); let done = false;
    c.store.saveMonths = async (m) => { await real(m); if (!done) { done = true; await c.log('h1', '2026-12-24', 1); } };
    await c.signIn(email); await c.sync();
    expect(done).toBe(true);
    expect(await dates(c)).toContain('2026-12-24');
  });
  test('a deletion counts in a window that was open before the sign-in', async () => {
    const email = newEmail(); const a = newPhone(); const w2 = newPhone(a.name); await wait(30);
    await add(a, habit()); await a.signIn(email); await a.sync();
    await w2.service.delete(habit());
    await a.sync(); await a.backup.run();
    a.stop(); w2.stop();
    const again = newPhone(a.name); await wait(30); await again.sync();
    expect(await names(again)).toEqual([]);
  });
  test('a restore in the middle of a run does not stop later ones', async () => {
    const [a] = await two();
    const file = JSON.stringify({ app: 'habit-tracker', version: 3, exportedAt: 'x', categories: [], habits: [habit({ id: 'my habit/1', name: 'Old' })], entries: [] });
    const real = a.repo.watchHabits; let n = 0;
    await a.save(habit({ name: 'Lift' }));
    a.repo.watchHabits = (onData, onError) => { if (++n !== 2) return real(onData, onError); let stop = () => {}; void a.repo.replaceAll(readBackup(file)).then(() => { stop = real(onData, onError); }); return () => stop(); };
    await a.backup.run(); await a.backup.run(); await a.backup.run();
    await a.sync();
  });

  test('a tap after a first download that was cut off is kept', async () => {
    const [a, , email] = await two();
    await a.log('h1', '2026-12-24', 1); await a.sync();
    await a.log('h1', '2026-12-24', null); await a.sync();
    const c = newPhone(); const real = c.store.saveState.bind(c.store);
    c.store.saveState = (s) => (s.cursor > 0 && !s.mustReadAll ? Promise.reject(new Error('closed')) : real(s));
    await c.signIn(email); c.stop();
    expect(await names(c)).toEqual(['Gym']);
    const again = newPhone(c.name); await again.log('h1', '2026-12-24', 1); await wait(30); await again.sync();
    expect(await dates(again)).toContain('2026-12-24');
  });
  test('an edit does not bring back a habit that was deleted elsewhere', async () => {
    const [a, b] = await two();
    const stale = (await a.contents()).habits[0]!;
    await b.service.delete(habit()); await b.sync(); await a.sync();
    await expect(a.service.edit(stale, { ...stale, name: 'Lift' }, d('2026-12-24'))).rejects.toThrow('no longer exists');
    await a.sync(); await b.sync();
    expect(await names(b)).toEqual([]);
  });
  test('undoing an archive keeps a rename from another phone', async () => {
    const [a, b] = await two();
    const stale = (await a.contents()).habits[0]!;
    await a.service.setArchived(stale, true);
    await b.save({ ...stale, name: 'Lift' }); await b.sync(); await a.sync();
    expect(await names(a)).toEqual(['Lift']);
    await a.service.setArchived(stale, false); await a.sync(); await b.sync();
    expect(await names(b)).toEqual(['Lift']);
  });
  test('a deletion that the app had no time to note brings the habit back, rather than losing it', async () => {
    const [a] = await two();
    a.store.noteRemoved = () => new Promise(() => {});
    await a.service.delete(habit()); a.stop();
    const again = newPhone(a.name); await wait(30); await again.sync();
    expect([await names(again), await dates(again)]).toEqual([['Gym'], ['2026-12-20']]);
  });
  test('taking skips back can be undone, also if it had to be saved twice', async () => {
    const [a] = await two();
    const skips = await a.service.skipDays([habit()], d('2026-12-22'), d('2026-12-23'));
    expect(skips.skips).toHaveLength(2);
    const real = a.repo.updateBetween.bind(a.repo);
    a.repo.updateBetween = async (f, t, c) => { await real(f, t, c); await real(f, t, c); };
    const back = await a.service.unskipDays([habit()], d('2026-12-22'), d('2026-12-23'));
    expect(back.skips).toHaveLength(2);
  });
  test('undoing skips leaves no days of a habit that was deleted elsewhere', async () => {
    const [a, b] = await two();
    await a.service.skipDays([habit()], d('2026-12-22'), d('2026-12-23')); await a.sync(); await b.sync();
    const back = await a.service.unskipDays([habit()], d('2026-12-22'), d('2026-12-23'));
    await b.service.delete(habit()); await b.sync(); await a.sync();
    await a.service.undoUnskipDays(back);
    expect((await a.contents()).entries).toEqual([]);
  });
  test.each([true, false])('a habit brought back from a copy while signed out is kept (signed out by the user: %s)', async (forgets) => {
    const [a, b, email] = await two();
    await a.log('h1', '2026-12-24', 1); await a.sync(); await a.log('h1', '2026-12-24', null); await a.sync();
    await a.service.delete(habit()); await a.sync();
    if (forgets) await a.backup.signOut(); else { await b.sync(); await b.backup.signOutOthers(); await a.backup.run(); }
    await a.safety.restoreCopy((await a.copies.list())[0]!.id);
    await a.save(habit({ name: 'Lift' })); await a.log('h1', '2026-12-24', 1);
    await a.signIn(email); await a.sync();
    expect([await names(a), await dates(a)]).toEqual([['Lift'], ['2026-12-20', '2026-12-24']]);
  });
  const loseDays = async (a: Phone) => { a.stop(); await a.db.table('entries').clear(); const again = newPhone(a.name); await wait(30); await again.sync(); return again; };
  test('a day unticked and ticked again survives the phone losing its days', async () => {
    const [a, b] = await two();
    await a.service.toggle(habit(), d('2026-12-23')); await a.sync();
    await a.service.toggle(habit(), d('2026-12-23')); await a.service.toggle(habit(), d('2026-12-23')); await a.sync();
  
    const again = await loseDays(a); await b.sync();
    expect([await dates(again), await dates(b)]).toEqual([['2026-12-20', '2026-12-23'], ['2026-12-20', '2026-12-23']]);
  });
  test('a mis-tap that was taken back does not delete the day much later', async () => {
    const [a, b] = await two();
    await a.service.toggle(habit(), d('2026-12-23')); await a.service.toggle(habit(), d('2026-12-23')); await a.sync();
    await b.log('h1', '2026-12-23', 1); await b.sync(); await a.sync();
    const again = await loseDays(a); await b.sync();
    expect([await dates(again), await dates(b)]).toEqual([['2026-12-20', '2026-12-23'], ['2026-12-20', '2026-12-23']]);
  });
  test('one day that the server rejects does not stop the other days of its habit, and is named', async () => {
    const [a, b] = await two();
    await a.db.table('entries').put({ habitId: 'h1', date: '2026-12-10', value: 1, target: 0 });
    a.stop(); const again = newPhone(a.name); await wait(30); await again.log('h1', '2026-12-24', 1);
    await again.backup.run(); await again.backup.run();
    expect(again.backup.getStatus()).toMatchObject({ sync: 'failed', problem: expect.stringContaining('“Gym” on 2026-12-10') as string });
    await b.sync();
    expect(await dates(b)).toContain('2026-12-24');
  });
  test('a habit deleted while a run compares stays deleted', async () => {
    const [a, b] = await two();
    await a.log('h1', '2026-12-24', 1);
    const real = a.store.items.bind(a.store); let n = 0;
    const realRemoved = a.store.removed.bind(a.store);
    a.store.items = async () => { if (++n === 1) await a.repo.deleteHabit('h1'); return real(); };
    a.store.removed = async () => { await wait(20); return realRemoved(); };
    await a.backup.run(); await a.backup.run(); await a.backup.run(); await b.sync();

    expect([await names(a), await names(b)]).toEqual([[], []]);
  });
  test('a tick on a habit whose days have not arrived yet is kept', async () => {
    const [a, , email] = await two();
    await a.log('h1', '2026-12-24', 1); await a.sync(); await a.log('h1', '2026-12-24', null); await a.sync();
    const c = newPhone(); const real = c.store.saveItem.bind(c.store); let done = false;
    c.store.saveItem = async (id, x) => { await real(id, x); if (!done) { done = true; await c.log('h1', '2026-12-24', 1); } };
    await c.signIn(email); await c.sync();
    expect(done).toBe(true); expect(await dates(c)).toContain('2026-12-24');
  });
  test('days are backed up of a habit that has one edit too long to back up', async () => {
    const [a, b] = await two();
    await a.save(habit({ cue: 'x'.repeat(2500) })); await a.log('h1', '2026-12-24', 1);
    await a.backup.run(); await a.backup.run(); await b.sync();
    expect(await dates(b)).toContain('2026-12-24');
  });
  test('saving an edit keeps a rename that arrived while the sheet was open', async () => {
    const [a, b] = await two();
    const opened = (await a.contents()).habits[0]!;
    await b.save({ ...opened, name: 'Lift' }); await b.sync(); await a.sync();
    await a.service.edit(opened, { ...opened, icon: 'book' }, d('2026-12-24'));
    expect(await names(a)).toEqual(['Lift']);
  });
  test('the schedule a habit had before reaches the other phone, and goes again when it is changed back', async () => {
    const [a, b] = await two();
    const h = (await a.contents()).habits[0]!;
    await a.service.edit(h, { ...h, schedule: { type: 'weekly', times: 3 } }, d('2026-12-24')); await a.sync(); await b.sync();
    const there = (await b.contents()).habits[0]!;
    expect(there).toMatchObject({ schedule: { type: 'weekly', times: 3 }, past: [{ schedule: h.schedule, until: '2026-12-23' }] });
    await b.service.edit(there, { ...there, schedule: h.schedule }, d('2026-12-24')); await b.sync(); await a.sync();
    expect((await a.contents()).habits[0]).toMatchObject({ schedule: h.schedule, past: [] });
  });
  test('a day cleared after a cut-off first download stays cleared', async () => {
    const [, , email] = await two();
    const c = newPhone(); await add(c, habit({ id: 'c1', name: 'Swim' }));
    const real = c.store.saveState.bind(c.store); let got = false;
    c.store.saveState = (s) => { if (s.cursor > 0 && !s.mustReadAll) got = true; return got ? Promise.reject(new Error('closed')) : real(s); };
    await c.signIn(email); c.stop();
    const again = newPhone(c.name); await wait(30);

    await again.log('h1', '2026-12-20', null); await again.sync();
    expect(await dates(again)).toEqual([]);
  });
  test('a rejected category does not stop its habits, wherever the app is closed', async () => {
    const email = newEmail(); const a = newPhone();
    await a.repo.replaceAll({ categories: [{ id: 'k', name: 'y'.repeat(2500), order: 0 }], habits: [habit({ categoryId: 'k' }), habit({ id: 'h2', order: 1 })], entries: [{ habitId: 'h1', date: d('2026-12-20'), value: 1, target: 1 }] });
    await a.signIn(email); await a.backup.run(); 
    a.stop(); let phone = a;
    for (let stopAt = 1; stopAt < 12; stopAt++) { phone = newPhone(phone.name); await wait(30); await phone.log('h1', `2026-11-${String(stopAt).padStart(2, '0')}`, 1); const real = phone.store.saveState.bind(phone.store); let n = 0; phone.store.saveState = (s) => (++n >= stopAt ? Promise.reject(new Error('closed')) : real(s)); await phone.backup.run(); phone.stop(); }
    phone = newPhone(phone.name); await wait(30); await phone.backup.run();
    expect(phone.backup.getStatus()).toMatchObject({ problem: expect.stringContaining('Everything else') as string });
    const b = newPhone(); await b.signIn(email); await b.sync();
    expect((await b.contents()).entries).toEqual((await phone.contents()).entries); expect(await names(b)).toEqual(['Gym', 'Gym']);
  });

  test('restoring a file with unusual ids a second time removes the newer days', async () => {
    const [a, b] = await two();
    const file = (days: string[]) => readBackup(JSON.stringify({ app: 'habit-tracker', version: 3, exportedAt: 'x', categories: [], habits: [habit({ id: 'my habit/1' })], entries: days.map((date) => ({ habitId: 'my habit/1', date, value: 1, target: 1 })) }));
    await a.safety.restore(file(['2026-12-01', '2026-12-02'])); await a.sync();
    await a.safety.restore(file(['2026-12-01'])); await a.sync(); await b.sync();
    expect(await dates(b)).toEqual(['2026-12-01']);
  });
});

/** With a server of its own, because one server sends only so many codes a day. */
describe.skipIf(!hasServer)('online backup, before the first download is done and after failures', () => {
  beforeAll(async () => { online = await openServer(); }, 30_000);
  afterAll(() => online.close());

  const copyFile = () => readBackup(JSON.stringify({ app: 'habit-tracker', version: 3, exportedAt: 'x', categories: [], habits: [habit()], entries: [{ habitId: 'h1', date: '2026-12-20', value: 5, target: 10 }, { habitId: 'h1', date: '2026-12-21', value: 1, target: 1 }] }));
  /** Online: renamed to Newer, the 20th raised to 7, the 21st logged and cleared. */
  async function newer() {
    const [a, b, email] = await two();
    await a.log('h1', '2026-12-21', 1); await a.sync();
    await a.save(habit({ name: 'Newer' })); await a.log('h1', '2026-12-20', 7, { target: 10 }); await a.log('h1', '2026-12-21', null); await a.sync(); await b.sync();
    return [a, b, email] as const;
  }
  const seen = async (p: Phone) => (({ habits, entries }) => [habits.map((h) => h.name), entries.map((e) => `${e.date.slice(8)}=${e.value}`)])(await p.contents());
  const NEWER = [['Newer'], ['20=7']];
  test('an old file restored before signing in overwrites nothing newer', async () => {
    const [a, , email] = await newer(); const c = newPhone(); await c.safety.restore(copyFile());
    await c.signIn(email); await c.sync(); await a.sync(); expect(await seen(a)).toEqual(NEWER);
  });
  test('an old file restored during the first download overwrites nothing newer', async () => {
    const [a, , email] = await newer(); const c = newPhone();
    const real = online.server.changes;
    online.server.changes = async (...x) => { const r = await real(...x); online.server.changes = real; await c.safety.restore(copyFile()); return r; };
    await c.signIn(email); await c.sync(); await a.sync(); expect(await seen(a)).toEqual(NEWER);
  });
  test('an old file restored after a cut-off first download overwrites nothing newer', async () => {
    const [a, , email] = await newer(); const c = newPhone();
    // The comparison before the download must still work.
    const items = new Map<string, Content>(); let n = 0; c.store.items = () => (++n === 1 ? Promise.resolve(items) : Promise.reject(new Error('closed')));
    await c.signIn(email); c.stop();
    const again = newPhone(c.name); await wait(30); await again.safety.restore(copyFile()); await again.sync(); await a.sync();
    expect(await seen(a)).toEqual(NEWER);
  });
  test('a rename made between the first upload and the first download is kept', async () => {
    const [a, , email] = await newer(); const c = newPhone(); await c.safety.restore(copyFile());
    const real = online.server.changes; online.server.changes = () => Promise.reject(new Error('closed'));
    await c.signIn(email); c.stop(); online.server.changes = real;
    const again = newPhone(c.name); await wait(30);
    await again.save({ ...(await again.contents()).habits[0]!, name: 'Mine' }); await again.sync(); await a.sync();
    expect((await seen(a))[0]).toEqual(['Mine']);
  });
  test('closing the app in the middle of starting over reverts nothing', async () => {
    const [a, b] = await two(); await b.log('h1', '2026-12-21', 1); await b.sync(); await a.sync(); a.stop();
    await b.save(habit({ name: 'Newer' })); await b.log('h1', '2026-12-21', null); await b.sync();
    await a.store.saveState({ ...(await a.store.readState())!, account: 'before' });
    const again = newPhone(a.name); await wait(30);
    const real = again.store.saveState.bind(again.store); const forget = again.store.forgetContents.bind(again.store); let closed = false;
    again.store.forgetContents = async (...x) => { await forget(...x); closed = true; };
    again.store.saveState = (s) => (closed ? Promise.reject(new Error('closed')) : real(s));
    await again.backup.run(); again.stop();
    const third = newPhone(a.name); await wait(30); await third.sync(); await b.sync();
    expect(await seen(b)).toEqual([['Newer'], ['20=5']]);
  });
  test('an old file restored when half of the habits had arrived overwrites nothing newer', async () => {
    const [a, , email] = await newer(); await add(a, habit({ id: 'a0', name: 'First', order: 1 }));
    await a.log('a0', '2026-12-22', 1); await a.sync(); await a.log('a0', '2026-12-22', null); await a.sync();
    const c = newPhone(); const real = c.store.saveItem.bind(c.store); let n = 0;
    c.store.saveItem = async (...x) => { if (++n > 1) throw new Error('closed'); await real(...x); };
    await c.signIn(email); c.stop();
    const again = newPhone(c.name); await wait(30); const old = copyFile();
    await again.safety.restore({ ...old, habits: [...old.habits, habit({ id: 'a0', name: 'First', order: 1 })] }); await again.sync(); await a.sync();
    expect(await seen(a)).toEqual([['First', 'Newer'], ['20=7']]);
  });
  test('rows without a value are replaced by the days that are online, once', async () => {
    const [a, b] = await two(); a.stop();
    await a.db.table('entries').bulkPut([{ habitId: 'h1', date: '2026-12-20', value: 0, target: 1 }, { habitId: 'h1', date: '2026-12-19', value: 0, target: 1 }]);
    const again = newPhone(a.name); await wait(30); await again.sync();
    const { number } = (await again.store.readState())!;
    await again.log('h1', '2026-12-24', 1); await again.sync(); await b.sync();
    expect((await again.store.readState())!.number).toBe(number + 1); expect(await seen(b)).toEqual([['Gym'], ['20=5', '24=1']]);
  });
  test.each(['lost answer', 'cut off', 'rejected'])('a cleared day whose upload fails is cleared everywhere in the end (%s)', async (how) => {
    const [a, b] = await two(); await a.log('h1', '2026-12-23', 1);
    if (how === 'rejected') await add(a, habit({ id: 'bad', name: 'x'.repeat(2500) }));
    online.network.fails = (p) => (p.endsWith('/push') ? 'after' : null); if (how !== 'rejected') await a.backup.run(); online.network.fails = null;
    await a.log('h1', '2026-12-23', null); await a.log('h1', '2026-12-20', null);
    let phone = a;
    for (let stopAt = 1; stopAt < 9; stopAt++) {
      phone.stop(); phone = newPhone(phone.name); await wait(30); const p = phone;
      if (how === 'lost answer') online.network.fails = (x) => (x.endsWith('/push') ? 'after' : null);
      else { let n = 0; const names = ['saveState', 'dropBases', 'saveBases', 'saveMonths', 'dropCleared', 'saveItem'] as const;
        for (const name of names) { const real = (p.store[name] as (...x: unknown[]) => Promise<void>).bind(p.store); (p.store as unknown as Record<string, unknown>)[name] = (...x: unknown[]) => (++n >= stopAt * 2 ? Promise.reject(new Error('closed')) : real(...x)); } }
      await p.backup.run(); online.network.fails = null;
    }
    phone.stop(); phone = newPhone(phone.name); await wait(30); await phone.backup.run(); await b.sync();
    expect([await dates(phone), await dates(b), [...await phone.store.cleared()]]).toEqual([[], [], []]);
  });
});

import { expect } from 'vitest';
import { OnlineBackup } from '../src/application/online/onlineBackup';
import { DexieOnlineStore } from '../src/data/dexieOnlineStore';
import type { Entry, Habit } from '../src/domain/habit';
import { d, openApp } from './helpers';
import type { TestServer } from './onlineServer';

/** A phone with the app on it. `name` opens the databases of an earlier one. */
export function newPhone(online: TestServer, name: string = crypto.randomUUID()) {
  const app = openApp(name);
  const store = new DexieOnlineStore(`${name}-online`);
  let last: Promise<unknown> = Promise.resolve();
  const alone = <T>(work: () => Promise<T>) => { const next = last.then(work, work); last = next.catch(() => {}); return next; };
  const backup = new OnlineBackup({ repository: app.repo, safety: app.safety, store, server: online.server, alone });
  const stop = backup.start();
  const contents = async () => {
    const { habits, entries, categories } = await app.repo.readAll();
    const byId = <T extends { id: string }>(items: T[]) => items.toSorted((a, b) => (a.id < b.id ? -1 : 1));
    return { habits: byId(habits), categories: byId(categories), entries: entries.toSorted((a, b) => (a.habitId + a.date < b.habitId + b.date ? -1 : 1)) };
  };
  const signIn = async (email: string) => {
    online.network.ip++;
    const sent = await backup.sendCode(email);
    const answer = await backup.signIn(email, sent, online.codeFor(email), 'iPhone');
    await backup.run();
    return answer;
  };
  /** Backs up, and fails the test if that did not work. */
  const sync = async () => {
    await backup.run();
    const status = backup.getStatus();
    expect(status.is === 'on' && [status.sync, status.problem]).toEqual(['done', null]);
  };
  const log = (id: string, date: string, value: number | null, more: Partial<Entry> = {}) =>
    app.repo.updateEntry(id, d(date), () => (value === null ? null : { habitId: id, date: d(date), value, target: 1, ...more }));
  const save = (habit: Habit) => app.repo.changeHabit(habit.id, () => habit);
  return { ...app, name, save, store, backup, contents, signIn, sync, log, stop };
}
export type Phone = ReturnType<typeof newPhone>;

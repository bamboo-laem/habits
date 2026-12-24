import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, test, vi } from 'vitest';
import { readBackup } from '../src/application/backup';
import { dataState } from '../src/application/dataState';
import type { CopyInfo } from '../src/application/ports';
import { copiesToDrop } from '../src/application/safetyCopy';
import { addDays, localDateOf } from '../src/domain/localDate';
import { d, habit, openApp } from './helpers';

const today = d('2026-12-24');

async function appWithHabit(now?: () => Date) {
  const app = openApp(undefined, now);
  const h = habit({ kind: 'amount', unit: 'pages', target: 20, step: 5 });
  await app.repo.replaceAll({ habits: [h], entries: [{ habitId: h.id, date: d('2026-12-01'), value: 20, target: 20 }], categories: [] });
  return { ...app, h };
}

describe('safety copies', () => {
  test('a restore can be undone by restoring the copy made before it', async () => {
    const { repo, safety } = await appWithHabit();
    const before = await repo.readAll();
    const other = { habits: [habit({ id: 'other' })], entries: [], categories: [] };
    await safety.restore(other);
    expect(await repo.readAll()).toEqual(other);
    await safety.restoreCopy((await safety.listCopies())[0]!.id);
    expect(await repo.readAll()).toEqual(before);
    expect((await safety.listCopies()).map((copy) => copy.habits)).toEqual([1, 1]);
  });
  test('deleting makes a copy first, and does not go on without one', async () => {
    const { repo, service, copies, h } = await appWithHabit();
    vi.spyOn(copies, 'save').mockRejectedValueOnce(new Error('Disk full'));
    await expect(service.delete(h)).rejects.toThrow('Disk full');
    expect((await repo.readAll()).habits).toHaveLength(1);
    await service.delete(h);
    expect((await repo.readAll()).habits).toHaveLength(0);
    expect(await copies.list()).toMatchObject([{ reason: 'delete', habits: 1, entries: 1 }]);
  });
  test('the daily copy is made once a day', async () => {
    let now = new Date(2026, 11, 24, 8);
    const { safety } = await appWithHabit(() => now);
    await safety.copyOnceADay();
    await safety.copyOnceADay();
    expect(await safety.listCopies()).toHaveLength(1);
    now = new Date(2026, 11, 25, 0, 1);
    await safety.copyOnceADay();
    expect(await safety.listCopies()).toHaveLength(2);
  });
  test('the daily copy, made in pieces, holds the same as one made at once', async () => {
    const { repo, safety, copies, h } = await appWithHabit();
    const entries = Array.from({ length: 4500 }, (_, i) => ({ habitId: h.id, date: addDays(today, -i), value: 20, target: 20 })).reverse();
    const categories = [{ id: 'c1', name: 'Morning', order: 0 }];
    await repo.replaceAll({ habits: [h], entries, categories });
    await safety.copyOnceADay();
    const [copy] = await safety.listCopies();
    expect(copy).toMatchObject({ reason: 'daily', habits: 1, entries: 4500 });
    expect(readBackup(await copies.readText(copy!.id))).toEqual({ habits: [h], entries, categories });
  });
  test('nothing is copied when there are no habits', async () => {
    const { safety, repo } = await appWithHabit();
    await safety.copyNow('daily');
    await repo.replaceAll({ habits: [], entries: [], categories: [] });
    await safety.copyNow('restore');
    expect(await safety.listCopies()).toHaveLength(1);
  });
});

describe('which copies are kept', () => {
  /** Makes one copy a day and drops what the rule names, as the app does. */
  function afterDays(days: number, entriesOn: (day: number) => number) {
    let kept: CopyInfo[] = [];
    for (let day = 0; day < days; day++) {
      const madeAt = new Date(2026, 8, 1 + day, 9).toISOString();
      kept = [{ id: day, madeAt, reason: 'daily', habits: 1, entries: entriesOn(day) }, ...kept];
      const drop = copiesToDrop(kept);
      kept = kept.filter((copy) => !drop.includes(copy.id));
    }
    return kept;
  }
  test('a few new ones and always one at least a week old', () => {
    for (let days = 20; days < 40; days++) {
      const kept = afterDays(days, (day) => day);
      expect(kept.length).toBeLessThanOrEqual(6);
      expect(kept.slice(0, 3).map((copy) => copy.id)).toEqual([days - 1, days - 2, days - 3]);
      const oldest = localDateOf(new Date(kept.at(-1)!.madeAt));
      expect(oldest <= addDays(localDateOf(new Date(2026, 8, days)), -7)).toBe(true);
    }
  });
  test('the fullest copy outlives months of almost empty ones', () => {
    expect(afterDays(100, (day) => (day === 10 ? 5000 : 1)).map((copy) => copy.entries)).toContain(5000);
  });
});

test('a restore that fails midway leaves the old data as it was', async () => {
  const { repo, safety } = await appWithHabit();
  const before = await repo.readAll();
  const entry = { habitId: 'new', date: today, value: 1, target: 1 };
  await expect(safety.restore({ habits: [habit({ id: 'new' })], entries: [entry, entry], categories: [] })).rejects.toThrow();
  expect(await repo.readAll()).toEqual(before);
});
test('a restore that does not keep everything is taken back', async () => {
  const { repo, db } = await appWithHabit();
  const before = await repo.readAll();
  const { entries } = db as unknown as { entries: Dexie.Table };
  vi.spyOn(entries, 'bulkAdd').mockResolvedValueOnce(0);
  const next = { habits: [habit({ id: 'new' })], entries: [{ habitId: 'new', date: today, value: 1, target: 1 }], categories: [] };
  await expect(repo.replaceAll(next)).rejects.toThrow('nothing was replaced');
  expect(await repo.readAll()).toEqual(before);
});

test('missing habits are told apart from none', () => {
  const known = (count: number) => ({ count, date: today });
  expect(dataState(2, known(5), 0)).toBe('present');
  expect(dataState(0, null, 0)).toBe('empty');
  expect(dataState(0, known(5), 0)).toBe('missing');
  expect(dataState(0, null, 3)).toBe('missing');
  expect(dataState(0, known(0), 3)).toBe('empty');
});

describe('a connection that iOS closed', () => {
  const lost = () => new Dexie.UnknownError('Connection to Indexed Database server lost. Refresh the page to try again');
  /** Fails the next transaction, either instead of running it or once it has been saved. */
  function loseNext(db: Dexie, when: 'before' | 'after') {
    const run = db.transaction.bind(db) as (...args: unknown[]) => Promise<unknown>;
    vi.spyOn(db, 'transaction').mockImplementationOnce((async (...args: unknown[]) => {
      if (when === 'after') await run(...args);
      throw lost();
    }) as unknown as typeof db.transaction);
  }

  test.each(['before', 'after'] as const)('a step counts once when it is lost %s saving', async (when) => {
    const { repo, service, db, h } = await appWithHabit();
    await service.addStep(h, today);
    loseNext(db, when);
    await service.addStep(h, today);
    expect((await repo.readAll()).entries.find((e) => e.date === today)!.value).toBe(10);
  });
  test('a new habit is made once and a deleted one can still come back', async () => {
    const { repo, service, db, h } = await appWithHabit();
    loseNext(db, 'after');
    await service.create([habit()], today);
    const before = await repo.readAll();
    expect(before.habits).toHaveLength(2);
    // Lose the delete, not the copy that is made before it.
    await repo.readAll();
    const deleteHabit = repo.deleteHabit.bind(repo);
    vi.spyOn(repo, 'deleteHabit').mockImplementationOnce((id) => { loseNext(db, 'after'); return deleteHabit(id); });
    await service.undoDelete(await service.delete(h));
    expect(await repo.readAll()).toEqual(before);
  });
  test('watches go on after a connection was closed', async () => {
    const { repo, service, db, h } = await appWithHabit();
    const seen: number[] = [];
    const stop = repo.watchBetween(today, today)((entries) => seen.push(entries.length), (error) => { throw error; });
    await expect.poll(() => seen).toEqual([0]);
    db.backendDB().close();
    await service.addStep(h, today);
    await expect.poll(() => seen.at(-1)).toBe(1);
    stop();
  });
  test('a save that keeps failing is reported', async () => {
    const { repo, service, db, h } = await appWithHabit();
    const spy = vi.spyOn(db, 'transaction').mockRejectedValue(lost());
    await expect(service.addStep(h, today)).rejects.toThrow('server lost');
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
    expect((await repo.readAll()).entries).toHaveLength(1);
  });
  test('a refused amount is a rejection, not a throw, so that the user hears of it', async () => {
    const { service, h } = await appWithHabit();
    await expect(service.setAmount(h, today, -1)).rejects.toThrow('0 or more');
    await expect(service.addStep(habit({ id: 'gone' }), today)).rejects.toThrow('no longer exists');
  });
});

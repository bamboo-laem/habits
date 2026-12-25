import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, test, vi } from 'vitest';
import { habitsOn } from '../src/domain/due';
import { isDone, progress, weekGoal, type Habit, type HabitLog } from '../src/domain/habit';
import { addDays, eachDay } from '../src/domain/localDate';
import { habitStats, recentStreak, weekdayCounts } from '../src/domain/stats';
import { habitStatus } from '../src/domain/status';
import { addStep, d, habit, logOf, openApp, skipped, withSkips } from './helpers';

const today = d('2026-12-24'); // a Thursday
const stats = (h: Habit, log: HabitLog) => habitStats(h, log, today, 1);
const weekly = (times: number) => habit({ schedule: { type: 'weekly', times } });

test('older versions of the app cannot take a skip for a completion', () => {
  const { value, target } = skipped('2026-12-24');
  expect(value >= target).toBe(false);
  expect(isDone(skipped('2026-12-24'))).toBe(false);
  expect(progress(skipped('2026-12-24'))).toBe(0);
});

describe('daily habits', () => {
  test('a skip neither breaks nor extends a streak, and is not missed', () => {
    const log = withSkips(logOf('2026-12-20', '2026-12-23'), '2026-12-21', '2026-12-22');
    expect(stats(habit({ createdOn: d('2026-12-20') }), log)).toMatchObject({ streak: 2, bestStreak: 2, missed: 0, keptRate: 1, completions: 2 });
  });
  test('a skipped today leaves the streak as it is', () => {
    expect(stats(habit(), withSkips(logOf('2026-12-22', '2026-12-23'), '2026-12-24')).streak).toBe(2);
  });
  test('a streak made longer by skips still asks for older days', () => {
    const from = d('2026-12-07');
    const log = withSkips(logOf(), ...eachDay(from, today));
    expect(recentStreak(habit({ createdOn: d('2020-01-01') }), log, from, today, 1)).toMatchObject({ streak: 0, mayBeLonger: true });
  });
  test('a skip before the habit was made does not start it', () => {
    expect(stats(habit({ createdOn: today }), withSkips(logOf(), '2026-12-01'))).toMatchObject({ missed: 0, daysSinceStart: 1 });
  });
  test('weekday counts leave skips out', () => {
    const counts = weekdayCounts(habit({ createdOn: d('2026-12-14') }), withSkips(logOf('2026-12-14'), '2026-12-21'), today, 1);
    expect(counts[0]).toEqual({ weekday: 1, done: 1, of: 1 });
  });
  test('a skip makes the last 30 days one shorter', () => {
    const old = habit({ createdOn: d('2026-01-01') });
    const log = withSkips(logOf('2026-12-01'), '2026-12-02', '2026-12-03', '2026-11-01');
    expect(habitStatus(old, log, 1, today, 1)).toEqual({ type: 'last30', done: 1, of: 28 });
    const young = habit({ createdOn: addDays(today, -1) });
    expect(habitStatus(young, withSkips(logOf(), '2026-12-23', '2026-12-24'), 0, today, 1)).toEqual({ type: 'last30', done: 0, of: 0 });
  });
});

describe('N times a week', () => {
  const week = d('2026-12-14');
  const firstDays = (count: number) => withSkips(logOf(), ...eachDay(week, addDays(week, count - 1)));
  test('skipping lowers the goal by the share of the week that was skipped', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((count) => weekGoal(3, firstDays(count), week))).toEqual([3, 3, 2, 2, 1, 1, 0, 0]);
    expect([0, 3, 4].map((count) => weekGoal(1, firstDays(count), week))).toEqual([1, 1, 0]);
    expect([0, 1, 7].map((count) => weekGoal(7, firstDays(count), week))).toEqual([7, 6, 0]);
  });
  test('a week is kept by the lowered goal', () => {
    const log = withSkips(logOf('2026-12-14'), '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20');
    expect(stats({ ...weekly(3), createdOn: week }, log)).toMatchObject({ streak: 1, missed: 0 });
  });
  test('a skipped week neither breaks nor extends a streak', () => {
    const log = logOf('2026-12-08', '2026-12-22');
    expect(stats(weekly(1), log).streak).toBe(1);
    expect(stats(weekly(1), withSkips(log, ...eachDay(week, addDays(week, 6))))).toMatchObject({ streak: 2, missed: 0 });
  });
  test('a habit done in a mostly skipped week still counts', () => {
    expect(stats(weekly(1), withSkips(logOf('2026-12-14'), ...eachDay(d('2026-12-15'), d('2026-12-20')))).streak).toBe(1);
  });
  test('the status shows the lowered goal, or the usual one when nothing is asked', () => {
    const status = (...days: string[]) => habitStatus(weekly(3), withSkips(logOf(), ...days), 0, today, 1);
    expect(status('2026-12-21', '2026-12-22')).toEqual({ type: 'week', done: 0, times: 2 });
    expect(status(...eachDay(d('2026-12-21'), d('2026-12-27')))).toEqual({ type: 'week', done: 0, times: 3 });
  });
});

describe('which habits a day shows', () => {
  const on = (h: Habit, log: HabitLog) => {
    const { due, skipped: letOff } = habitsOn([h], new Map([[h.id, log]]), today, 1);
    return [due.length, letOff.length];
  };
  test('a skipped habit is not due, but can still be found', () => {
    expect(on(habit(), withSkips(logOf(), today))).toEqual([0, 1]);
    expect(on(weekly(3), withSkips(logOf(), today))).toEqual([0, 1]);
    expect(on(habit({ archived: true }), withSkips(logOf(), today))).toEqual([0, 0]);
    expect(on(habit({ schedule: { type: 'weekdays', days: [5] } }), withSkips(logOf(), today))).toEqual([0, 0]);
  });
  test('a weekly habit leaves once the lowered goal is met', () => {
    expect(on(weekly(2), withSkips(logOf('2026-12-21'), '2026-12-22'))).toEqual([1, 0]);
    expect(on(weekly(2), withSkips(logOf('2026-12-21'), '2026-12-22', '2026-12-23'))).toEqual([0, 0]);
  });
});

describe('saving a skip', () => {
  async function amountHabit() {
    const app = openApp();
    const h = habit({ kind: 'amount', unit: 'pages', target: 20, step: 5 });
    await app.repo.replaceAll({ habits: [h], entries: [], categories: [] });
    const entries = async () => (await app.repo.readAll()).entries;
    return { ...app, h, entries };
  }
  const logged = (value: number) => ({ habitId: 'h1', date: today, value, target: 20 });
  const skip = { ...logged(0), skipped: true };

  test('it replaces what was logged, and undo brings that back', async () => {
    const { repo, service, h, entries } = await amountHabit();
    await addStep(repo, h, today);
    const before = await service.setSkipped(h, today, true);
    expect(await entries()).toEqual([skip]);
    await service.undoDay(before);
    expect(await entries()).toEqual([logged(5)]);
  });
  test('logging replaces it, and undo brings it back', async () => {
    const { repo, service, h, entries } = await amountHabit();
    for (const log of [() => addStep(repo, h, today), () => service.setAmount(h, today, 5), () => service.toggle(h, today), () => service.finish(h, today)]) {
      await service.setSkipped(h, today, true);
      const before = await log();
      expect((await entries())[0]).not.toHaveProperty('skipped');
      await service.undoDay(before);
      expect(await entries()).toEqual([skip]);
    }
  });
  test('taking it back empties the day, and leaves a logged day alone', async () => {
    const { repo, service, h, entries } = await amountHabit();
    await service.setSkipped(h, today, true);
    await service.setSkipped(h, today, false);
    expect(await entries()).toEqual([]);
    await addStep(repo, h, today);
    await service.setSkipped(h, today, false);
    expect(await entries()).toEqual([logged(5)]);
  });
  test('undo is right even when the connection was lost after saving', async () => {
    const { repo, service, db, h, entries } = await amountHabit();
    await addStep(repo, h, today);
    const run = db.transaction.bind(db) as (...args: unknown[]) => Promise<unknown>;
    vi.spyOn(db, 'transaction').mockImplementationOnce((async (...args: unknown[]) => {
      await run(...args);
      throw new Dexie.UnknownError('Connection to Indexed Database server lost.');
    }) as unknown as typeof db.transaction);
    await service.undoDay(await service.setSkipped(h, today, true));
    expect(await entries()).toEqual([logged(5)]);
  });
});

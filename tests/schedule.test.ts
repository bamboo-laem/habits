import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import { readBackup } from '../src/application/backup';
import { writeBackup } from '../src/application/writeBackup';
import { habitsOn } from '../src/domain/due';
import { isDue, type Habit, type Schedule } from '../src/domain/habit';
import { addDays, eachDay } from '../src/domain/localDate';
import { MOST_KEPT, withSchedule } from '../src/domain/schedule';
import { habitStats, recentStreak, weekdayCounts } from '../src/domain/stats';
import { d, habit, logOf, openApp, withSkips } from './helpers';

const daily: Schedule = { type: 'daily' };
const mwf: Schedule = { type: 'weekdays', days: [1, 3, 5] };
const weekly = (times: number): Schedule => ({ type: 'weekly', times });
const days = (from: string, to: string) => eachDay(d(from), d(to));
/** Since Monday 2 November 2026. */
const since = (schedule: Schedule, change: Partial<Habit> = {}) => habit({ createdOn: d('2026-11-02'), schedule, ...change });
const stats = (h: Habit, log: ReturnType<typeof logOf>, today: string) => habitStats(h, log, d(today), 1);

describe('changing how often', () => {
  test('days before the change keep their schedule, and days from it on get the new one', () => {
    const h = withSchedule(since(mwf), daily, d('2026-12-10'));
    expect(h).toMatchObject({ schedule: daily, past: [{ schedule: mwf, until: '2026-12-09' }] });
    expect(isDue(h, d('2026-12-08'))).toBe(false);
    expect(isDue(h, d('2026-12-10'))).toBe(true);
    const dueOn = (day: string) => habitsOn([h], new Map(), d(day), 1).due.length;
    expect([dueOn('2026-12-08'), dueOn('2026-12-09'), dueOn('2026-12-10')]).toEqual([0, 1, 1]);
  });

  test('a streak made on set days is not broken by the days between, once it is every day', () => {
    const before = since(mwf);
    const log = logOf(...days('2026-11-02', '2026-12-09').filter((day) => isDue(before, day)));
    const was = stats(before, log, '2026-12-10').streak;
    expect(was).toBe(17);
    const h = withSchedule(before, daily, d('2026-12-10'));
    expect(stats(h, log, '2026-12-10')).toMatchObject({ streak: was, bestStreak: was, missed: 0 });
    expect(recentStreak(h, log, d('2026-11-30'), d('2026-12-10'), 1).streak).toBe(5);
  });

  test('a day that was missed stays missed when it is asked for less often', () => {
    const log = logOf(...days('2026-11-02', '2026-12-09').filter((day) => day !== '2026-12-08'));
    const h = withSchedule(since(daily), mwf, d('2026-12-10'));
    expect(stats(h, log, '2026-12-10')).toMatchObject({ streak: 1, bestStreak: 36, missed: 1 });
  });

  test('what was done on the day of the change still counts', () => {
    // A Thursday, which the new schedule does not ask for.
    const log = logOf(...days('2026-12-01', '2026-12-10'));
    const before = since(daily, { createdOn: d('2026-12-01') });
    const h = withSchedule(before, mwf, d('2026-12-10'));
    expect(stats(h, log, '2026-12-10').streak).toBe(stats(before, log, '2026-12-10').streak);
    expect(weekdayCounts(h, log, d('2026-12-10'), 1).reduce((sum, { done }) => sum + done, 0)).toBe(10);
  });

  test('changing it several times in a day keeps one past, and changing it back keeps none', () => {
    const today = d('2026-12-10');
    const once = withSchedule(since(daily), mwf, today);
    const twice = withSchedule(once, weekly(3), today);
    expect(twice).toMatchObject({ schedule: weekly(3), past: [{ schedule: daily, until: '2026-12-09' }] });
    expect(withSchedule(twice, daily, today)).toMatchObject({ schedule: daily, past: [] });
    expect(withSchedule(twice, weekly(3), addDays(today, 5))).toBe(twice);
    expect(withSchedule(twice, daily, addDays(today, 5)).past).toHaveLength(2);
  });

  test('however often it changes, it still fits in the online backup', () => {
    let h = since(daily, { name: 'x'.repeat(40), cue: 'x'.repeat(60), unit: 'x'.repeat(12), id: 'x'.repeat(36), categoryId: 'x'.repeat(36) });
    for (let i = 1; i <= 60; i++) h = withSchedule(h, i % 2 ? { type: 'weekdays', days: [0, 1, 2, 3, 4, 5, 6] } : { type: 'weekdays', days: [1, 2, 3, 4, 5, 6] }, addDays(h.createdOn, i));
    expect(h.past).toHaveLength(MOST_KEPT);
    expect(h.past!.at(-1)!.until).toBe(addDays(h.createdOn, 59));
    expect(JSON.stringify(h).length).toBeLessThan(2000);
  });

  test('a habit made today has no past to keep', () => {
    expect(withSchedule(habit({ createdOn: d('2026-12-10') }), mwf, d('2026-12-10'))).not.toHaveProperty('past');
  });
});

describe('between days and weeks', () => {
  test('from every day to a few times a week, full weeks were kept and others were not', () => {
    const log = logOf(...days('2026-11-02', '2026-12-09').filter((day) => day !== '2026-11-10'));
    const h = withSchedule(since(daily), weekly(3), d('2026-12-10'));
    // Three full weeks, and this one with three days done.
    expect(stats(h, log, '2026-12-10')).toMatchObject({ period: 'week', streak: 4, bestStreak: 4, missed: 1 });
  });

  test('from a few times a week to every day, the days off in between are not held against it', () => {
    const log = logOf('2026-11-02', '2026-11-04', '2026-11-07', '2026-11-10', '2026-11-11', '2026-11-13', '2026-11-16');
    const h = withSchedule(since(weekly(3)), daily, d('2026-11-18'));
    expect(stats(h, log, '2026-11-18')).toMatchObject({ period: 'day', streak: 7, missed: 0 });
  });

  test('a week that fell short is still one miss', () => {
    const log = logOf('2026-11-02', '2026-11-09', '2026-11-11', '2026-11-13');
    const h = withSchedule(since(weekly(3)), daily, d('2026-11-16'));
    expect(stats(h, log, '2026-11-16')).toMatchObject({ streak: 3, missed: 1 });
  });

  test('more times a week does not undo the weeks that asked for fewer', () => {
    const log = logOf(...days('2026-11-02', '2026-12-06').filter((_, i) => i % 7 < 2));
    const h = withSchedule(since(weekly(2)), weekly(5), d('2026-12-07'));
    expect(stats(h, log, '2026-12-08')).toMatchObject({ streak: 5, missed: 0 });
  });

  test('a skipped week of an old schedule is left out', () => {
    const log = withSkips(logOf(...days('2026-11-02', '2026-11-08'), ...days('2026-11-16', '2026-11-22')), ...days('2026-11-09', '2026-11-15'));
    const h = withSchedule(since(daily), weekly(1), d('2026-11-23'));
    expect(stats(h, log, '2026-11-23')).toMatchObject({ streak: 2, missed: 0 });
  });
});

test('without a change, nothing is counted differently', () => {
  for (const schedule of [daily, mwf, weekly(3)])
    for (let seed = 1; seed < 40; seed++) {
      const log = logOf(...days('2026-10-20', '2026-12-10').filter((_, i) => (i * i * seed + i * 5) % 11 > 3));
      const plain = since(schedule);
      // A change so long ago that no day falls before it.
      const changed = { ...plain, past: [{ schedule: weekly(7), until: d('2020-01-01') }] };
      expect(stats(changed, log, '2026-12-10')).toEqual(stats(plain, log, '2026-12-10'));
    }
});

test('an edit saves the past, and a backup brings it back', async () => {
  const today = d('2026-12-10');
  const { repo, service } = openApp();
  const h = habit();
  await repo.replaceAll({ habits: [h], entries: [], categories: [] });
  await service.edit(h, { ...h, name: 'Lift' }, today);
  expect((await repo.readAll()).habits[0]).not.toHaveProperty('past');
  await service.edit(h, { ...h, schedule: mwf }, today);
  const saved = await repo.readAll();
  expect(saved.habits[0]).toMatchObject({ name: 'Lift', schedule: mwf, past: [{ schedule: daily, until: '2026-12-09' }] });
  expect(readBackup(writeBackup(saved, new Date()))).toEqual(saved);
});

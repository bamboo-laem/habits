import { describe, expect, test } from 'vitest';
import { validateDraft } from '../src/domain/habit';
import { habitStats, recentStreak, weekdayCounts } from '../src/domain/stats';
import { addDays, eachDay } from '../src/domain/localDate';
import { d, habit, logOf } from './helpers';

const today = d('2026-12-24'); // a Thursday
const stats = (h = habit(), log = logOf()) => habitStats(h, log, today, 1);

describe('daily streaks', () => {
  test('an undone today does not break the streak', () => {
    expect(stats(habit(), logOf('2026-12-21', '2026-12-22', '2026-12-23')).streak).toBe(3);
  });
  test('doing today extends it', () => {
    expect(stats(habit(), logOf('2026-12-23', '2026-12-24')).streak).toBe(2);
  });
  test('a missed yesterday ends it but the best streak stays', () => {
    const s = stats(habit(), logOf('2026-12-10', '2026-12-11', '2026-12-12', '2026-12-22'));
    expect(s).toMatchObject({ streak: 0, bestStreak: 3, completions: 4 });
  });
  test('partial amounts do not count', () => {
    const log = logOf('2026-12-23');
    log.set(today, { habitId: 'h1', date: today, value: 4, target: 8 });
    expect(stats(habit(), log).streak).toBe(1);
  });
  test('raising the target does not undo past days', () => {
    expect(stats(habit({ kind: 'amount', target: 50 }), logOf('2026-12-23')).streak).toBe(1);
  });
});

test('days off do not break a weekday streak', () => {
  const h = habit({ schedule: { type: 'weekdays', days: [1, 3, 5] } });
  expect(stats(h, logOf('2026-12-18', '2026-12-21', '2026-12-23')).streak).toBe(3);
});

describe('times-a-week streaks', () => {
  const h = habit({ schedule: { type: 'weekly', times: 2 } });
  test('count weeks and leave this week open', () => {
    const s = stats(h, logOf('2026-12-08', '2026-12-10', '2026-12-15', '2026-12-20', '2026-12-22'));
    expect(s).toMatchObject({ streak: 2, period: 'week', missed: 0 });
  });
  test('a full week short of the goal is missed', () => {
    expect(stats(h, logOf('2026-12-08', '2026-12-10', '2026-12-15'))).toMatchObject({ streak: 0, bestStreak: 1, missed: 1 });
  });
});

test('missed days, kept rate and start date', () => {
  const h = habit({ createdOn: d('2026-12-21') });
  expect(stats(h, logOf('2026-12-22'))).toMatchObject({ missed: 2, keptRate: 1 / 3, daysSinceStart: 4 });
  expect(stats(habit({ createdOn: today }))).toMatchObject({ missed: 0, keptRate: null, daysSinceStart: 1 });
  expect(stats(h, logOf('2026-12-20')).daysSinceStart).toBe(5);
});

test('weekday counts leave out an unfinished today', () => {
  const counts = weekdayCounts(habit({ createdOn: d('2026-12-17') }), logOf('2026-12-17'), today, 1);
  expect(counts[3]).toEqual({ weekday: 4, done: 1, of: 1 });
  expect(counts[0]).toEqual({ weekday: 1, done: 0, of: 1 });
});

test('drafts are validated', () => {
  expect(validateDraft(habit())).toEqual({});
  expect(Object.keys(validateDraft(habit({ name: ' ', kind: 'amount', target: NaN, step: 0 }))).sort())
    .toEqual(['name', 'step', 'target', 'unit']);
  expect(validateDraft(habit({ schedule: { type: 'weekdays', days: [] } })).schedule).toBeTruthy();
});

describe('streaks from recent days', () => {
  const from = d('2026-12-07');
  const old = habit({ createdOn: d('2020-01-01') });
  test('older days are not needed once there is a miss', () => {
    expect(recentStreak(old, logOf('2026-12-22', '2026-12-23'), from, today, 1)).toMatchObject({ streak: 2, mayBeLonger: false });
  });
  test('an unbroken window asks for more', () => {
    const log = logOf(...eachDay(from, addDays(today, -1)));
    expect(recentStreak(old, log, from, today, 1)).toMatchObject({ streak: 17, mayBeLonger: true });
  });
  test('a new habit has nothing older to ask for', () => {
    expect(recentStreak(habit({ createdOn: today }), logOf(), from, today, 1)).toMatchObject({ streak: 0, mayBeLonger: false });
  });
});

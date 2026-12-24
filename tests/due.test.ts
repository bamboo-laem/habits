import { describe, expect, test } from 'vitest';
import { isBackupDue } from '../src/application/backupDue';
import { dueHabits } from '../src/domain/due';
import type { Habit } from '../src/domain/habit';
import { doneInLast30, habitStatus } from '../src/domain/status';
import { d, habit, logOf } from './helpers';

const today = d('2026-12-24'); // a Thursday
const isShown = (h: Habit, log = logOf(), date = today) => dueHabits([h], new Map([[h.id, log]]), date, 1).length === 1;

describe('which habits are due', () => {
  const weekly = habit({ schedule: { type: 'weekly', times: 2 } });
  test('a weekly habit leaves once its week is met, but not on the day that met it', () => {
    expect(isShown(weekly, logOf('2026-12-21'))).toBe(true);
    expect(isShown(weekly, logOf('2026-12-21', '2026-12-22'))).toBe(false);
    expect(isShown(weekly, logOf('2026-12-21', '2026-12-24'))).toBe(true);
    expect(isShown(weekly, logOf('2026-12-21', '2026-12-22', '2026-12-24'))).toBe(true);
  });
  test('last week does not count towards this one', () => {
    expect(isShown(weekly, logOf('2026-12-19', '2026-12-20'))).toBe(true);
  });
  test('chosen weekdays', () => {
    expect(isShown(habit({ schedule: { type: 'weekdays', days: [4] } }))).toBe(true);
    expect(isShown(habit({ schedule: { type: 'weekdays', days: [5] } }))).toBe(false);
  });
  test('a habit is not due before it was created unless that day has an entry', () => {
    expect(isShown(habit(), logOf(), d('2026-11-30'))).toBe(false);
    expect(isShown(habit(), logOf('2026-11-30'), d('2026-11-30'))).toBe(true);
  });
  test('archived habits are not due, and habits without entries can be', () => {
    expect(dueHabits([habit({ archived: true }), habit({ id: 'h2' })], new Map(), today, 1).map((h) => h.id)).toEqual(['h2']);
  });
});

test('done in the last 30 days includes today and the 29 before it', () => {
  expect(doneInLast30(logOf('2026-11-24', '2026-11-25', '2026-12-24'), today)).toBe(2);
});

test('the status shows the streak, or else what was done lately', () => {
  const log = logOf('2026-12-20', '2026-12-23');
  expect(habitStatus(habit(), log, 2, today, 1)).toEqual({ type: 'streak', count: 2, period: 'day' });
  expect(habitStatus(habit(), log, 1, today, 1)).toEqual({ type: 'last30', done: 2, of: 24 });
  const weekly = habit({ schedule: { type: 'weekly', times: 3 } });
  expect(habitStatus(weekly, log, 1, today, 1)).toEqual({ type: 'week', done: 1, times: 3 });
  expect(habitStatus(weekly, log, 4, today, 1)).toEqual({ type: 'streak', count: 4, period: 'week' });
});

test('a backup is due after three logged days, then a week after the last if anything was logged since', () => {
  const due = (last: string | null, ...days: string[]) =>
    isBackupDue(last && new Date(`${last}T12:00`).toISOString(), new Map([['h1', logOf(...days)]]), today);
  expect(due(null, '2026-12-23', '2026-12-24')).toBe(false);
  expect(due(null, '2026-12-22', '2026-12-23', '2026-12-24')).toBe(true);
  expect(due('2026-12-17', '2026-12-24')).toBe(false);
  expect(due('2026-12-16', '2026-12-24')).toBe(true);
  expect(due('2026-12-16', '2026-12-16')).toBe(false);
});

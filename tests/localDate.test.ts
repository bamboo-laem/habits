import { expect, test } from 'vitest';
import { addDays, addMonths, daysBetween, eachDay, isLocalDate, localDateOf, startOfWeek } from '../src/domain/localDate';
import { d } from './helpers';

test('a check-in just before midnight belongs to that local day', () => {
  expect(localDateOf(new Date(2026, 11, 24, 23, 59))).toBe('2026-12-24');
  expect(localDateOf(new Date(2026, 11, 25, 0, 1))).toBe('2026-12-25');
});
test('day arithmetic crosses months, leap days and clock changes', () => {
  expect(addDays(d('2026-12-31'), 1)).toBe('2027-01-01');
  expect(addDays(d('2028-02-28'), 1)).toBe('2028-02-29');
  expect(daysBetween(d('2026-01-01'), d('2027-01-01'))).toBe(365);
  expect(eachDay(d('2026-03-28'), d('2026-03-30'))).toEqual(['2026-03-28', '2026-03-29', '2026-03-30']);
  expect(addMonths(d('2026-12-01'), 1)).toBe('2027-01-01');
});
test('weeks start on Monday or Sunday', () => {
  expect(startOfWeek(d('2026-12-27'), 1)).toBe('2026-12-21');
  expect(startOfWeek(d('2026-12-27'), 0)).toBe('2026-12-27');
});
test('impossible dates are rejected', () => {
  expect(isLocalDate('2026-02-30')).toBe(false);
  expect(isLocalDate('24/12/2026')).toBe(false);
});

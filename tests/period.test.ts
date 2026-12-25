import { expect, test } from 'vitest';
import { rangeOf } from '../src/domain/period';
import { d } from './helpers';

const today = d('2026-12-25');

test.each([
  ['week', 0, '2026-12-19', '2026-12-25'],
  ['week', 1, '2026-12-12', '2026-12-18'],
  ['twoWeeks', 0, '2026-12-12', '2026-12-25'],
  ['twoWeeks', 2, '2026-11-14', '2026-11-27'],
  ['month', 0, '2026-12-01', '2026-12-31'],
  ['month', 10, '2026-02-01', '2026-02-28'],
  ['month', 12, '2025-12-01', '2025-12-31'],
  ['year', 0, '2026-01-01', '2026-12-31'],
  ['year', 2, '2024-01-01', '2024-12-31'],
] as const)('%s, %i back', (period, back, from, to) => expect(rangeOf(period, today, back)).toEqual({ from, to }));

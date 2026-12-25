import { expect, test } from 'vitest';
import { quickAmounts } from '../src/domain/quickAmounts';

test.each([
  [60, 8, [5, 15, 30]], [1000, 125, [100, 250, 500]], [8000, 1000, [1000, 2000, 4000]], [8, 1, [1, 2, 4]], [20, 5, [2, 5, 10]],
  [2, 1, [1]], [1, 1, []], [2.5, 0.5, [0.25, 0.5, 1]],
] as const)('a goal of %d with steps of %d', (target, step, amounts) => {
  const found = quickAmounts(target, step);
  expect(found).toEqual([...amounts]);
});

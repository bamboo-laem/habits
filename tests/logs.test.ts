import 'fake-indexeddb/auto';
import { expect, test, vi } from 'vitest';
import { watchLogs } from '../src/application/watchLogs';
import type { Logs } from '../src/domain/habit';
import { addDays } from '../src/domain/localDate';
import { d, habit, openApp } from './helpers';

const today = d('2026-12-24');

test('logging today at 60 habits reads one day and changes one log', async () => {
  const { repo, service } = openApp();
  const habits = Array.from({ length: 60 }, (_, i) => habit({ id: `h${i}`, order: i }));
  const entries = habits.flatMap(({ id }) =>
    Array.from({ length: 40 }, (_, i) => ({ habitId: id, date: addDays(today, -i - 1), value: 1, target: 1 })));
  await repo.replaceAll({ habits, entries, categories: [] });

  const read: number[] = [];
  const watchBetween = repo.watchBetween.bind(repo);
  vi.spyOn(repo, 'watchBetween').mockImplementation((from, to) => (onData, onError) =>
    watchBetween(from, to)((rows) => { read.push(rows.length); onData(rows); }, onError));
  const seen: Logs[] = [];
  const stop = watchLogs(repo, addDays(today, -34), today)((logs) => seen.push(logs), (error) => { throw error; });
  await expect.poll(() => seen.length).toBe(1);
  expect(read.sort((a, b) => a - b)).toEqual([0, 60 * 34]);
  read.length = 0;

  await service.toggle(habits[0]!, today);
  await expect.poll(() => seen.at(-1)!.get('h0')!.has(today)).toBe(true);
  await service.toggle(habits[1]!, today);
  await expect.poll(() => seen.at(-1)!.get('h1')!.has(today)).toBe(true);
  await service.toggle(habits[0]!, today);
  await expect.poll(() => seen.at(-1)!.get('h0')!.has(today)).toBe(false);
  expect(read).toEqual([1, 2, 1]);
  expect(seen.at(-1)!.get('h2')).toBe(seen[0]!.get('h2'));
  expect(seen.at(-1)!.get('h1')).toBe(seen.at(-2)!.get('h1'));

  await service.toggle(habits[2]!, addDays(today, -1));
  await expect.poll(() => seen.at(-1)!.get('h2')!.size).toBe(33);
  expect(seen.at(-1)!.get('h1')).toBe(seen.at(-2)!.get('h1'));
  expect(seen.at(-1)!.get('h1')!.has(today)).toBe(true);
  stop();
});

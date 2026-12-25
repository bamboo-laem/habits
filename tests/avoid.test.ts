import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import { readBackup } from '../src/application/backup';
import { contentOfHabit } from '../src/application/online/merge';
import { habitOf } from '../src/application/online/readContent';
import { writeBackup } from '../src/application/writeBackup';
import { avoidName, daysOf, daysOfAll, isSlip } from '../src/domain/avoid';
import { habitsOn } from '../src/domain/due';
import { isDone, type HabitDraft } from '../src/domain/habit';
import { addDays } from '../src/domain/localDate';
import { habitStats, recentStreak, weekdayCounts } from '../src/domain/stats';
import { d, firstOf, habit, logOf, openApp, withSkips } from './helpers';

const today = d('2026-12-24');
const start = d('2026-12-01');
const avoided = habit({ avoid: true, createdOn: start });
/** Slips are saved like days on which it happened. */
const daysWith = (slips: string[], skips: string[] = []) => daysOf(avoided, withSkips(logOf(...slips), ...skips), start, today);

describe('days of something to avoid', () => {
  test('without a slip every day since the start is kept, today included', () => {
    const days = daysWith([]);
    expect(days.size).toBe(24);
    expect(habitStats(avoided, days, today, 1)).toMatchObject({ streak: 24, bestStreak: 24, completions: 24, missed: 0, keptRate: 1 });
  });
  test('a slip ends the streak, on the day itself too', () => {
    expect(habitStats(avoided, daysWith(['2026-12-20']), today, 1)).toMatchObject({ streak: 4, bestStreak: 19, missed: 1 });
    const days = daysWith([today]);
    expect(isSlip(days.get(today))).toBe(true);
    expect(isDone(days.get(today))).toBe(false);
    expect(habitStats(avoided, days, today, 1)).toMatchObject({ streak: 0, bestStreak: 23, missed: 1 });
    expect(weekdayCounts(avoided, days, today, 1).find(({ weekday }) => weekday === 4)).toMatchObject({ done: 3, of: 4 });
  });
  test('a skipped day neither breaks nor extends it', () => {
    expect(habitStats(avoided, daysWith([], ['2026-12-10']), today, 1)).toMatchObject({ streak: 23, missed: 0 });
  });
  test('nothing counts before it was added or after today', () => {
    const days = daysOf(avoided, logOf('2026-11-20'), d('2026-11-01'), today);
    expect([...days.keys()].sort()).toEqual([...days.keys()]);
    expect([[...days.keys()][0], [...days.keys()].at(-1)]).toEqual([start, today]);
    expect(habitsOn([avoided], new Map([['h1', days]]), d('2026-11-30'), 1).due).toEqual([]);
  });
  test('a streak that reaches past the recent weeks is counted from all days', () => {
    const old = habit({ avoid: true, createdOn: d('2025-01-01') });
    const from = d('2026-11-16');
    expect(recentStreak(old, daysOf(old, new Map(), from, today), from, today, 1).mayBeLonger).toBe(true);
    expect(habitStats(old, daysOf(old, new Map(), old.createdOn, today), today, 1).streak).toBe(723);
  });
  test('other habits keep the same log', () => {
    const other = habit({ id: 'x' });
    const log = logOf('2026-12-02');
    expect(daysOf(other, log, start, today)).toBe(log);
    const logs = new Map([['x', log]]);
    expect(daysOfAll([other], logs, start, today)).toBe(logs);
    expect(daysOfAll([other, avoided], logs, start, today).get('x')).toBe(log);
  });
});

test.each([
  ['Junk food', 'No junk food'], [' Smoking ', 'No smoking'], ['TikTok', 'No TikTok'], ['TV after 10', 'No TV after 10'], ['Été', 'No été'],
  ['No sugar', 'No sugar'], ['no sugar', 'no sugar'], ["Don't snack", "Don't snack"], ['Nothing sweet', 'No nothing sweet'], ['', ''],
])('%j is shown as %j', (typed, shown) => expect(avoidName(typed)).toBe(shown));

describe('saving', () => {
  const draft: HabitDraft = { name: 'No junk food', icon: 'avoid', kind: 'check', unit: '', target: 1, step: 1, schedule: { type: 'daily' }, display: 'grid', avoid: true };

  test('a tap saves a slip, a second one takes it back, and a skipped day goes back to kept', async () => {
    const { repo, service } = openApp();
    await service.create([draft], today);
    const [made] = await firstOf(repo.watchHabits);
    expect(made).toMatchObject({ avoid: true });
    const yesterday = addDays(today, -1);
    await service.toggle(made!, yesterday);
    expect(await repo.readLog(made!.id)).toEqual([{ habitId: made!.id, date: yesterday, value: 1, target: 1 }]);
    await service.toggle(made!, yesterday);
    expect(await repo.readLog(made!.id)).toEqual([]);
    await service.setSkipped(made!, yesterday, true);
    await service.toggle(made!, yesterday);
    expect(await repo.readLog(made!.id)).toEqual([]);
  });

  test('an edit cannot turn a habit into something to avoid, or back', async () => {
    const { repo, service } = openApp();
    await service.create([draft, { ...draft, name: 'Gym', avoid: undefined }], today);
    const [first, second] = await firstOf(repo.watchHabits);
    expect(second).not.toHaveProperty('avoid');
    await service.edit(first!, { ...draft, name: 'No sweets', avoid: undefined }, today);
    await service.edit(second!, { ...draft, name: 'Gym again' }, today);
    const after = await firstOf(repo.watchHabits);
    expect(after[0]).toMatchObject({ name: 'No sweets', avoid: true });
    expect(after[1]!.avoid).toBeUndefined();
  });

  test('it cannot be counted by the week', async () => {
    const { service } = openApp();
    await expect(service.create([{ ...draft, schedule: { type: 'weekly', times: 3 } }], today)).rejects.toThrow('not valid');
  });

  test('backups, files from before it, and the online backup all keep what it is', () => {
    const saved = { habits: [avoided, habit({ id: 'x' })], entries: [...logOf('2026-12-03').values()], categories: [] };
    const text = writeBackup(saved, new Date());
    expect(JSON.parse(text)).toMatchObject({ version: 5 });
    expect(readBackup(text)).toEqual(saved);
    const older = { ...saved, habits: [habit()] };
    expect(readBackup(JSON.stringify({ app: 'habit-tracker', version: 3, exportedAt: '', ...older }))).toEqual(older);
    expect(habitOf('h1', contentOfHabit(avoided))).toEqual(avoided);
    expect(contentOfHabit(habit())).not.toHaveProperty('avoid');
  });
});

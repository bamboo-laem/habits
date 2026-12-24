import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { habitStats } from '../src/domain/stats';
import { daysOffProblem } from '../src/domain/timeOff';
import { d, habit, logOf, openApp } from './helpers';

const [from, to] = [d('2026-12-10'), d('2026-12-13')];

async function withHabits() {
  const app = openApp();
  const gym = habit();
  // Thursdays only. The 10th is one.
  const read = habit({ id: 'h2', name: 'Read', order: 1, schedule: { type: 'weekdays', days: [4] } });
  await app.repo.addHabits(() => [gym, read]);
  await app.repo.updateEntry('h1', d('2026-12-11'), () => [...logOf('2026-12-11').values()][0]!);
  const days = async () => (await app.repo.readAll()).entries.map(({ habitId, date, skipped }) => `${habitId} ${date.slice(8)}${skipped ? ' skipped' : ''}`).sort();
  return { ...app, gym, read, days };
}

test('days off skip what is due, and leave what was logged', async () => {
  const { service, gym, read, days } = await withHabits();
  const done = await service.skipDays([gym, read], from, to);
  expect(await days()).toEqual(['h1 10 skipped', 'h1 11', 'h1 12 skipped', 'h1 13 skipped', 'h2 10 skipped']);
  await service.undoSkipDays(done);
  expect(await days()).toEqual(['h1 11']);
});

test('undoing days off keeps an older skip, and a day that was logged since', async () => {
  const { service, gym, days } = await withHabits();
  await service.setSkipped(gym, d('2026-12-10'), true);
  const done = await service.skipDays([gym], from, to);
  await service.toggle(gym, d('2026-12-12'));
  await service.undoSkipDays(done);
  expect(await days()).toEqual(['h1 10 skipped', 'h1 11', 'h1 12']);
});

test('skips can be taken back for a stretch of days, and that can be undone', async () => {
  const { service, gym, read, days } = await withHabits();
  await service.skipDays([gym, read], from, to);
  const before = await days();
  const back = await service.unskipDays([gym], d('2026-12-12'), to);
  expect(await days()).toEqual(['h1 10 skipped', 'h1 11', 'h2 10 skipped']);
  await service.undoUnskipDays(back);
  expect(await days()).toEqual(before);
});

test('archived habits and days before a habit began are left alone', async () => {
  const { service, gym, read, days } = await withHabits();
  await service.skipDays([{ ...gym, createdOn: d('2026-12-13') }, { ...read, archived: true }], from, to);
  expect(await days()).toEqual(['h1 11', 'h1 13 skipped']);
});

test('if one day cannot be saved, none is', async () => {
  const { service, db, gym, days } = await withHabits();
  let count = 0;
  db.table('entries').hook('creating', () => { if (++count === 2) throw new Error('disk full'); });
  await expect(service.skipDays([gym], from, to)).rejects.toThrow();
  expect(await days()).toEqual(['h1 11']);
});

test('a streak goes on after days off, also ones that were planned ahead', async () => {
  const { service, repo, gym } = await withHabits();
  await service.skipDays([gym], d('2026-12-12'), d('2026-12-31'));
  await service.toggle(gym, d('2026-12-10'));
  const log = new Map((await repo.readLog('h1')).map((entry) => [entry.date, entry]));
  expect(habitStats({ ...gym, createdOn: d('2026-12-10') }, log, d('2026-12-25'), 1)).toMatchObject({ streak: 2, missed: 0, keptRate: 1 });
});

test('days off need two days in order, and at most a year', () => {
  expect(daysOffProblem('2026-12-10', '2026-12-10')).toBeNull();
  expect(daysOffProblem('', '2026-12-10')?.field).toBe('first');
  expect(daysOffProblem('2026-12-10', '')?.field).toBe('last');
  expect(daysOffProblem('2026-12-10', '2026-12-09')?.field).toBe('last');
  expect(daysOffProblem('2026-01-01', '2027-01-01')).toBeNull();
  expect(daysOffProblem('2026-01-01', '2027-01-02')?.text).toBe('Choose at most a year.');
});

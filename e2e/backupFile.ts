import { expect, type Page } from '@playwright/test';
import { writeBackup } from '../src/application/writeBackup';
import type { Snapshot } from '../src/application/ports';
import type { Entry, Habit } from '../src/domain/habit';
import { addDays, localDateOf } from '../src/domain/localDate';
import { closeSheets, openRow } from './app';

/** Made-up habits with about 80% of days done, except the first, which has never been missed. */
export function madeUpBackup(habitCount: number, days: number) {
  const today = localDateOf(new Date());
  const createdOn = addDays(today, -days);
  const habits = Array.from({ length: habitCount }, (_, i): Habit => {
    const amount = i % 3 === 2;
    return {
      id: `h${i}`, name: `Habit ${i + 1}`, icon: 'sun', wave: i / habitCount, kind: amount ? 'amount' : 'check',
      unit: amount ? 'pages' : '', target: amount ? 20 : 1, step: amount ? 5 : 1, schedule: { type: 'daily' },
      display: amount ? 'bars' : 'grid', createdOn, order: i, archived: false, categoryId: null, cue: '',
    };
  });
  const entries = habits.flatMap((habit, h) =>
    Array.from({ length: days }, (_, i): Entry => ({ habitId: habit.id, date: addDays(createdOn, i), value: habit.target, target: habit.target }))
      .filter((_, i) => h === 0 || (i * 7 + h * 3) % 5 !== 0));
  return { habits, entries, json: writeBackup({ habits, entries, categories: [] } satisfies Snapshot, new Date()) };
}

export async function restore(page: Page, json: string) {
  await page.goto('./#/settings');
  await openRow(page, 'Backup file');
  await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await page.getByText('Backup restored').waitFor({ timeout: 60_000 });
  await expect(page.getByRole('dialog')).toHaveCount(1, { timeout: 60_000 });
  await closeSheets(page);
  await page.goto('./#/');
}

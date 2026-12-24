import type { Page } from '@playwright/test';
import { addDays, localDateOf } from '../src/domain/localDate';
import { closeSheets, expect, lamp, openRow, test } from './app';
import { madeUpBackup, restore } from './backupFile';

const settings = (page: Page) => page.getByRole('link', { name: 'Settings' }).click();

test('large text is larger, stays after a restart, and gives Progress one week at a time', async ({ page }) => {
  await restore(page, madeUpBackup(3, 40).json);
  const size = () => page.getByText('Habit 1', { exact: true }).first().evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  const before = await size();
  await settings(page);
  await openRow(page, 'Text size');
  await page.getByRole('button', { name: 'Large' }).click();
  await closeSheets(page);
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await page.reload();
  await expect(lamp(page, 'Habit 1')).toBeVisible();
  expect(await size()).toBeGreaterThan(before * 1.2);
  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(page.getByRole('img', { name: '6 days done of 7' })).toBeVisible();
  await page.getByRole('button', { name: 'One week back' }).click();
  await expect(page.getByRole('img', { name: '7 days done of 7' })).toBeVisible();
});

test('make a palette, use it, and change it again', async ({ page }) => {
  await restore(page, madeUpBackup(3, 5).json);
  await settings(page);
  await openRow(page, 'Colors');
  await page.getByRole('button', { name: 'Make my own colors' }).click();
  const sheet = page.getByRole('dialog', { name: 'My colors' });
  await sheet.getByRole('button', { name: 'Dusk' }).click();
  await expect(sheet.getByLabel(/^Color \d$/)).toHaveCount(6);
  await sheet.getByLabel('Color 1').fill('#00ff00');
  for (let i = 0; i < 3; i++) await sheet.getByRole('button', { name: 'Remove this color' }).click();
  await expect(sheet.getByLabel(/^Color \d$/)).toHaveCount(3);
  await sheet.getByRole('button', { name: 'Add a color' }).click();
  await sheet.getByLabel('Color 1').fill('#000040');
  await expect(sheet.getByText('Made lighter, to show on black')).toBeVisible();
  await sheet.getByLabel('Color 1').fill('#12fe34');
  await sheet.getByRole('button', { name: 'Use these colors' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'My colors', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Edit my colors' })).toBeVisible();
  await closeSheets(page);
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await page.reload();
  await expect(lamp(page, 'Habit 1')).toBeVisible();
  expect(await page.locator('[data-id="h0"]').evaluate((row) => getComputedStyle(row).getPropertyValue('--wave'))).toContain('#12fe34');
});

test('Progress has no arrows while there is nothing older, and has them for days logged before a habit was added', async ({ page }) => {
  const { habits, entries } = madeUpBackup(1, 40);
  const today = localDateOf(new Date());
  const made = (days: number) => JSON.stringify({
    app: 'habit-tracker', version: 3, exportedAt: new Date().toISOString(), categories: [],
    habits: habits.map((habit) => ({ ...habit, createdOn: addDays(today, -3) })), entries: entries.filter(({ date }) => date > addDays(today, -days)),
  });
  const back = page.getByRole('button', { name: 'Two weeks back' });
  await restore(page, made(10));
  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(page.getByRole('img', { name: '9 days done of 14' })).toBeVisible();
  await expect(back).toHaveCount(0);
  await restore(page, made(20));
  await page.getByRole('link', { name: 'Progress' }).click();
  await back.click();
  await expect(page.getByRole('img', { name: '6 days done of 14' })).toBeVisible();
  await expect(back).toBeDisabled();
  await page.getByRole('button', { name: 'Two weeks forward' }).click();
  await expect(page.getByRole('img', { name: '13 days done of 14' })).toBeVisible();
});

test('a message can be answered while a sheet is open', async ({ page }) => {
  await restore(page, madeUpBackup(2, 5).json);
  await settings(page);
  await openRow(page, 'Categories');
  for (const step of ['make', 'delete']) {
    await page.getByRole('button', { name: step === 'make' ? 'New category' : 'Edit Work' }).click();
    if (step === 'make') await page.getByLabel('Name', { exact: true }).fill('Work');
    await page.getByRole('button', { name: step === 'make' ? 'Save' : 'Delete' }).click();
  }
  await expect(page.getByRole('button', { name: 'Edit Work' })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Edit Work' })).toBeVisible();
});

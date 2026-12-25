import { closeSheets, expect, lamp, test } from './app';
import { madeUpBackup, restore } from './backupFile';

test('add something to avoid, slip, and take it back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add your first habit' }).click();
  const sheet = page.getByRole('dialog', { name: 'New habit' });
  await sheet.getByRole('button', { name: 'Count an amount' }).click();
  await sheet.getByRole('checkbox', { name: 'Something to avoid' }).click();
  for (const name of ['How often?', 'Ideas']) await expect(sheet.getByRole('group', { name })).toBeHidden();
  await expect(sheet.getByRole('button', { name: 'Count an amount' })).toBeHidden();
  await expect(sheet.getByLabel('Goal for a day')).toBeHidden();
  await sheet.getByLabel('What do you want to avoid?').fill('Junk food');
  await expect(sheet.getByText('Shows as “No junk food”')).toBeVisible();
  await sheet.getByRole('button', { name: 'Add habit' }).click();

  const junk = lamp(page, 'No junk food');
  await expect(junk).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('All done')).toBeVisible();
  await junk.click();
  await expect(junk).toContainText('Slipped today');
  await expect(page.getByText('1 to go')).toBeVisible();
  await page.reload();
  await expect(junk).toContainText('Slipped today');
  await junk.click();
  await expect(junk).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'Open No junk food' }).click();
  await expect(page.getByRole('dialog').getByText('Kept every day, unless you slip')).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit habit' });
  await expect(edit.getByRole('group', { name: 'How often?' })).toHaveCount(0);
  await edit.getByLabel('Name').fill('No sweets');
  await edit.getByRole('button', { name: 'Save' }).click();
  await closeSheets(page);
  await expect(lamp(page, 'No sweets')).toHaveAttribute('aria-pressed', 'true');
});

test('days without a slip count, in the streak and in Progress, and a slip in the calendar ends it', async ({ page }) => {
  const { json } = madeUpBackup(2, 60);
  const file = JSON.parse(json) as { habits: { id: string; avoid?: true }[]; entries: { habitId: string }[] };
  file.habits[1]!.avoid = true;
  file.entries = file.entries.filter(({ habitId }) => habitId === 'h0');
  await restore(page, JSON.stringify(file));
  await expect(lamp(page, 'Habit 2')).toContainText('61 days in a row');
  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(page.getByRole('img', { name: '14 days done of 14' })).toBeVisible();

  await page.getByRole('button', { name: 'Open Habit 2' }).click();
  const sheet = page.getByRole('dialog', { name: 'Habit 2' });
  const days = sheet.locator('button[data-state]:enabled');
  await expect(days.last()).toHaveAttribute('data-state', 'done');
  await days.last().click();
  await expect(days.last()).toHaveAttribute('aria-label', /, slipped$/);
  await expect(sheet.locator('dl')).toContainText('0 days');
  await closeSheets(page);
  await expect(page.getByRole('img', { name: '13 days done of 14' })).toHaveCount(2);
});

import type { Page } from '@playwright/test';
import { addIdea, amountOf, closeSheets, expect, lamp, openRow, test } from './app';
import { madeUpBackup, restore } from './backupFile';

const inProgress = (page: Page) => page.getByRole('main', { name: 'Progress' });
const dialog = (page: Page) => page.getByRole('dialog').last();

test('a palette changes every color at once, and is remembered', async ({ page }) => {
  await restore(page, madeUpBackup(3, 20).json);
  await lamp(page, 'Habit 1').click();
  const look = () => page.evaluate(() => {
    const row = document.querySelector('[data-id="h0"]')!;
    const picture = document.querySelector('main b')!;
    return [getComputedStyle(row).getPropertyValue('--wave'), getComputedStyle(picture).backgroundImage];
  });
  const before = await look();
  await page.getByRole('link', { name: 'Settings' }).click();
  await openRow(page, 'Colors');
  const colors = page.getByRole('group', { name: 'Palettes' });
  await expect(colors.getByRole('button')).toHaveCount(11);
  await colors.getByRole('button', { name: 'Moss' }).click();
  await expect(colors.getByRole('button', { name: 'Moss' })).toHaveAttribute('aria-pressed', 'true');
  await expect(colors.getByRole('button', { pressed: true })).toHaveCount(1);
  await closeSheets(page);
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(lamp(page, 'Habit 1')).toBeVisible();
  const after = await look();
  expect(after[0]).toContain('#56764f');
  expect(after[1]).not.toBe(before[1]);
  await page.reload();
  await expect(lamp(page, 'Habit 1')).toBeVisible();
  // The grain of the picture is new each time, but its color is not.
  expect((await look())[0]).toBe(after[0]);
});

test('group habits, fold a group, and find it folded after a reload', async ({ page }) => {
  await page.goto('./');
  await addIdea(page, 'Gym');
  await expect(page.getByRole('button', { name: /of 1 done$/, expanded: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Add a habit' }).click();
  await page.getByLabel('What do you want to do?').fill('Tea');
  await page.getByRole('button', { name: 'Cue and category' }).click();
  await page.getByLabel('Category', { exact: true }).selectOption('New category');
  await page.getByRole('button', { name: 'Add habit', exact: true }).click();
  await expect(page.getByText('Give the category a name.')).toBeVisible();
  await page.getByLabel('Name of the new category').fill('Morning');
  await page.getByRole('button', { name: 'Add habit', exact: true }).click();

  const morning = page.getByRole('button', { name: 'Morning, 0 of 1 done' });
  await expect(morning).toBeVisible();
  await expect(page.getByRole('button', { name: 'No category, 0 of 1 done' })).toBeVisible();
  await morning.click();
  await expect(lamp(page, 'Tea')).toHaveCount(0);
  await expect(page.getByText('2 to go')).toBeVisible();
  await page.reload();
  await expect(morning).toHaveAttribute('aria-expanded', 'false');
  await expect(lamp(page, 'Tea')).toHaveCount(0);
  await expect(lamp(page, 'Gym')).toBeVisible();
  await morning.click();
  await lamp(page, 'Tea').click();
  await expect(page.getByRole('button', { name: 'Morning, 1 of 1 done' })).toBeVisible();

  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(inProgress(page).getByRole('heading', { level: 2 })).toHaveText(['Habits', 'Morning', 'No category']);
});

test('rename, reorder and delete categories, and undo it', async ({ page }) => {
  const { habits, entries } = madeUpBackup(4, 5);
  const categories = ['One', 'Two'].map((name, order) => ({ id: name, name, order }));
  const grouped = habits.map((habit, i) => ({ ...habit, categoryId: categories[i % 2]!.id }));
  await restore(page, JSON.stringify({ app: 'habit-tracker', version: 3, exportedAt: new Date().toISOString(), habits: grouped, entries, categories }));
  await page.getByRole('link', { name: 'Settings' }).click();
  await openRow(page, 'Categories');
  const names = page.getByRole('button', { name: /^Edit / });

  await page.getByRole('button', { name: 'Move Two up' }).click();
  await expect(names).toHaveText([/^Two/, /^One/]);
  await page.getByRole('button', { name: 'Edit One' }).click();
  await page.getByLabel('Name', { exact: true }).fill('two');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('You already have a category with that name.')).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('First');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(names).toHaveText([/^Two/, /^First2 habits/]);

  await page.getByRole('button', { name: 'Edit First' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(names).toHaveText([/^Two/]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(names).toHaveText([/^Two/, /^First2 habits/]);
  await closeSheets(page);
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page.getByRole('button', { name: 'First, 0 of 2 done' })).toBeVisible();
});

test('skip a habit on Today, undo it, and log it after all', async ({ page }) => {
  await restore(page, madeUpBackup(3, 20).json);
  const skip = async () => {
    await page.getByRole('button', { name: 'Open Habit 1' }).click();
    await page.getByRole('button', { name: 'Skip today' }).click();
    await expect(lamp(page, 'Habit 1')).toContainText('Skipped');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await skip();
  await expect(page.getByText('2 to go')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(lamp(page, 'Habit 1')).toContainText('20 days in a row');
  await expect(page.getByText('3 to go')).toBeVisible();

  await skip();
  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(inProgress(page).getByRole('img', { name: '13 days done of 14, 1 skipped' })).toBeVisible();
  await page.getByRole('link', { name: 'Today' }).click();
  await lamp(page, 'Habit 1').click();
  await expect(lamp(page, 'Habit 1')).toHaveAttribute('aria-pressed', 'true');
  await expect(lamp(page, 'Habit 1')).toContainText('21 days in a row');
});

test('skipping a logged day in the calendar can be undone, and the amount comes back', async ({ page }) => {
  await restore(page, madeUpBackup(3, 60).json);
  await page.getByRole('button', { name: 'Open Habit 3' }).click();
  // Last month, so that the days are there whatever today is.
  await page.getByRole('button', { name: 'Previous month' }).click();
  await dialog(page).getByRole('group', { name: 'A tap marks a day' }).getByRole('button', { name: 'Skipped' }).click();
  const label = await dialog(page).getByRole('button', { name: /, 20 pages$/ }).last().getAttribute('aria-label');
  const logged = page.getByRole('button', { name: label!, exact: true });
  const skipped = page.getByRole('button', { name: label!.replace('20 pages', 'skipped'), exact: true });
  await logged.click();
  await expect(skipped).toHaveAttribute('data-state', 'skipped');
  await dialog(page).getByRole('button', { name: 'Undo' }).click();
  await expect(logged).toHaveAttribute('data-state', 'done');
});

test('a cue is optional and does not make a row taller', async ({ page }) => {
  await page.goto('./');
  await addIdea(page, 'Gym');
  const row = page.locator('[data-id]');
  const height = (await row.boundingBox())!.height;
  await page.getByRole('button', { name: 'Open Gym' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Cue: when, or after what?').fill('After work');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(row.getByText('After work')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Gym' })).toHaveAccessibleDescription('After work');
  expect((await row.boundingBox())!.height).toBe(height);
});

test('skip several days at once from Settings, and undo it', async ({ page }) => {
  await restore(page, madeUpBackup(3, 20).json);
  const skipToday = async (which?: string[]) => {
    await page.getByRole('button', { name: 'Skip several days' }).click();
    if (which) {
      await page.getByRole('button', { name: 'Choose', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Choose a habit' })).toBeDisabled();
      for (const name of which) await page.getByRole('checkbox', { name }).click();
    }
    await page.getByRole('button', { name: which ? `Skip ${which.length} habits` : 'Skip 3 habits' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Skip several days' }).click();
  await page.getByLabel('Last day').fill('2020-01-01');
  await page.getByRole('button', { name: 'Skip 3 habits' }).click();
  await expect(page.getByLabel('Last day')).toBeFocused();
  await expect(page.getByText('This is before the first day.')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await skipToday();
  await expect(page.getByText('1 day skipped')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await skipToday(['Habit 2', 'Habit 3']);
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(lamp(page, 'Habit 2')).toContainText('Skipped');
  await expect(amountOf(page, 'Habit 3')).toHaveText('Skipped');
  await expect(page.getByText('1 to go')).toBeVisible();
});

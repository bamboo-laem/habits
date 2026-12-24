import type { Page } from '@playwright/test';
import { addIdea, expect, test } from './app';

const tab = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click();
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const pages = (page: Page) => page.evaluate(() => history.length);

test('moving between screens leaves nothing to swipe to', async ({ page }) => {
  await page.goto('./');
  await addIdea(page, 'Gym');
  const before = await pages(page);
  for (let i = 0; i < 3; i++) {
    await tab(page, 'Progress');
    await expect(heading(page, /–/)).toBeVisible();
    await tab(page, 'Today');
    await expect(heading(page, 'Today')).toBeVisible();
  }
  expect(await pages(page)).toBe(before);
});

test('Settings goes back to where it was opened, also after a restart', async ({ page }) => {
  await page.goto('./');
  await addIdea(page, 'Gym');
  const before = await pages(page);
  await tab(page, 'Settings');
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(heading(page, 'Today')).toBeVisible();
  await tab(page, 'Progress');
  // Both screens have a Settings button, and the hidden one must not be picked.
  await expect(heading(page, /–/)).toBeVisible();
  await tab(page, 'Settings');
  await page.reload();
  await page.getByRole('link', { name: 'Back to Progress' }).click();
  await expect(heading(page, /–/)).toBeVisible();
  expect(await pages(page)).toBe(before);
});

test('a day opened from Progress shows, and Today then starts at today again', async ({ page }) => {
  await page.goto('./');
  await addIdea(page, 'Gym');
  await tab(page, 'Progress');
  await page.getByRole('button', { name: /^Open|^Show/ }).first().waitFor();
  await page.locator('main[aria-label="Progress"] h2:has-text("Habits") + div button').nth(10).click();
  await expect(heading(page, 'Today')).toBeHidden();
  await tab(page, 'Progress');
  await tab(page, 'Today');
  await expect(heading(page, 'Today')).toBeVisible();
});

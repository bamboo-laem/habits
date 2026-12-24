import type { Page } from '@playwright/test';
import { addIdea, expect, test } from './app';

const tab = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click();
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
/** What a swipe does on an iPhone. Resolves to whether there was anywhere to go. */
const swipe = (page: Page, by: 1 | -1) => page.evaluate((step) => new Promise<boolean>((resolve) => {
  addEventListener('popstate', () => resolve(true), { once: true });
  setTimeout(() => resolve(false), 600);
  history.go(step);
}), by);

test('Today is on the left, Progress is on the right, and a swipe stops there', async ({ page }) => {
  await page.goto('./');
  await addIdea(page, 'Gym');
  for (let i = 0; i < 3; i++) {
    await tab(page, 'Progress');
    await expect(heading(page, /–/)).toBeVisible();
    await tab(page, 'Today');
    await expect(heading(page, 'Today')).toBeVisible();
  }
  expect(await swipe(page, 1)).toBe(true);
  await expect(heading(page, /–/)).toBeVisible();
  expect(await swipe(page, 1)).toBe(false);
  await expect(heading(page, /–/)).toBeVisible();
  expect(await swipe(page, -1)).toBe(true);
  await expect(heading(page, 'Today')).toBeVisible();
});

test('Settings goes back to where it was opened, and adds nothing to swipe to', async ({ page }) => {
  await page.goto('./');
  await addIdea(page, 'Gym');
  await tab(page, 'Progress');
  // Both screens have a Settings button, and the hidden one must not be picked.
  await expect(heading(page, /–/)).toBeVisible();
  await tab(page, 'Settings');
  await page.getByRole('link', { name: 'Back to Progress' }).click();
  await expect(heading(page, /–/)).toBeVisible();
  expect(await swipe(page, 1)).toBe(false);
  await tab(page, 'Today');
  await expect(heading(page, 'Today')).toBeVisible();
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

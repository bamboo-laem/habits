import { expect, test, type Page } from '@playwright/test';

// Without the fixture of the other tests, which hides the opening.
const cover = (page: Page) => page.locator('[data-opening]');
const add = (page: Page) => page.getByRole('button', { name: 'Use it in this browser instead' });

test('the opening shows, ends by itself, and lets the app through', async ({ page }) => {
  await page.goto('./');
  await expect(cover(page)).toContainText('Habits');
  await expect(cover(page)).toHaveCount(0, { timeout: 10_000 });
  await add(page).click();
  await expect(page.getByRole('button', { name: 'Add your first habit' })).toBeVisible();
  // Moving around does not bring it back.
  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(cover(page)).toHaveCount(0);
});

test('a tap ends the opening early, without touching what is behind it', async ({ page }) => {
  await page.goto('./');
  await add(page).waitFor();
  await page.evaluate(() => { document.querySelector<HTMLElement>('[data-opening]')?.click(); });
  await expect(cover(page)).toHaveCount(0, { timeout: 1200 });
  await expect(add(page)).toBeVisible();
});

test('someone who asked for less motion goes straight in', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await add(page).waitFor();
  await expect(cover(page)).toHaveCount(0);
});

import type { Page } from '@playwright/test';
import { expect, lamp, test } from './app';
import { madeUpBackup, restore } from './backupFile';

const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
};
const title = (date: Date) => date.toLocaleDateString('en-US', {
  weekday: 'short', month: 'short', day: 'numeric', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
});
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const strip = (page: Page) => page.getByRole('group', { name: 'Choose a day' });
const swipe = (page: Page, weeks: number) => strip(page).evaluate((element, by) => element.scrollBy({ left: by * element.clientWidth, behavior: 'smooth' }), weeks);

test('a swipe over the days goes back a week, and can be logged', async ({ page }) => {
  await restore(page, madeUpBackup(2, 90).json);
  for (const weeks of [1, 2, 3]) {
    await swipe(page, -1);
    await expect(heading(page, title(daysAgo(7 * weeks)))).toBeVisible();
  }
  await expect(lamp(page, 'Habit 1')).toHaveAttribute('aria-pressed', 'true');
  await lamp(page, 'Habit 1').click();
  await expect(lamp(page, 'Habit 1')).toHaveAttribute('aria-pressed', 'false');

  await swipe(page, 1);
  await expect(heading(page, title(daysAgo(14)))).toBeVisible();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(heading(page, 'Today')).toBeVisible();
  await expect(strip(page).getByRole('button', { name: /done$/, pressed: true })).toBeInViewport();
});

test('a swipe that starts the moment a week has settled is not lost', async ({ page }) => {
  await restore(page, madeUpBackup(2, 90).json);
  await expect(heading(page, 'Today')).toBeVisible();
  await strip(page).evaluate((element) => {
    const title = document.querySelector('h1')!;
    const back = () => element.scrollBy({ left: -element.clientWidth, behavior: 'smooth' });
    const watcher = new MutationObserver(() => { watcher.disconnect(); back(); });
    watcher.observe(title, { subtree: true, childList: true, characterData: true });
    back();
  });
  await expect(heading(page, title(daysAgo(14)))).toBeVisible();
});

test('the calendar jumps to any month and year, and back', async ({ page }) => {
  await restore(page, madeUpBackup(2, 800).json);
  await heading(page, 'Today').getByRole('button').click();
  const sheet = page.getByRole('dialog');
  const far = daysAgo(730);
  await sheet.getByRole('button', { name: String(new Date().getFullYear()) }).click();
  for (let year = new Date().getFullYear(); year > far.getFullYear(); year--) await sheet.getByRole('button', { name: 'Previous year' }).click();
  await sheet.getByRole('button', { name: far.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) }).click();
  await sheet.getByRole('button', { name: new RegExp(`${far.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}, \\d of 2 done`) }).click();
  await expect(sheet).toHaveCount(0);
  await expect(heading(page, title(far))).toBeVisible();
  await expect(lamp(page, 'Habit 1')).toHaveAttribute('aria-pressed', 'true');
  // The strip has moved along.
  await expect(strip(page).getByRole('button', { pressed: true })).toBeInViewport();

  await page.getByRole('heading', { level: 1 }).getByRole('button').click();
  await sheet.getByRole('button', { name: 'Go to today' }).click();
  await expect(heading(page, 'Today')).toBeVisible();
});

test('a finger on the days moves only the days', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Real touches need the Chrome DevTools protocol.');
  await restore(page, madeUpBackup(2, 30).json);
  const cdp = await page.context().newCDPSession(page);
  const box = (await strip(page).boundingBox())!;
  const y = box.y + box.height / 2;
  const drag = async (from: number, to: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + ((to - from) * i) / 8, y }] });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await drag(60, 320);
  await expect(heading(page, title(daysAgo(7)))).toBeVisible();
  await drag(320, 60);
  await expect(heading(page, 'Today')).toBeVisible();
  // There is nothing after today.
  await drag(320, 60);
  await expect(heading(page, 'Today')).toBeVisible();
  expect(await page.evaluate(() => scrollX)).toBe(0);
});

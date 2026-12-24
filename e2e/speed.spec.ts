import type { Locator } from '@playwright/test';
import { expect, lamp, test } from './app';
import { madeUpBackup, restore } from './backupFile';

/** Taps, and waits until the screen has drawn what `selector` then finds. */
const timeTap = (target: Locator, selector: string) => target.evaluate((element, wanted) => new Promise<number>((resolve) => {
  const start = performance.now();
  const look = () => {
    if (document.querySelector(wanted)?.checkVisibility({ visibilityProperty: true })) requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - start)));
    else requestAnimationFrame(look);
  };
  (element as HTMLElement).click();
  look();
}), selector);

// Budgets are loose, to catch something becoming slow by design rather than a busy machine.
// Usual values in December 2026: open 2 s, taps 110 ms, Progress 200 to 350 ms, history 300 ms.
test('stays fast with 60 habits and 5 years of history', async ({ page }) => {
  test.setTimeout(120_000);
  const { json, entries } = madeUpBackup(60, 1825);
  await restore(page, json);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  await page.reload();
  await expect(page.getByText('60 to go')).toBeVisible();
  const open = await page.evaluate(() => performance.now());
  await expect(lamp(page, 'Habit 1')).toContainText('1,825 days in a row');

  // Runs over the daily safety copy, which starts five seconds after opening.
  const longest = await page.evaluate(() => new Promise<number>((resolve) => {
    const end = performance.now() + 9000;
    let last = performance.now();
    let worst = 0;
    const tick = () => {
      const now = performance.now();
      worst = Math.max(worst, now - last);
      last = now;
      if (now > end) resolve(worst);
      else setTimeout(tick);
    };
    tick();
  }));

  const taps: number[] = [];
  for (const i of [1, 2, 4, 5, 7, 8, 10, 11, 13, 14])
    taps.push(await timeTap(lamp(page, `Habit ${i}`), `button[aria-label^="Habit ${i}, "][aria-pressed="true"]`));
  const progress = await timeTap(page.getByRole('link', { name: 'Progress' }), '[role="img"][aria-label$="of 14"]');
  const history = await timeTap(page.getByRole('button', { name: 'Open Habit 1', exact: true }), 'dialog dl');

  const ms = (value: number) => `${Math.round(value)} ms`;
  console.log(`${entries.length} entries, CPU slowed 4x: open ${ms(open)}, taps ${taps.map(Math.round).join('/')} ms, Progress ${ms(progress)}, history ${ms(history)}, longest block with the safety copy ${ms(longest)}`);
  expect(open).toBeLessThan(6000);
  expect(taps.toSorted((a, b) => a - b)[5]).toBeLessThan(500);
  expect(progress).toBeLessThan(1000);
  expect(history).toBeLessThan(1500);
  expect(longest).toBeLessThan(1000);
});

import { expect as expectInTab, test as inTab } from '@playwright/test';
import { addIdea, expect, lamp, openRow, test } from './app';
import { madeUpBackup, restore } from './backupFile';
import { serveBuild } from './serveBuild';

test('opens from the Home Screen as its own app under /habits/', async ({ request }) => {
  const site = await serveBuild();
  try {
    const html = await (await request.get(site.url)).text();
    for (const [name, content] of [
      ['mobile-web-app-capable', 'yes'], ['apple-mobile-web-app-capable', 'yes'],
      ['apple-mobile-web-app-title', 'Habits'], ['apple-mobile-web-app-status-bar-style', 'black'],
    ]) expect(html).toContain(`<meta name="${name}" content="${content}" />`);

    for (const file of ['OFL.txt', 'pt-root-ui-regular.woff2', 'pt-root-ui-medium.woff2', 'pt-root-ui-bold.woff2'])
      expect((await request.get(`${site.url}fonts/${file}`)).ok(), file).toBe(true);
    const linked = (rel: string) => new URL(new RegExp(`<link rel="${rel}"[^>]* href="([^"]+)"`).exec(html)![1]!, site.url).href;
    // A PNG starts with its width, height and color type. Type 2 has no transparency, which iOS would turn black.
    const icon = await (await request.get(linked('apple-touch-icon'))).body();
    expect([icon.readUInt32BE(16), icon.readUInt32BE(20), icon[25]]).toEqual([180, 180, 2]);

    const manifestUrl = linked('manifest');
    const manifest = await (await request.get(manifestUrl)).json() as Record<'display' | 'id' | 'start_url' | 'scope', string> & { icons: { src: string }[] };
    expect(manifest.display).toBe('standalone');
    expect(new URL(manifest.start_url, manifestUrl).href).toBe(site.url);
    expect(new URL(manifest.scope, manifestUrl).href).toBe(site.url);
    // Unlike the others, the id is read from the root of the site.
    expect(new URL(manifest.id, new URL(site.url).origin).href).toBe(site.url);
    for (const { src } of manifest.icons) expect((await request.get(new URL(src, manifestUrl).href)).ok()).toBe(true);
  } finally {
    site.stop();
  }
});

inTab('in a browser tab, an iPhone is asked to install before the first habit, but keeps what it has', async ({ page }) => {
  await page.goto('./');
  await expectInTab(page.getByRole('heading', { name: 'Put Habits on your Home Screen' })).toBeVisible();
  await expectInTab(page.getByRole('button', { name: 'Add a habit' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Use it in this browser instead' }).click();
  await addIdea(page, 'Gym');
  await page.reload();
  await expectInTab(lamp(page, 'Gym')).toBeVisible();
  await page.getByRole('link', { name: 'Move them' }).click();
  await expectInTab(page.getByRole('button', { name: 'Make a backup' })).toBeVisible();
});

test('opens and saves offline', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright cannot run service workers offline in WebKit.');
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await addIdea(page, 'Gym');
  await lamp(page, 'Gym').click();
  // Shown means saved, so the check comes before the reload.
  await expect(page.getByText('All done')).toBeVisible();
  await page.reload();
  await expect(page.getByText('All done')).toBeVisible();
  await page.getByRole('link', { name: 'Settings' }).click();
  await openRow(page, 'Backup file');
  await expect(page.getByRole('button', { name: 'Make a backup' })).toBeVisible();
});

test('offers a new version, and keeps the habits through the update', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright does not run service workers in WebKit.');
  const site = await serveBuild();
  try {
    await page.goto(site.url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await addIdea(page, 'Gym');
    site.publish();
    await page.reload();
    await page.getByRole('button', { name: 'Update' }).click();
    await expect(page.getByText('A new version is ready.')).toHaveCount(0);
    await expect(lamp(page, 'Gym')).toBeVisible();
  } finally {
    site.stop();
  }
});

for (const width of [320, 390]) {
  test(`nothing moves sideways or zooms at ${width} wide`, async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Real touches need the Chrome DevTools protocol.');
    test.setTimeout(60_000);
    const height = width === 320 ? 568 : 788;
    await page.setViewportSize({ width, height });
    const cdp = await page.context().newCDPSession(page);

    const places = () => page.evaluate(() => ({
      scale: visualViewport!.scale, left: visualViewport!.offsetLeft, page: scrollX,
      moved: [...document.querySelectorAll('*')].filter((element) => element.scrollLeft !== 0 && !element.matches('[aria-label="Ideas"], [aria-label="Choose a day"]')).map((element) => element.className),
      screen: document.querySelector('main')!.getBoundingClientRect().x,
      // Only the ideas and the days are meant to move.
      wide: [...document.querySelectorAll<HTMLElement>('html, body, main, dialog *')]
        .filter((element) => !element.matches('input, [aria-label="Ideas"]') && getComputedStyle(element).overflowX !== 'visible' && element.scrollWidth > element.clientWidth)
        .map((element) => `${element.tagName} ${element.className} ${element.scrollWidth} > ${element.clientWidth}`),
    }));
    async function check(where: string) {
      // A touch while a sheet is still sliding in may land on what is behind it.
      await page.evaluate(() => Promise.allSettled(document.getAnimations().map((animation) => animation.finished)));
      for (const [from, to] of [[0.8, 0.1], [0.2, 0.9]]) {
        const y = height * 0.62;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: width * from!, y }] });
        for (let i = 1; i <= 6; i++)
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: width * (from! + ((to! - from!) * i) / 6), y: y + i }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      await cdp.send('Input.synthesizePinchGesture', { x: width / 2, y: height / 2, scaleFactor: 2 });
      expect(await places(), where).toEqual({ scale: 1, left: 0, page: 0, moved: [], screen: 0, wide: [] });
    }

    await restore(page, madeUpBackup(24, 40).json);
    await check('Today');
    await lamp(page, 'Habit 3').click();
    for (const button of ['Open Habit 3', 'Edit', 'Change the icon']) {
      await page.getByRole('button', { name: button, exact: true }).click();
      if (button !== 'Edit') await check(button);
    }
    await page.goto('./#/progress');
    await page.reload();
    await expect(page.getByRole('main', { name: 'Progress' })).toBeVisible();
    await check('Progress');
    await page.getByRole('link', { name: 'Settings' }).click();
    await check('Settings');
    await openRow(page, 'Colors');
    await page.getByRole('button', { name: 'Make my own colors' }).click();
    await check('My colors');
    await page.goto('./#/');
    await page.getByRole('button', { name: 'Add a habit' }).click();
    await page.getByRole('button', { name: 'Count an amount' }).click();
    await check('New habit');
  });
}

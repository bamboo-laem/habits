import type { Page } from '@playwright/test';
import { addIdea, expect, test } from './app';

/** Stands in for the iPhone keyboard, which covers the page and only changes the visual viewport. */
const fakeKeyboard = () => {
  let covered = 0;
  const fake = Object.assign(new EventTarget(), { offsetTop: 0, offsetLeft: 0, scale: 1 });
  Object.defineProperty(fake, 'height', { get: () => innerHeight - covered });
  Object.defineProperty(window, 'visualViewport', { value: fake });
  Object.assign(window, { keyboard: (height: number) => { covered = height; fake.dispatchEvent(new Event('resize')); } });
};
declare global { interface Window { keyboard: (height: number) => void } }

test('the sheet comes up whole, and its title has no box', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Add your first habit' })).toBeVisible();
  // An iPhone forgets how something looks while it is off the screen, so the sheet must never start there.
  const lowest = await page.evaluate(() => new Promise<number>((resolve) => {
    [...document.querySelectorAll('button')].find((button) => button.textContent === 'Add your first habit')!.click();
    const tops: number[] = [];
    const start = performance.now();
    const look = () => {
      const heading = document.querySelector('dialog h2');
      if (heading) tops.push(heading.getBoundingClientRect().top / innerHeight);
      if (performance.now() - start > 600 && tops.length > 3) resolve(Math.max(...tops));
      else requestAnimationFrame(look);
    };
    look();
  }));
  expect(lowest).toBeLessThan(0.8);
  const title = page.getByRole('heading', { name: 'New habit' });
  await expect(title).toBeFocused();
  expect(await title.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('none');
});

/** Where the sheet and its main button are. */
const places = (page: Page) => page.getByRole('dialog').last().evaluate((dialog) => {
  const panel = dialog.querySelector(':scope > div:last-of-type')!.getBoundingClientRect();
  const button = dialog.querySelector('.pinned .button')!.getBoundingClientRect();
  return [panel.top, panel.bottom, button.top].map(Math.round);
});
/** Open, and no longer moving. The sheet is all but invisible until its animation begins. */
const settled = (page: Page) => expect.poll(() => page.evaluate(() => {
  const panel = document.querySelector<HTMLElement>('dialog > div:last-of-type');
  return !!panel && panel.style.opacity === '' && document.getAnimations().every((animation) => animation.playState === 'finished');
})).toBe(true);

test('the keyboard covers the end of the sheet, and nothing moves', async ({ page }) => {
  await page.addInitScript(fakeKeyboard);
  await page.goto('./');
  const behind = page.getByRole('button', { name: 'Add your first habit', includeHidden: true });
  await behind.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await settled(page);
  const before = await places(page);
  const page0 = (await behind.boundingBox())!.y;

  await page.getByRole('button', { name: 'Cue and category' }).click();
  // The lowest field, which the keyboard would cover.
  const field = page.getByLabel('Cue', { exact: false }).last();
  await field.tap();
  await expect(field).toBeFocused();
  await page.evaluate(() => window.keyboard(340));
  await expect.poll(() => field.evaluate((element) => element.getBoundingClientRect().bottom < innerHeight - 340)).toBe(true);
  await field.pressSequentially('Tea');
  await expect(field).toHaveValue('Tea');
  expect((await places(page)).slice(0, 2)).toEqual(before.slice(0, 2));
  expect((await behind.boundingBox())!.y).toBe(page0);

  await page.evaluate(() => window.keyboard(0));
  await expect.poll(() => places(page)).toEqual(before);
});

test('no choice in a form moves the sheet, its button, or what comes after the days', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Add your first habit' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await settled(page);
  const before = await places(page);
  const after = page.getByRole('button', { name: 'Count an amount' });
  const y = (await after.boundingBox())!.y;
  for (const choice of ['Per week', 'Set days', 'Every day']) {
    await page.getByRole('button', { name: choice }).or(page.getByRole('radio', { name: choice })).first().click();
    expect((await after.boundingBox())!.y).toBe(y);
    expect(await places(page)).toEqual(before);
  }
  await after.click();
  await page.getByRole('button', { name: 'Cue and category' }).click();
  expect(await places(page)).toEqual(before);
});

test('a field is found even if the keyboard comes in the same moment', async ({ page }) => {
  await page.addInitScript(fakeKeyboard);
  await page.goto('./');
  await page.getByRole('button', { name: 'Add your first habit' }).click();
  await settled(page);
  await page.getByRole('button', { name: 'Cue and category' }).click();
  const field = page.getByLabel('Cue: when');
  await field.evaluate((element) => { element.focus({ preventScroll: true }); window.keyboard(340); });
  await expect.poll(() => field.evaluate((element) => element.getBoundingClientRect().bottom < innerHeight - 340)).toBe(true);
});

test('a tap right after a sheet has closed opens the next one', async ({ page }) => {
  await page.goto('./');
  await addIdea(page, 'Gym');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'New category' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Work');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'New category' }).click();
  await settled(page);
  await page.evaluate(() => {
    const dialog = document.querySelector('dialog')!;
    const close = dialog.close.bind(dialog);
    dialog.close = () => { dialog.close = close; close(); queueMicrotask(() => document.querySelector<HTMLElement>('main ul button')!.click()); };
    dialog.querySelector<HTMLElement>('[aria-label="Close"]')!.click();
  });
  await expect(page.getByRole('heading', { name: 'Edit category' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole('heading', { name: 'Edit category' })).toBeVisible();
});

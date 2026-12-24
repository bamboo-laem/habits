import { expect, test } from './app';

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

test('the keyboard lifts the sheet and leaves the page where it is', async ({ page }) => {
  await page.addInitScript(fakeKeyboard);
  await page.goto('./');
  const behind = page.getByRole('button', { name: 'Add your first habit', includeHidden: true });
  await behind.click();
  const field = page.getByLabel('What do you want to do?');
  const bottom = () => page.getByRole('dialog').locator('> div').last().evaluate((element) => Math.round(element.getBoundingClientRect().bottom));
  const [screen, page0] = [await page.evaluate(() => innerHeight), (await behind.boundingBox())!.y];
  await expect.poll(bottom).toBe(screen);

  await field.tap();
  await expect(field).toBeFocused();
  await page.evaluate(() => window.keyboard(300));
  await expect.poll(bottom).toBe(screen - 300);
  await expect(field).toBeInViewport();
  await field.pressSequentially('Read');
  await expect(field).toHaveValue('Read');
  expect((await behind.boundingBox())!.y).toBe(page0);

  await page.evaluate(() => window.keyboard(0));
  await expect.poll(bottom).toBe(screen);
});

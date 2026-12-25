import { expect, test } from './app';
import { madeUpBackup, restore } from './backupFile';

test('Progress shows a week, two, a month or a year, and remembers which', async ({ page }) => {
  await restore(page, madeUpBackup(3, 800).json);
  await page.getByRole('link', { name: 'Progress' }).click();
  const main = page.getByRole('main', { name: 'Progress' });
  const title = main.getByRole('heading', { level: 1 });
  const show = (name: string) => main.getByRole('group', { name: 'Show' }).getByRole('button', { name, exact: true }).click();
  await expect(main.getByRole('img', { name: '13 days done of 14' })).toBeVisible();

  await show('Week');
  await expect(main.getByRole('img', { name: '6 days done of 7' })).toBeVisible();
  await expect(main.getByText('6/7')).toBeVisible();

  await show('Month');
  const now = new Date();
  await expect(title).toHaveText(now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
  await main.getByRole('button', { name: 'One month back' }).click();
  const last = new Date(now.getFullYear(), now.getMonth(), 0);
  await expect(title).toHaveText(last.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
  await expect(main.getByRole('img', { name: `${last.getDate()} days done of ${last.getDate()}` })).toBeVisible();

  await show('Year');
  await expect(title).toHaveText(String(now.getFullYear()));
  await main.getByRole('button', { name: 'One year back' }).click();
  await expect(title).toHaveText(String(now.getFullYear() - 1));
  await expect(main.getByRole('button', { name: 'Open Habit 1' })).toContainText(/36[56] days/);
  await main.getByRole('button', { name: 'Open Habit 1' }).click();
  await expect(page.getByRole('dialog', { name: 'Habit 1' })).toBeVisible();

  await page.goto('about:blank');
  await page.goto('./#/progress');
  await expect(title).toHaveText(String(now.getFullYear()));
});

for (const [size, width] of [['small', 320], ['medium', 375], ['large', 320], ['large', 390]] as const)
  test(`every view fits with ${size} text on ${width} pixels`, async ({ page }) => {
    await page.addInitScript((textSize) => localStorage.setItem('habit-tracker.settings', JSON.stringify({ textSize })), size);
    await page.setViewportSize({ width, height: 700 });
    await restore(page, madeUpBackup(4, 400).json);
    await page.getByRole('link', { name: 'Progress' }).click();
    const main = page.getByRole('main', { name: 'Progress' });
    const views = main.getByRole('group', { name: 'Show' }).getByRole('button');
    await expect(views).toHaveCount(size === 'large' ? 3 : 4);
    for (const view of await views.all()) {
      await view.click();
      await expect(view).toHaveAttribute('aria-pressed', 'true');
      const wide = await main.evaluate((element) => [...element.querySelectorAll('*')]
        .filter((part) => part.getBoundingClientRect().right > innerWidth + 0.5 || (part.matches('h1, p, li') && part.scrollWidth > part.clientWidth + 1))
        .map((part) => `${part.tagName} ${part.className} ${part.textContent.slice(0, 20)}`));
      expect(wide).toEqual([]);
      const [first] = await main.getByRole('button', { name: /^Open Habit/ }).all();
      expect((await first!.boundingBox())!.width).toBeGreaterThan(60);
    }
  });

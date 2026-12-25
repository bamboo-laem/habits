import { addIdea, amountOf, expect, lamp, test } from './app';
import { madeUpBackup, restore } from './backupFile';

test('add habits, log them, and find them after a reload', async ({ page }) => {
  await page.goto('./');
  await addIdea(page, 'Gym');
  await addIdea(page, 'Steps');
  await expect(page.getByText('2 to go')).toBeVisible();

  await lamp(page, 'Gym').click();
  await expect(lamp(page, 'Gym')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('1 to go')).toBeVisible();
  await amountOf(page, 'Steps').click();
  await page.getByRole('button', { name: /^Add 2.000 more$/ }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(amountOf(page, 'Steps')).toHaveText(/2.000 of 8.000 steps/);

  await page.reload();
  await expect(page.getByText('1 to go')).toBeVisible();
  await expect(amountOf(page, 'Steps')).toHaveText(/2.000 of/);
  await lamp(page, 'Gym').click();
  await expect(page.getByText('2 to go')).toBeVisible();
});

test('fast taps in a row are all counted', async ({ page }) => {
  await restore(page, madeUpBackup(24, 30).json);
  const names = Array.from({ length: 24 }, (_, i) => `Habit ${i + 1}`).filter((_, i) => i % 3 !== 2).slice(0, 10);
  await page.evaluate((wanted) => {
    for (const name of wanted) document.querySelector<HTMLElement>(`button[aria-label^="${name}, "]`)!.click();
  }, names);
  await expect(page.getByText('14 to go')).toBeVisible();
  // Then they fold away, and can be brought back.
  await page.getByRole('button', { name: '10 done' }).click();
  await expect(lamp(page, names[0]!)).toHaveAttribute('aria-pressed', 'true');
});

test('count an amount, edit the habit, and pick its color', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Add your first habit' }).click();
  await page.getByRole('button', { name: 'Count an amount' }).click();
  await page.getByRole('button', { name: 'Add habit', exact: true }).click();
  await expect(page.getByText('Give the habit a name.')).toBeVisible();
  await expect(page.getByText('Enter a number above 0.')).toBeVisible();
  await page.getByLabel('What do you want to do?').fill('Reading');
  await page.getByLabel('Goal for a day').fill('20');
  await page.getByLabel('Of what?').fill('pages');
  await page.getByRole('button', { name: 'Add habit', exact: true }).click();

  await page.getByRole('button', { name: 'Open Reading' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Name').fill('Read a book');
  await page.getByLabel('+ adds').fill('22,5');
  const color = page.getByLabel('Drag its line to change both');
  await color.fill('0.9');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Read a book' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(color).toHaveValue('0.9');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.keyboard.press('Escape');

  // One tap reaches the goal, and one more is to correct it.
  await lamp(page, 'Read a book').click();
  await expect(page.getByText('All done')).toBeVisible();
  await lamp(page, 'Read a book').click();
  await page.getByLabel('Amount in pages').fill('4');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(amountOf(page, 'Read a book')).toHaveText('4 of 20 pages');
  await lamp(page, 'Read a book').click();
  await expect(page.getByText('All done')).toBeVisible();
  await amountOf(page, 'Read a book').click();
  await expect(page.getByLabel('Amount in pages')).toHaveValue('20');
});

test('fill in yesterday from its calendar, and from the days on Today', async ({ page }) => {
  await restore(page, madeUpBackup(2, 0).json);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const label = yesterday.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  await page.getByRole('button', { name: 'Open Habit 1' }).click();
  if (yesterday.getMonth() !== new Date().getMonth()) await page.getByRole('button', { name: 'Previous month' }).click();
  await page.getByRole('dialog').getByRole('button', { name: label }).click();
  await expect(page.locator('dl')).toContainText('Streak1 day');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: `${label}, 1 of 1 done` }).click();
  await expect(page.getByRole('heading', { name: 'Yesterday' })).toBeVisible();
  await expect(lamp(page, 'Habit 1')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Progress' }).click();
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
});

for (const count of [1, 8, 24, 60]) {
  test(`shows ${count} habits on both screens`, async ({ page }) => {
    await restore(page, madeUpBackup(count, 40).json);
    await expect(page.getByText(`${count} to go`)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Open Habit/ })).toHaveCount(count);
    await page.getByRole('link', { name: 'Progress' }).click();
    await expect(page.getByRole('img', { name: /^\d+ days? done of 14$/ })).toHaveCount(count);
  });
}

test('the light keeps its height, whatever is shown', async ({ page }) => {
  const heading = page.getByRole('heading', { level: 1 });
  const places = new Set<number>();
  for (const count of [1, 24]) {
    await restore(page, madeUpBackup(count, 40).json);
    for (const day of await page.getByRole('group', { name: 'Choose a day' }).getByRole('button').all()) {
      await day.click();
      places.add((await heading.boundingBox())!.y);
    }
  }
  await restore(page, madeUpBackup(1, 0).json);
  await lamp(page, 'Habit 1').click();
  await expect(page.getByText('All done')).toBeVisible();
  places.add((await heading.boundingBox())!.y);
  expect([...places]).toHaveLength(1);
});

test('Progress steps back two weeks at a time, and a date opens its day', async ({ page }) => {
  await restore(page, madeUpBackup(3, 90).json);
  await page.getByRole('link', { name: 'Progress' }).click();
  const back = page.getByRole('button', { name: 'Two weeks back' });
  const always = page.getByRole('img', { name: '14 days done of 14' });
  // Today is not done yet.
  await expect(page.getByRole('img', { name: '13 days done of 14' })).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await back.click();
    await expect(always).toBeVisible();
  }
  const day = new Date();
  day.setDate(day.getDate() - 56);
  const [title, label] = (['short', 'long'] as const).map((style) => day.toLocaleDateString('en-US', { weekday: style, month: style, day: 'numeric' }));
  await page.getByRole('button', { name: `Open ${label}`, exact: true }).click();
  await expect(page.getByRole('heading', { name: title! })).toBeVisible();
  await expect(lamp(page, 'Habit 1')).toHaveAttribute('aria-pressed', 'true');
});

for (const screen of ['Today', 'Progress']) test(`the top of ${screen} is not part of what scrolls`, async ({ page }) => {
  await restore(page, madeUpBackup(24, 20).json);
  await page.getByRole('link', { name: screen }).click();
  const main = page.getByRole('main');
  const head = main.getByRole('heading', { level: 1, name: screen === 'Today' ? 'Today' : /\d/ });
  await expect(head).toBeVisible();
  await expect(main.getByText('Habit 24', { exact: true })).toBeAttached();
  const before = await head.boundingBox();
  const found = await main.evaluate((element) => {
    const list = element.querySelector('.below')!;
    element.scrollTop = 500;
    list.scrollTop = 10_000;
    return { page: element.scrollTop, list: list.scrollTop, headInList: list.contains(element.querySelector('h1')) };
  });
  expect(found).toMatchObject({ page: 0, headInList: false });
  expect(found.list).toBeGreaterThan(200);
  // Up to the very edge, there is nothing to see the list through.
  const top = await main.evaluate((element) => {
    const { y, height } = element.firstElementChild!.getBoundingClientRect();
    return { y, height, list: element.querySelector('.below')!.getBoundingClientRect().y, color: getComputedStyle(element.firstElementChild!).backgroundColor };
  });
  expect(top).toEqual({ y: 0, height: top.list, list: top.list, color: 'rgb(0, 0, 0)' });
  expect(await head.boundingBox()).toEqual(before);
  await expect(main.getByText('Habit 24', { exact: true })).toBeInViewport();
});

test('on its side, the light stands beside the list', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await restore(page, madeUpBackup(12, 20).json);
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  const [light, list] = await page.getByRole('main').evaluate((main) => [...main.children].map((part) => part.getBoundingClientRect().toJSON() as DOMRect));
  expect(list!.left).toBeGreaterThanOrEqual(light!.right);
  expect(list!.width).toBeGreaterThan(300);
});

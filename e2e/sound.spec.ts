import type { Page } from '@playwright/test';
import { addIdea, expect, lamp, test } from './app';

/** Counts the notes that start, and the sound outputs that are opened. */
const listen = (page: Page) => page.addInitScript(() => {
  const heard = { notes: 0, opened: 0 };
  Object.assign(window, { heard });
  const start: (when?: number) => void = Reflect.get(OscillatorNode.prototype, 'start');
  OscillatorNode.prototype.start = function (when) { heard.notes++; Reflect.apply(start, this, [when]); };
  window.AudioContext = class extends AudioContext { constructor(options?: AudioContextOptions) { super(options); heard.opened++; } };
});
const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: { notes: number; opened: number } }).heard);

test('a tick, the last one and a tick taken back each have a sound, and Settings turns them off', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'This build of WebKit has no Web Audio.');
  await listen(page);
  await page.goto('/');
  for (const name of ['Read', 'Gym']) await addIdea(page, name);
  const newNotes = async (act: () => Promise<void>) => {
    const { notes } = await heard(page);
    await act();
    await page.waitForTimeout(500);
    return (await heard(page)).notes - notes;
  };
  const tap = (name: string) => () => lamp(page, name).click();
  const tick = await newNotes(tap('Read'));
  expect(tick).toBeGreaterThan(0);
  expect(await newNotes(tap('Gym'))).toBeGreaterThan(5 * tick);
  expect(await newNotes(tap('Gym'))).toBe(1);

  await page.goto('/#/settings');
  const sounds = page.getByRole('switch', { name: 'Sounds' });
  await expect(sounds).toBeChecked();
  await sounds.click();
  await expect(sounds).not.toBeChecked();
  await page.reload();
  await expect(sounds).not.toBeChecked();
  await page.goto('/#/');
  expect(await newNotes(tap('Gym'))).toBe(0);
  expect((await heard(page)).opened).toBe(0);
});

test('without any sound on the device, everything still works', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => { window.AudioContext = class { constructor() { throw new Error('No sound'); } } as unknown as typeof AudioContext; });
  await page.goto('/');
  await addIdea(page, 'Read');
  await lamp(page, 'Read').click();
  await expect(page.getByText('All done')).toBeVisible();
  expect(errors).toEqual([]);
});

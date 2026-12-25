import { expect, test as base, type Page } from '@playwright/test';

/** Opens the app as if from the Home Screen. In a tab, an iPhone is asked to install it first. */
export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    // It would only make each test wait. opening.spec.ts looks at it.
    await page.addInitScript(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('[data-opening] { display: none !important; }');
      document.adoptedStyleSheets.push(sheet);
    });
    await provide(page);
  },
});
export { expect };

export async function addIdea(page: Page, name: string) {
  await page.getByRole('button', { name: /^Add (a|your first) habit$/ }).first().click();
  await page.getByRole('group', { name: 'Ideas' }).getByRole('button', { name }).click();
  await page.getByRole('button', { name: 'Add habit', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}

/** Opens a row of Settings. */
export const openRow = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name: new RegExp(`^${name}`) }).click();

export async function closeSheets(page: Page) {
  const dialogs = page.getByRole('dialog');
  // One that is already on its way out may be gone before it can be tapped.
  await expect(async () => {
    if (await dialogs.count() > 0) await dialogs.last().getByRole('button', { name: 'Close' }).click({ timeout: 1000 });
    await expect(dialogs).toHaveCount(0, { timeout: 600 });
  }).toPass({ timeout: 20_000 });
}

/** The number of an amount, which opens it. */
export const amountOf = (page: Page, name: string) => page.getByRole('button', { name: `Set the amount for ${name}, ` });
/** The button that logs a habit. */
export const lamp = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}, `) });

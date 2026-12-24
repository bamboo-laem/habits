import { test as base, type Page } from '@playwright/test';

/** Opens the app as if from the Home Screen. In a tab, an iPhone is asked to install it first. */
export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await provide(page);
  },
});
export { expect } from '@playwright/test';

export async function addIdea(page: Page, name: string) {
  await page.getByRole('button', { name: /^Add (a|your first) habit$/ }).first().click();
  await page.getByRole('group', { name: 'Ideas' }).getByRole('button', { name }).click();
  await page.getByRole('button', { name: 'Add habit', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}

/** The button that logs a habit. */
export const lamp = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}, `) });

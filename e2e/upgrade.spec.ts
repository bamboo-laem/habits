import { expect, test } from './app';

/** Runs in the page. Saves a database as version 1 of the app did, without the help of any of its code. */
function saveVersion1({ days }: { days: number }) {
  return new Promise<void>((resolve, reject) => {
    // Dexie multiplies its versions by ten.
    const request = indexedDB.open('habit-tracker', 10);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('habits', { keyPath: 'id' });
      request.result.createObjectStore('entries', { keyPath: ['habitId', 'date'] }).createIndex('date', 'date');
    };
    request.onerror = () => reject(new Error('Could not save version 1.'));
    request.onsuccess = () => {
      const transaction = request.result.transaction(['habits', 'entries'], 'readwrite');
      ['red', 'red', 'teal'].forEach((color, order) => {
        const id = `h${order}`;
        transaction.objectStore('habits').add({
          id, name: `Old ${order}`, icon: 'sun', color, kind: 'check', unit: '', target: 1, step: 1,
          schedule: { type: 'daily' }, display: 'grid', createdOn: '2020-01-01', order, archived: false,
        });
        for (let i = 0; i < days; i++) {
          const date = new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
          transaction.objectStore('entries').add({ habitId: id, date, value: 1, target: 1 });
        }
      });
      transaction.oncomplete = () => {
        request.result.close();
        resolve();
      };
    };
  });
}

/** Runs in the page. */
function countRows([database, store]: readonly [string, string]) {
  return new Promise<number>((resolve, reject) => {
    const request = indexedDB.open(database);
    request.onerror = () => reject(new Error('Could not open.'));
    request.onsuccess = () => {
      const count = request.result.transaction(store).objectStore(store).count();
      count.onsuccess = () => {
        request.result.close();
        resolve(count.result);
      };
    };
  });
}

test('habits saved by version 1 are all there after the update, with a copy from before it', async ({ page }) => {
  await page.goto('./app-icon.svg');
  await page.evaluate(saveVersion1, { days: 400 });
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Open Old 0', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open Old 2', exact: true })).toBeVisible();
  expect(await page.evaluate(countRows, ['habit-tracker', 'entries'] as const)).toBe(1200);
  expect(await page.evaluate(countRows, ['habit-tracker-copies', 'texts'] as const)).toBe(1);
});

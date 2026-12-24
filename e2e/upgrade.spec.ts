import { addDays, eachDay, localDateOf } from '../src/domain/localDate';
import { expect, lamp, test } from './app';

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

/** Runs in the page. Saves a database as version 2, the first one released, did. The second habit was missed every tenth day. */
function saveVersion2({ dates }: { dates: string[] }) {
  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('habit-tracker', 20);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('habits', { keyPath: 'id' });
      request.result.createObjectStore('entries', { keyPath: ['habitId', 'date'] }).createIndex('date', 'date');
    };
    request.onerror = () => reject(new Error('Could not save version 2.'));
    request.onsuccess = () => {
      const transaction = request.result.transaction(['habits', 'entries'], 'readwrite');
      const shared = { schedule: { type: 'daily' }, createdOn: dates[0], archived: false };
      const habits = [
        { ...shared, id: 'a', name: 'Kept', icon: 'sun', wave: 0.2, kind: 'check', unit: '', target: 1, step: 1, display: 'grid', order: 0 },
        { ...shared, id: 'b', name: 'Pages', icon: 'book', wave: 0.8, kind: 'amount', unit: 'pages', target: 20, step: 5, display: 'bars', order: 1 },
      ];
      for (const habit of habits) {
        transaction.objectStore('habits').add(habit);
        dates.forEach((date, i) => {
          if (habit.id === 'a' || i % 10 > 0) transaction.objectStore('entries').add({ habitId: habit.id, date, value: habit.target, target: habit.target });
        });
      }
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

test('the released version 2 is all there after the update, and the new features work on it', async ({ page }) => {
  const today = localDateOf(new Date());
  await page.goto('./app-icon.svg');
  await page.evaluate(saveVersion2, { dates: eachDay(addDays(today, -300), addDays(today, -1)) });
  await page.evaluate(() => localStorage.setItem('habit-tracker.settings', JSON.stringify({ weekStart: 0, lastBackup: null, known: null })));
  await page.goto('./');
  await expect(lamp(page, 'Kept')).toContainText('300 days in a row');
  await expect(lamp(page, 'Pages')).toContainText('0 of 20 pages');
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(0);
  expect(await page.evaluate(countRows, ['habit-tracker', 'entries'] as const)).toBe(570);
  expect(await page.evaluate(countRows, ['habit-tracker-copies', 'texts'] as const)).toBe(1);

  await page.getByRole('button', { name: 'Open Kept' }).click();
  await page.getByRole('button', { name: 'Skip today' }).click();
  await expect(lamp(page, 'Kept')).toContainText('Skipped');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('./#/settings');
  for (const row of [/^Week starts on\s*Sunday/, /^Colors\s*Spectrum/, /^Text size\s*Small/])
    await expect(page.getByRole('button', { name: row })).toBeVisible();
});

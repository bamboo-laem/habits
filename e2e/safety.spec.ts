import { addIdea, expect, lamp, openRow, test } from './app';
import { madeUpBackup, restore } from './backupFile';

test('deleting and archiving can be undone, with the history', async ({ page }) => {
  await restore(page, madeUpBackup(3, 40).json);
  const open = page.getByRole('button', { name: 'Open Habit 1' });
  await expect(lamp(page, 'Habit 1')).toContainText('40 days in a row');
  for (const action of ['Delete', 'Archive']) {
    await open.click();
    await page.getByRole('button', { name: action }).click();
    if (action === 'Delete') await page.getByRole('dialog', { name: 'Delete Habit 1?' }).getByRole('button', { name: 'Delete' }).click();
    await expect(open).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(lamp(page, 'Habit 1')).toContainText('40 days in a row');
  }
  await page.reload();
  await expect(open).toBeVisible();
});

test('Delete asks first, says how much would go, and offers to archive instead', async ({ page }) => {
  await restore(page, madeUpBackup(3, 40).json);
  await page.getByRole('button', { name: 'Open Habit 1' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  const question = page.getByRole('dialog', { name: 'Delete Habit 1?' });
  await expect(question).toContainText('its 40 logged days');
  await question.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.getByRole('button', { name: 'Delete' }).click();
  await question.getByRole('button', { name: 'Archive instead' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Habit 1 archived')).toBeVisible();
  await expect(lamp(page, 'Habit 1')).toHaveCount(0);
});

test('a second tap on Delete does not spoil the Undo', async ({ page }) => {
  await restore(page, madeUpBackup(3, 40).json);
  await page.getByRole('button', { name: 'Open Habit 1' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  // Both in one moment, before the screen can change.
  await page.getByRole('dialog', { name: 'Delete Habit 1?' }).getByRole('button', { name: 'Delete' }).evaluate((button: HTMLButtonElement) => { button.click(); setTimeout(() => button.click()); });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(lamp(page, 'Habit 1')).toContainText('40 days in a row');
});

test('with a server in the build, nothing is sent before someone sets the backup up', async ({ page }) => {
  const server = process.env.VITE_BACKUP_URL ?? '';
  test.skip(!server, 'this build has no server');
  const sent: string[] = [];
  page.on('request', (request) => { if (request.url().startsWith(server)) sent.push(request.url()); });
  await page.goto('/#/settings');
  await openRow(page, 'Email backup');
  await page.getByRole('button', { name: 'Set up email backup' }).click();
  await expect(page.getByLabel('Your email')).toBeVisible();
  expect(sent).toEqual([]);
});

test('without a server in the build, nothing offers an email backup', async ({ page }) => {
  test.skip(!!process.env.VITE_BACKUP_URL, 'this build has a server');
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Add your first habit' })).toBeVisible();
  await expect(page.getByText(/email/i)).toHaveCount(0);
  await page.goto('/#/settings');
  await expect(page.getByRole('button', { name: /^Backup file/ })).toBeVisible();
  await expect(page.getByText(/email/i)).toHaveCount(0);
});

test('an archived habit comes back from Settings', async ({ page }) => {
  await restore(page, madeUpBackup(1, 5).json);
  await page.getByRole('button', { name: 'Open Habit 1' }).click();
  await page.getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByText('All your habits are archived.')).toBeVisible();
  await page.getByRole('link', { name: 'Settings' }).click();
  await openRow(page, 'Archived habits');
  await page.getByRole('button', { name: 'Habit 1' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText('No habit is archived now.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(lamp(page, 'Habit 1')).toBeVisible();
});

test('a failed save is reported and changes nothing', async ({ page }) => {
  await page.goto('./');
  await addIdea(page, 'Gym');
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException('The disk is full.', 'QuotaExceededError'); };
  });
  await lamp(page, 'Gym').click();
  await expect(page.getByRole('status').filter({ hasText: 'That was not saved.' })).toBeVisible();
  await expect(lamp(page, 'Gym')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Open Gym' }).click();
  await page.getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByRole('alert')).toContainText('That was not saved.');
});

test('missing habits are noticed and brought back from a safety copy', async ({ page }) => {
  // The second restore makes a copy of the first.
  await restore(page, madeUpBackup(3, 40).json);
  await restore(page, madeUpBackup(3, 40).json);
  await expect(lamp(page, 'Habit 1')).toContainText('40 days in a row');
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('habit-tracker');
    request.onerror = () => reject(new Error('Could not open.'));
    request.onsuccess = () => {
      const transaction = request.result.transaction(['habits', 'entries'], 'readwrite');
      transaction.objectStore('habits').clear();
      transaction.objectStore('entries').clear();
      transaction.oncomplete = () => {
        request.result.close();
        resolve();
      };
    };
  }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your habits are missing' })).toBeVisible();
  await page.getByRole('button', { name: /3 habits/ }).click();
  await page.getByRole('button', { name: 'Restore this copy' }).click();
  await expect(lamp(page, 'Habit 1')).toContainText('40 days in a row');
});

test('a bad backup is refused and changes nothing', async ({ page }) => {
  await restore(page, madeUpBackup(1, 5).json);
  await page.goto('./#/settings');
  await openRow(page, 'Backup file');
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('nope') });
  await expect(page.getByRole('alert')).toContainText('not a habit backup');
  await page.goto('./#/');
  await expect(lamp(page, 'Habit 1')).toBeVisible();
});

test('a backup that is due is asked for, and its date is remembered', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
  await restore(page, madeUpBackup(2, 5).json);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up' }).click();
  expect((await download).suggestedFilename()).toMatch(/^habits-\d{4}-\d\d-\d\d\.json$/);
  await expect(page.getByText('Time for a backup.')).toHaveCount(0);
  await page.getByRole('link', { name: 'Settings' }).click();
  await openRow(page, 'Backup file');
  await expect(page.getByText(/^Last one made on .*\d{4}\./)).toBeVisible();
});

test('saving an edit keeps what changed elsewhere while the sheet was open', async ({ page }) => {
  await restore(page, madeUpBackup(1, 5).json);
  await page.getByRole('button', { name: 'Open Habit 1' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByLabel('Name')).toHaveValue('Habit 1');

  const other = await page.context().newPage();
  await other.goto('./#/');
  await other.getByRole('button', { name: 'Open Habit 1' }).click();
  await other.getByRole('button', { name: 'Edit' }).click();
  await other.getByLabel('Name').fill('Renamed');
  await other.getByRole('button', { name: 'Save' }).click();
  await expect(other.getByRole('heading', { name: 'Renamed' })).toBeVisible();

  await page.getByLabel('Cue: when, or after what?').fill('After coffee');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Renamed' })).toBeVisible();
  await expect(page.getByText('After coffee').first()).toBeVisible();
});

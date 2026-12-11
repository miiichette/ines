import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
});
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test('opens on Today with the house, and says honestly that it is this device only', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('button', { name: /This device only/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Writing Room/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Recovery', exact: true })).toBeVisible();
});

test('add a task, tick it, reload: it persists', async ({ page }) => {
  await open(page);
  await page.getByLabel('Add to Today holds').fill('Send the signed form');
  await page.getByLabel('Add to Today holds').press('Enter');
  await expect(page.getByText('Send the signed form')).toBeVisible();
  await page.getByRole('button', { name: /Mark "Send the signed form" done/ }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Send the signed form', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Mark "Send the signed form" done/ })).toHaveAttribute('aria-pressed', 'true');
});

test('Recovery hides things without changing them, and High energy brings them back', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'High energy' }).click();
  await page.getByLabel('Add to I’d like to').fill('Outline the chapter');
  await page.getByLabel('Add to I’d like to').press('Enter');
  await expect(page.getByRole('button', { name: 'Outline the chapter', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Outline the chapter', exact: true })).toHaveCount(0);
  await expect(page.getByText(/resting, not removed\. Nothing was changed/)).toBeVisible();
  await page.getByRole('button', { name: 'High energy' }).click();
  await expect(page.getByRole('button', { name: 'Outline the chapter', exact: true })).toBeVisible();
});

test('a task added during Recovery stays visible in Recovery', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await page.getByLabel('Add to Today holds').fill('Appointment form');
  await page.getByLabel('Add to Today holds').press('Enter');
  await expect(page.getByRole('button', { name: 'Appointment form', exact: true })).toBeVisible();
});

test('quick capture saves to Inbox; turn a note into a task; delete and undo', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Capture' }).click();
  await page.getByLabel('What is on your mind?').fill('Idea about the third chapter');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('link', { name: 'Inbox' }).click();
  await expect(page.getByText('Idea about the third chapter')).toBeVisible();
  await page.getByRole('button', { name: 'Make a task' }).click();
  await expect(page.getByText('Became a task')).toBeVisible();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Your Inbox is empty')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click(); // only one toast may offer Undo
  await expect(page.getByText('Idea about the third chapter')).toBeVisible();
});

test('an unfinished capture draft survives a reload', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Capture' }).click();
  await page.getByLabel('What is on your mind?').fill('half a thought');
  await page.reload();
  await page.getByRole('button', { name: 'Capture' }).click();
  await expect(page.getByLabel('What is on your mind?')).toHaveValue('half a thought');
});

test('Ctrl+K finds a record and opens it', async ({ page }) => {
  await open(page);
  await page.getByLabel('Add to Today holds').fill('Renew the lease paperwork');
  await page.getByLabel('Add to Today holds').press('Enter');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('lease');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByLabel('Title')).toHaveValue('Renew the lease paperwork');
});

test('switching atmosphere changes the page colour and survives reload', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const before = await bg();
  await page.getByRole('listitem').filter({ hasText: 'Rose Atelier' }).getByRole('button', { name: 'Use' }).click();
  await expect.poll(bg).not.toBe(before);
  const after = await bg();
  await page.waitForTimeout(500); // let the device storage write finish (see note in report)
  await page.reload();
  expect(await bg()).toBe(after);
});

test('backup downloads, and restoring it back after wiping works', async ({ page }) => {
  await open(page);
  await page.getByLabel('Add to Today holds').fill('Keep me');
  await page.getByLabel('Add to Today holds').press('Enter');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Data and backup' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download a backup' }).click()]);
  const path = await dl.path();
  await page.getByLabel('Type ERASE').fill('ERASE');
  await page.getByRole('button', { name: 'Erase everything here' }).click();
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('button', { name: 'Keep me', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await page.locator('#bk-file').setInputFiles(path);
  await expect(page.getByText(/to add/)).toBeVisible();
  await page.getByRole('button', { name: 'Restore into my data' }).click();
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('button', { name: 'Keep me', exact: true })).toBeVisible();
});

test('a broken backup file is refused with a clear message', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await page.locator('#bk-file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') });
  await expect(page.getByText('not an Inès backup')).toBeVisible();
});

for (const size of [{ w: 390, h: 844 }, { w: 820, h: 1180 }, { w: 1440, h: 900 }]) {
  test(`no horizontal overflow at ${size.w}px`, async ({ page }) => {
    await page.setViewportSize({ width: size.w, height: size.h });
    await open(page);
    for (const hash of ['today', 'inbox', 'settings']) {
      await page.goto(`/#${hash}`);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${hash} overflows by ${over}px`).toBeLessThanOrEqual(0);
    }
  });
}

test('on a phone, today\'s list comes before the rooms, and opening a room brings its panel into view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const list = await page.getByRole('heading', { name: 'Today', exact: true }).boundingBox();
  const room = await page.getByRole('button', { name: /Writing Room/ }).boundingBox();
  expect(list!.y, 'the list is above the rooms').toBeLessThan(room!.y);
  await page.getByRole('button', { name: /Writing Room/ }).click();
  await expect(page.getByRole('heading', { name: 'Writing Room' })).toBeInViewport({ timeout: 3000 });
});

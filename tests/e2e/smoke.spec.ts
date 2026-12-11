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

async function newProject(page: Page, title = 'Test Project') {
  await page.goto('/#writing');
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

test('writing: create a project and a chapter, move it along, edit it, and it all survives a reload', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByLabel('New chapter title').fill('The first chapter');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('button', { name: 'The first chapter', exact: true })).toBeVisible();
  await page.getByLabel('Stage of The first chapter').selectOption('drafting');
  await page.getByRole('button', { name: 'The first chapter', exact: true }).click();
  await page.getByLabel('Notes', { exact: true }).fill('Remember the red scarf.');
  await page.getByLabel('Words in this chapter (optional)').fill('1,250');
  await page.getByLabel('Words in this chapter (optional)').blur();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Test Project' })).toBeVisible();
  await expect(page.getByLabel('Stage of The first chapter')).toHaveValue('drafting');
  await expect(page.getByRole('button', { name: /^Drafting\s*1$/ })).toBeVisible();
  await expect(page.getByLabel('Words in The first chapter')).toHaveValue('1,250');
  await page.getByRole('button', { name: 'The first chapter', exact: true }).click();
  await expect(page.getByLabel('Notes', { exact: true })).toHaveValue('Remember the red scarf.');
});

test('writing: chapters can be reordered with buttons, no dragging needed', async ({ page }) => {
  await open(page);
  await newProject(page);
  for (const t of ['Alpha', 'Beta']) {
    await page.getByLabel('New chapter title').fill(t);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  }
  const titles = () => page.locator('.line .chtitle').allTextContents();
  expect(await titles()).toEqual(['Alpha', 'Beta']);
  await page.getByRole('button', { name: 'Move Beta up' }).click();
  expect(await titles()).toEqual(['Beta', 'Alpha']);
});

test('writing: the shelf keeps links only, and refuses unsafe addresses', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Reference shelf' }).click();
  await page.getByLabel('Name').fill('Story bible');
  await page.getByLabel(/^Link/).fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Add to shelf' }).click();
  await expect(page.getByRole('alert')).toContainText('web address');
  await page.getByLabel(/^Link/).fill('docs.google.com/document/d/abc123/edit');
  await page.getByRole('button', { name: 'Add to shelf' }).click();
  const open_ = page.getByRole('link', { name: 'Open in a new tab' });
  await expect(open_).toHaveAttribute('href', 'https://docs.google.com/document/d/abc123/edit');
  await expect(open_).toHaveAttribute('rel', /noopener/);
  await expect(open_).toHaveAttribute('target', '_blank');
  // a name-only entry for a file that lives on the computer needs no link
  await page.getByLabel('Name').fill('Draft in Pages');
  await page.getByLabel('What it is').selectOption('pages');
  await page.getByRole('button', { name: 'Add to shelf' }).click();
  await expect(page.getByRole('heading', { name: 'Draft in Pages' })).toBeVisible();
});

test('writing: the first word count is a starting point, later ones show the change', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Words', exact: true }).click();
  await page.getByLabel('Words in the whole manuscript now').fill('50 000');
  await page.getByLabel('Date').fill('2026-12-01');
  await page.getByRole('button', { name: 'Save count' }).click();
  await expect(page.getByText('Starting point')).toBeVisible();
  await page.getByLabel('Words in the whole manuscript now').fill('50800');
  await page.getByLabel('Date').fill('2026-12-02');
  await page.getByRole('button', { name: 'Save count' }).click();
  await expect(page.getByRole('list', { name: 'Recent counts' }).getByText('+800')).toBeVisible();
  await page.getByLabel('Words in the whole manuscript now').fill('abc');
  await page.getByRole('button', { name: 'Save count' }).click();
  await expect(page.getByRole('alert')).toContainText('whole-number');
});

test('writing: search finds a chapter and opens it', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByLabel('New chapter title').fill('The garden scene');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.goto('/#today');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('garden scene').catch(async () => page.locator('dialog input').fill('garden scene'));
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('The garden scene');
});

for (const w of [390, 820, 1440]) {
  test(`writing: no horizontal overflow at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await open(page);
    await newProject(page, 'A project with a rather long title that keeps going to test wrapping behaviour properly');
    for (const t of ['A chapter title that is also quite long indeed so that it has to wrap onto lines', 'Short']) {
      await page.getByLabel('New chapter title').fill(t);
      await page.getByRole('button', { name: 'Add', exact: true }).click();
    }
    for (const tab of ['Chapters', 'Reference shelf', 'Words']) {
      await page.getByRole('button', { name: tab, exact: true }).click();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${tab} at ${w}px`).toBeLessThanOrEqual(0);
    }
  });
}

test('writing: several chapters can be added at once, in book order', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Add several at once' }).click();
  await page.getByLabel('One chapter title per line').fill('Prologue\n\n  Chapter 1  \nChapter 2\n');
  await page.getByRole('button', { name: 'Add them' }).click();
  expect(await page.locator('.line .chtitle').allTextContents()).toEqual(['Prologue', 'Chapter 1', 'Chapter 2']);
  await page.reload();
  expect(await page.locator('.line .chtitle').allTextContents()).toEqual(['Prologue', 'Chapter 1', 'Chapter 2']);
  await expect(page.getByRole('button', { name: /^Ideas\s*3$/ })).toBeVisible(); // all three start as ideas
});

test('writing: stages show as filters, keep book order, and pause reordering while filtered', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Add several at once' }).click();
  await page.getByLabel('One chapter title per line').fill('One\nTwo\nThree\nFour');
  await page.getByRole('button', { name: 'Add them' }).click();
  await page.getByLabel('Stage of Two').selectOption('drafted');
  await page.getByLabel('Stage of Four').selectOption('drafted');
  const titles = () => page.locator('.line .chtitle').allTextContents();
  await page.getByRole('button', { name: /^Drafted\s*2$/ }).click();
  expect(await titles()).toEqual(['Two', 'Four']); // still in book order
  await expect(page.getByRole('button', { name: 'Move Four up' })).toBeDisabled();
  await page.getByRole('button', { name: /^Drafted\s*2$/ }).click(); // tapping again shows everything
  expect(await titles()).toEqual(['One', 'Two', 'Three', 'Four']);
  await expect(page.getByRole('button', { name: 'Move Four up' })).toBeEnabled();
  // the stripe colour follows the stage
  const colour = (n: string) => page.locator('.line', { has: page.getByLabel(`Stage of ${n}`) }).evaluate((el) => getComputedStyle(el).borderLeftColor);
  expect(await colour('Two')).not.toBe(await colour('One'));
  expect(await colour('Two')).toBe(await colour('Four'));
});

test('writing: a chapter\'s word count can be typed straight onto its row', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Add several at once' }).click();
  await page.getByLabel('One chapter title per line').fill('One\nTwo');
  await page.getByRole('button', { name: 'Add them' }).click();
  await page.getByLabel('Words in One').fill('3 400');
  await page.getByLabel('Words in One').press('Enter');
  await page.getByLabel('Words in Two').fill('2,100');
  await page.getByLabel('Words in Two').blur();
  await expect(page.getByLabel('Words in One')).toHaveValue('3,400');
  await expect(page.getByText('5,500 words in chapters')).toBeVisible();
  await page.getByLabel('Words in Two').fill('lots');
  await page.getByLabel('Words in Two').blur();
  await expect(page.getByLabel('Words in Two')).toHaveValue('2,100'); // refused, and put back
  await page.reload();
  await expect(page.getByLabel('Words in One')).toHaveValue('3,400');
  await page.getByLabel('Words in One').fill('');
  await page.getByLabel('Words in One').blur();
  await expect(page.getByText('2,100 words in chapters')).toBeVisible();
});

test('writing: the total follows what you type, and it saves without leaving the box', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Add several at once' }).click();
  await page.getByLabel('One chapter title per line').fill('One\nTwo');
  await page.getByRole('button', { name: 'Add them' }).click();
  // typing character by character: the total moves at once, with no click outside the box
  await page.getByLabel('Words in One').pressSequentially('1200');
  await expect(page.getByText('1,200 words in chapters')).toBeVisible();
  await expect(page.getByLabel('Words in One')).toBeFocused();
  await expect(page.getByLabel('Words in One')).toHaveValue('1200'); // not reformatted under the cursor
  await page.getByLabel('Words in Two').pressSequentially('300');
  await expect(page.getByText('1,500 words in chapters')).toBeVisible();
  // half-typed text does not break the total
  await page.getByLabel('Words in Two').pressSequentially('x');
  await expect(page.getByText('1,500 words in chapters')).toBeVisible();
  await page.getByLabel('Words in Two').press('Backspace');
  // still focused, nothing clicked: wait for the pause-save, then reload
  await page.waitForTimeout(900);
  await page.reload();
  await expect(page.getByLabel('Words in One')).toHaveValue('1,200');
  await expect(page.getByLabel('Words in Two')).toHaveValue('300');
  await expect(page.getByText('1,500 words in chapters')).toBeVisible();
});

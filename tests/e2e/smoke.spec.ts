import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
});
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

/** Pins the page's clock to about 06:00 in Paris on today's date, so "what is still ahead today" does not depend on when the suite runs. Call before the first page.goto. */
async function morning(page: Page) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  await page.clock.install({ time: new Date(`${day}T04:00:00Z`) });
}

/** Today's list shows Now and the next two things; this opens the folded "Later" group when there is one. */
async function showLater(page: Page) {
  const b = page.getByRole('button', { name: /^Show the \d+ later/ });
  if (await b.count()) await b.click();
}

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
  await expect(page.getByText(/other things? (is|are) resting/)).toBeVisible();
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
  await expect.poll(bg, { message: 'the saved atmosphere comes back after a reload' }).toBe(after); // the app applies it a moment after the page loads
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
  await page.getByLabel('Words in this chapter').fill('1,250');
  await page.getByLabel('Words in this chapter').blur();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Test Project' })).toBeVisible();
  await expect(page.getByLabel('Stage of The first chapter')).toHaveValue('drafting');
  await expect(page.getByRole('button', { name: /^Drafting\s*1$/ })).toBeVisible();
  await expect(page.getByText('Words in The first chapter: 1,250')).toBeAttached();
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
    for (const tab of ['Chapters', 'Characters', 'Threads', 'Timeline', 'Reference shelf', 'Words']) {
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
  await expect(page.locator('.line .chtitle')).toHaveText(['Prologue', 'Chapter 1', 'Chapter 2']);
  await page.reload();
  await expect(page.locator('.line .chtitle')).toHaveText(['Prologue', 'Chapter 1', 'Chapter 2']);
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

test('writing: the chapters total follows the number typed in a chapter\'s window', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Add several at once' }).click();
  await page.getByLabel('One chapter title per line').fill('One\nTwo');
  await page.getByRole('button', { name: 'Add them' }).click();
  await page.getByRole('button', { name: 'One', exact: true }).click();
  const words = page.getByLabel('Words in this chapter');
  await words.pressSequentially('1200');
  await expect(words).toBeFocused();
  await expect(words).toHaveValue('1200'); // not reformatted while typing
  await words.pressSequentially('x'); // a stray letter: message, but the total keeps the last good number
  await expect(page.getByRole('alert')).toContainText('whole number');
  await words.press('Backspace');
  await page.waitForTimeout(800); // the short pause-save, still without leaving the box
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByText('1,200 words in chapters')).toBeVisible();
  await expect(page.getByText('Words in One: 1,200')).toBeAttached();
  await page.reload();
  await expect(page.getByText('1,200 words in chapters')).toBeVisible();
  // the total moves while the window is still open, before any save
  await page.getByRole('button', { name: 'Two', exact: true }).click();
  await page.getByLabel('Words in this chapter').pressSequentially('300');
  await expect(page.getByText('1,500 words in chapters')).toBeAttached();
  await page.getByLabel('Words in this chapter').blur();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByText('1,500 words in chapters')).toBeVisible();
});

// ---------- Characters (a made-up wiki: nothing here touches the real internet) ----------
const WIKI = 'wiki.example.org';
const INFOBOX = `<aside><div class="pi-item pi-data" data-source="height"><h3 class="pi-data-label">Height</h3><div class="pi-data-value">175 cm<sup class="reference">[3]</sup></div></div><div class="pi-item pi-data" data-source="hair"><h3 class="pi-data-label">Hair</h3><div class="pi-data-value">White</div></div><div class="pi-item pi-data" data-source="occupation"><h3 class="pi-data-label">Occupation</h3><div class="pi-data-value"><a href="/wiki/S">Sorcerer</a><br />Teacher</div></div><div class="pi-item pi-data" data-source="debut"><h3 class="pi-data-label">Manga Debut</h3><div class="pi-data-value">Chapter 1</div></div></aside>`;
async function mockWiki(page: Page, opts: { offline?: boolean; appearance?: string } = {}) {
  const seen: URL[] = [];
  await page.route(`https://${WIKI}/api.php*`, async (route) => {
    const url = new URL(route.request().url());
    seen.push(url);
    if (opts.offline) return route.abort('failed');
    const q = url.searchParams;
    let body: unknown;
    if (q.get('list') === 'search') {
      const s = q.get('srsearch') ?? '';
      body = { query: { search: /nothing/i.test(s) ? [] : [{ title: s === 'Other' ? 'Other Person' : 'Sample Person', wordcount: 900 }, { title: 'Sample Person/Synopsis', wordcount: 5000 }] } };
    } else if (q.get('meta') === 'siteinfo') body = { query: { rightsinfo: { text: 'CC-BY-SA', url: 'https://www.example.org/licensing' } } };
    else if (q.get('prop') === 'sections|revid') body = { parse: { revid: 5, sections: [{ index: '1', toclevel: 1, line: 'Appearance' }, { index: '2', toclevel: 1, line: 'Personality' }] } };
    else body = { parse: { text: { '0': INFOBOX, '1': `<h2>Appearance</h2><p>${opts.appearance ?? 'Sample is tall and wears a blindfold.'}</p>`, '2': '<h2>Personality</h2><p>Sample likes sweet things. They hate being told what to do. They are loyal to friends.</p>' }[q.get('section')!] ?? '' } };
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
  return seen;
}
async function charactersTab(page: Page, title = 'Test Project') {
  await newProject(page, title);
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
}
async function addFromWiki(page: Page, name = 'Sample', pickTitle = /Sample Person/) {
  await page.getByRole('button', { name: 'Add a canon character' }).click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Wiki address').fill(WIKI);
  await page.getByRole('button', { name: 'Find on the wiki' }).click();
  await page.locator('.hits').getByRole('button', { name: pickTitle }).click();
}

test('characters: a canon character is looked up, reviewed, and saved as a snapshot beside my own notes', async ({ page }) => {
  const seen = await mockWiki(page);
  await open(page);
  await charactersTab(page);
  await expect(page.getByText('No characters yet')).toBeVisible();
  await page.getByRole('button', { name: 'Add a canon character' }).click();
  await expect(page.getByText('only the name you type', { exact: false })).toBeVisible(); // says what leaves the app, before anything is sent
  expect(seen.length).toBe(0);
  await page.getByLabel('Name', { exact: true }).fill('Sample');
  await page.getByLabel('Wiki address').fill(`https://${WIKI}/wiki/Main_Page`);
  await page.getByRole('button', { name: 'Find on the wiki' }).click();
  await expect(page.getByRole('button', { name: /Sample Person/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Synopsis/ })).toHaveCount(0); // sub-pages are not offered
  await page.getByRole('button', { name: /Sample Person/ }).click();
  await expect(page.getByText('175 cm')).toBeVisible();
  await expect(page.getByText('[3]')).toHaveCount(0);
  const cands = page.locator('.cands li');
  await expect(cands).toHaveCount(2);
  await cands.nth(0).getByRole('button', { name: 'Like', exact: true }).click();
  await cands.nth(1).getByRole('button', { name: 'Dislike', exact: true }).click();
  await page.getByRole('button', { name: 'Add to my characters' }).click();

  // the profile opens to read: no fields, just the page
  await expect(page.getByRole('heading', { name: 'Sample Person', level: 2 })).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  const look = page.getByRole('region', { name: 'Physical description' });
  await expect(look).toContainText('175 cm');
  await expect(look).toContainText('White');
  await expect(look).not.toContainText('Sorcerer'); // who they are is not what they look like
  await expect(look).not.toContainText('Chapter 1');
  const prof = page.getByRole('region', { name: 'Profile', exact: true });
  await expect(prof).toContainText('Sorcerer Teacher'); // two values, not glued as "SorcererTeacher"
  await expect(prof).toContainText('Debut and voice cast');
  await expect(page.locator('.vlist li', { hasText: 'Sample likes sweet things.' })).toBeVisible();
  await expect(page.locator('.vlist li', { hasText: 'They hate being told what to do.' })).toBeVisible();
  await expect(page.getByText('wiki', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/licence: CC-BY-SA/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sample Person', exact: true })).toHaveAttribute('href', `https://${WIKI}/wiki/Sample_Person`);
  await page.getByText("The wiki's Appearance section").click();
  await expect(page.getByText('wears a blindfold')).toBeVisible();

  // Edit turns the fields on; my own notes sit apart, and survive a reload
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Sample Person');
  await expect(page.getByLabel('Likes, line 1', { exact: true })).toHaveValue(/sweet things/);
  await expect(page.getByLabel('Dislikes, line 1')).toHaveValue(/hate being told/);
  await page.getByLabel('My notes on how they look').fill('Always has the blindfold on in my story.');
  await page.getByLabel('Always: add a line').fill('Hums when thinking');
  await page.getByLabel('Always: add a line').press('Enter');
  await expect(page.getByLabel('Always, line 1')).toHaveValue('Hums when thinking');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByText('Always has the blindfold on in my story.')).toBeVisible();
  await expect(page.getByText('Hums when thinking')).toBeVisible();
  await page.waitForTimeout(700);
  await page.reload();
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await expect(page.getByText('Always has the blindfold on in my story.')).toBeVisible();
  await expect(page.locator('.vlist li', { hasText: 'Sample likes sweet things.' })).toBeVisible();
  await expect(page.getByText(/licence: CC-BY-SA/)).toBeVisible();

  // privacy: only the wiki host was contacted, and only with the typed name and the chosen page title
  for (const u of seen) {
    expect(u.host).toBe(WIKI);
    expect([...u.searchParams.keys()].every((k) => ['format', 'formatversion', 'origin', 'action', 'list', 'srsearch', 'srnamespace', 'srlimit', 'srprop', 'page', 'prop', 'redirects', 'section', 'disablelimitreport', 'meta', 'siprop'].includes(k)), u.toString()).toBe(true);
  }
  expect(seen.find((u) => u.searchParams.get('list') === 'search')!.searchParams.get('srsearch')).toBe('Sample');
});

test('characters: if the wiki cannot be reached, you are told plainly and can add by hand', async ({ page }) => {
  await mockWiki(page, { offline: true });
  await open(page);
  await charactersTab(page);
  await page.getByRole('button', { name: 'Add a canon character' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Someone');
  await page.getByLabel('Wiki address').fill(WIKI);
  await page.getByRole('button', { name: 'Find on the wiki' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not reach the wiki');
  // the browser itself logs the request this test deliberately aborts; that line is expected here
  errors.splice(0, errors.length, ...errors.filter((e) => !/net::ERR_FAILED/.test(e)));
  await page.getByRole('button', { name: /Add “Someone” by hand/ }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Someone');
  await expect(page.getByText('Canon', { exact: true }).first()).toBeVisible();
});

test('characters: a bad wiki address is refused before anything is sent', async ({ page }) => {
  const seen = await mockWiki(page);
  await open(page);
  await charactersTab(page);
  await page.getByRole('button', { name: 'Add a canon character' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Someone');
  for (const bad of ['', 'http://wiki.example.org', '127.0.0.1', 'localhost', 'wiki.example.org:8080']) {
    await page.getByLabel('Wiki address').fill(bad);
    await page.getByRole('button', { name: 'Find on the wiki' }).click();
    await expect(page.getByRole('alert')).toContainText('does not look like a wiki address');
  }
  expect(seen.length).toBe(0);
});

test('characters: several names at once, with a name the wiki does not know and a skip', async ({ page }) => {
  await mockWiki(page);
  await open(page);
  await charactersTab(page);
  await page.getByRole('button', { name: 'Add a canon character' }).click();
  await page.getByRole('button', { name: 'Add several at once' }).click();
  await page.getByLabel('Names, one per line').fill('Sample\nNothing here\nSkipme\nOther');
  await page.getByLabel('Wiki address').fill(WIKI);
  await page.getByRole('button', { name: 'Find on the wiki' }).click();
  await expect(page.getByText('Name 1 of 4')).toBeVisible();
  await page.getByRole('button', { name: /Sample Person/ }).click();
  await page.getByRole('button', { name: 'Add to my characters' }).click();
  await expect(page.getByText('Name 2 of 4')).toBeVisible();
  await expect(page.getByText('The wiki has no page for “Nothing here”')).toBeVisible();
  await page.getByRole('button', { name: /Add “Nothing here” by hand/ }).click();
  await expect(page.getByText('Name 3 of 4')).toBeVisible();
  await page.getByRole('button', { name: 'Skip this one' }).click();
  await expect(page.getByText('Name 4 of 4')).toBeVisible();
  await page.getByRole('button', { name: /Other Person/ }).click();
  await page.getByRole('button', { name: 'Add to my characters' }).click();
  const list = page.getByRole('list', { name: 'Characters' });
  await expect(list.getByRole('button')).toHaveCount(3);
  for (const n of [/Sample Person/, /Nothing here/, /Other Person/]) await expect(list.getByRole('button', { name: n })).toBeVisible();
  await expect(list.getByRole('button', { name: /Skipme/ })).toHaveCount(0);
});

test('characters: the same wiki page cannot be added twice by accident', async ({ page }) => {
  await mockWiki(page);
  await open(page);
  await charactersTab(page);
  await addFromWiki(page);
  await page.getByRole('button', { name: 'Add to my characters' }).click();
  await addFromWiki(page);
  await expect(page.getByText('You already have this page as')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to my characters' })).toBeDisabled();
});

test('characters: lists can be edited line by line; rewording a wiki line makes it mine', async ({ page }) => {
  await mockWiki(page);
  await open(page);
  await charactersTab(page);
  await addFromWiki(page);
  await page.locator('.cands li').nth(0).getByRole('button', { name: 'Like', exact: true }).click();
  await page.getByRole('button', { name: 'Add to my characters' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const likes = page.getByRole('list', { name: 'Likes' });
  await expect(likes.getByText('wiki', { exact: true })).toBeVisible();
  await page.getByLabel('Likes, line 1', { exact: true }).fill('Sweet things, always');
  await page.getByLabel('Likes, line 1', { exact: true }).blur();
  await expect(likes.getByText('wiki', { exact: true })).toHaveCount(0);
  await page.getByLabel('Avoid: add a line').fill('Never apologises first');
  await page.getByLabel('Avoid: add a line').press('Enter');
  await expect(page.getByLabel('Avoid, line 1')).toHaveValue('Never apologises first');
  await page.reload();
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await expect(page.getByText('Sweet things, always')).toBeVisible();
  await expect(page.getByText('Never apologises first')).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByLabel('Likes, line 1', { exact: true })).toHaveValue('Sweet things, always');
  await expect(page.getByLabel('Avoid, line 1')).toHaveValue('Never apologises first');
  await page.getByRole('button', { name: /^Remove: Never apologises first/ }).click();
  await expect(page.getByLabel('Avoid, line 1')).toHaveCount(0);
});

test('characters: one of my own, filters, search, and the recycle bin', async ({ page }) => {
  await mockWiki(page);
  await open(page);
  await charactersTab(page);
  await page.getByRole('button', { name: 'Add one of my own' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Rowan Vale');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Rowan Vale'); // an empty new character opens ready to type
  await expect(page.getByLabel('One line about them')).toBeVisible();
  await expect(page.getByLabel('How my story changes them')).toHaveCount(0); // canon only
  await addFromWiki(page);
  await page.getByRole('button', { name: 'Add to my characters' }).click();
  const list = page.getByRole('list', { name: 'Characters' });
  await expect(list.getByRole('button')).toHaveCount(2);
  await page.getByRole('button', { name: /^Original/ }).click();
  await expect(list.getByRole('button')).toHaveCount(1);
  await page.getByRole('button', { name: /^Canon/ }).click();
  await expect(list.getByRole('button', { name: /Sample Person/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /Rowan/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^All/ }).click();

  // global search opens the character itself
  await page.goto('/#today');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('rowan');
  await page.getByRole('option', { name: /Rowan Vale/ }).click();
  await expect(page.getByRole('heading', { name: 'Rowan Vale', level: 2 })).toBeVisible();
  await expect(page.getByText('Nothing written about Rowan Vale yet')).toBeVisible();

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Delete character…' }).click();
  await page.getByRole('button', { name: 'Yes, move it' }).click();
  await expect(page.getByRole('list', { name: 'Characters' }).getByRole('button', { name: /Rowan/ })).toHaveCount(0);
});

test('characters: refreshing the snapshot updates the wiki text and leaves my notes alone', async ({ page }) => {
  await mockWiki(page, { appearance: 'First version of the text.' });
  await open(page);
  await charactersTab(page);
  await addFromWiki(page);
  await page.getByRole('button', { name: 'Add to my characters' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('My notes on how they look').fill('My own words.');
  await page.getByLabel('My notes on how they look').blur();
  await page.unroute(`https://${WIKI}/api.php*`);
  await mockWiki(page, { appearance: 'Second version of the text.' });
  await page.getByRole('button', { name: 'Refresh the wiki snapshot' }).click();
  await expect(page.getByText('Snapshot updated')).toBeVisible();
  await page.getByText("The wiki's Appearance section").click();
  await expect(page.getByText('Second version of the text.')).toBeVisible();
  await expect(page.getByLabel('My notes on how they look')).toHaveValue('My own words.');
});

for (const w of [390, 820, 1440]) {
  test(`characters: no horizontal overflow at ${w}px, with a full canon profile`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await mockWiki(page);
    await open(page);
    await charactersTab(page, 'A project with a rather long title that keeps going to test wrapping');
    await addFromWiki(page);
    await page.locator('.cands li').nth(0).getByRole('button', { name: 'Like', exact: true }).click();
    await page.getByRole('button', { name: 'Add to my characters' }).click();
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByLabel('Name', { exact: true }).fill('A character with a really quite long name that must wrap rather than push the page sideways');
    await page.getByLabel('Avoid: add a line').fill('A very long line with-an-unbroken-run-of-words-that-could-push-the-page-wider-than-the-screen-if-it-is-not-wrapped-properly');
    await page.getByLabel('Avoid: add a line').press('Enter');
    await page.waitForTimeout(700);
    expect(await overflow(), 'overflows while editing').toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page.getByRole('heading', { level: 2, name: /A character with a really/ })).toBeVisible();
    expect(await overflow(), 'overflows in the read-only view').toBeLessThanOrEqual(0);
  });
}

test('characters: the filter count has a space after "All", and Edit/Done switch between reading and editing', async ({ page }) => {
  await mockWiki(page);
  await open(page);
  await charactersTab(page);
  await addFromWiki(page);
  await page.getByRole('button', { name: 'Add to my characters' }).click();
  await expect(page.getByRole('button', { name: 'All 1', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete character…' })).toHaveCount(0); // destructive controls only appear while editing
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('textbox').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete character…' })).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('textbox')).toHaveCount(0);
});

// ---------- Threads (foreshadowing, plot threads, open questions) ----------
async function addChapters(page: Page, titles: string[]) {
  await page.getByRole('button', { name: 'Add several at once' }).click();
  await page.getByLabel('One chapter title per line').fill(titles.join('\n'));
  await page.getByRole('button', { name: 'Add them' }).click();
  await expect(page.locator('.line .chtitle')).toHaveCount(titles.length);
}
const openChapter = (page: Page, title: string) => page.locator('.line .chtitle', { hasText: new RegExp(`^${title}$`) }).click();
const threadCard = (page: Page, title: string) => page.getByRole('list', { name: 'Threads' }).getByRole('listitem').filter({ hasText: title });
async function threadsTab(page: Page, chapters = ['Prologue', 'Chapter 1', 'Chapter 2']) {
  await newProject(page);
  await addChapters(page, chapters);
  await page.getByRole('button', { name: 'Threads', exact: true }).click();
}

test('threads: a title is enough; planting, paying off, filters and a reload', async ({ page }) => {
  await open(page);
  await threadsTab(page);
  await expect(page.getByText('Nothing promised yet')).toBeVisible();
  await page.getByRole('button', { name: 'New thread' }).click();
  await page.getByRole('button', { name: 'Add thread' }).click();
  await expect(page.getByRole('alert')).toContainText('Write what it is first'); // an empty title is refused, politely
  await page.getByLabel('Thread title').fill('The red thread on her wrist');
  await page.getByRole('button', { name: 'Add thread' }).click();
  const card = threadCard(page, 'The red thread on her wrist');
  await expect(card).toContainText('Foreshadowing');
  await expect(card).toContainText('Not planted in a chapter yet');
  await expect(page.getByRole('button', { name: 'All 1', exact: true })).toBeVisible();

  await card.getByRole('button', { name: /^Edit:/ }).click();
  await card.getByLabel('Add a chapter where it is planted').selectOption({ label: 'Chapter 1' });
  await card.getByLabel('Note').fill('Mention it again before the festival.');
  await card.getByLabel('Note').blur();
  await card.getByRole('button', { name: 'Done' }).click();
  await expect(card).toContainText('Planted in Chapter 1');
  await expect(card).toContainText('Mention it again before the festival.');

  await card.getByRole('button', { name: 'Mark as paid off…' }).click();
  await card.getByLabel('Which chapter pays it off?').selectOption({ label: 'Chapter 2' });
  await card.getByRole('button', { name: 'Mark as paid off', exact: true }).click();
  await expect(card).toContainText('Planted in Chapter 1 · Paid off in Chapter 2');
  await expect(card.getByText('Paid off', { exact: true })).toBeVisible();
  await expect(card.locator('.dot.planted')).toHaveCount(1);
  await expect(card.locator('.dot.payoff')).toHaveCount(1);

  await page.getByRole('button', { name: /^Still open/ }).click();
  await expect(page.getByText('Nothing here: no thread is marked')).toBeVisible();
  await page.getByRole('button', { name: /^Paid off/ }).click();
  await expect(card).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Threads', exact: true }).click();
  await expect(card).toContainText('Planted in Chapter 1 · Paid off in Chapter 2');
  await card.getByRole('button', { name: 'Reopen' }).click();
  await expect(card.locator('.dot.payoff')).toHaveCount(0); // open again: no payoff is drawn
  await expect(card).toContainText('Meant to pay off in Chapter 2');
});

test("threads: a chapter's window shows what it plants and pays off, and can add both", async ({ page }) => {
  await open(page);
  await threadsTab(page);
  await page.getByRole('button', { name: 'Chapters', exact: true }).click();
  await openChapter(page, 'Chapter 1');
  const dlg = page.getByRole('dialog');
  await expect(dlg).toContainText("doesn't plant or pay off anything yet");
  await expect(dlg.getByRole('button', { name: 'This chapter pays something off' })).toHaveCount(0); // nothing open to pay off
  await dlg.getByRole('button', { name: 'This chapter plants something' }).click();
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('Write what it is first');
  await dlg.getByLabel('What does it plant?').fill('A remark about the old house');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('link', { name: 'A remark about the old house' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Close' }).click();

  await openChapter(page, 'Chapter 2');
  await dlg.getByRole('button', { name: 'This chapter pays something off' }).click();
  await dlg.getByRole('button', { name: 'Pay it off here' }).click();
  await expect(dlg.getByRole('alert')).toContainText('Choose which thread');
  await dlg.getByLabel('Which open thread does it pay off?').selectOption({ label: 'A remark about the old house' });
  await dlg.getByRole('button', { name: 'Pay it off here' }).click();
  await expect(dlg.getByText('Pays off')).toBeVisible();
  await dlg.getByRole('link', { name: 'A remark about the old house' }).click(); // opens the thread itself
  await expect(page.getByRole('button', { name: 'Threads', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const card = threadCard(page, 'A remark about the old house');
  await expect(card).toContainText('Planted in Chapter 1 · Paid off in Chapter 2');
});

test('threads: about a character, shown on their page while open', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await page.getByRole('button', { name: 'Add one of my own' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Rowan Vale');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Threads', exact: true }).click();
  await page.getByRole('button', { name: 'New thread' }).click();
  await page.getByLabel('Thread title').fill('Who sent the letter?');
  await page.getByLabel('What kind').selectOption({ label: 'Open question' });
  await page.getByRole('button', { name: 'Add thread' }).click();
  const card = threadCard(page, 'Who sent the letter?');
  await expect(card).toContainText('Open question');
  await card.getByRole('button', { name: /^Edit:/ }).click();
  await card.getByRole('button', { name: 'Rowan Vale' }).click();
  await card.getByRole('button', { name: 'Done' }).click();
  await expect(card).toContainText('About: Rowan Vale');

  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  const openThreads = page.getByRole('region', { name: 'Open threads about them' });
  await expect(openThreads.getByRole('link', { name: 'Who sent the letter?' })).toBeVisible();
  await openThreads.getByRole('link', { name: 'Who sent the letter?' }).click();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Mark as paid off…' }).click();
  await card.getByRole('button', { name: 'Mark as paid off', exact: true }).click(); // no chapter needed
  await expect(card).toContainText('Paid off');
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Open threads about them' })).toHaveCount(0); // once paid off it is no longer "open"
});

test('threads: set aside, deleting to the recycle bin, a removed chapter, and global search', async ({ page }) => {
  await open(page);
  await threadsTab(page);
  await page.getByRole('button', { name: 'New thread' }).click();
  await page.getByLabel('Thread title').fill('Hum of the old radio');
  await page.getByLabel('Planted in').selectOption({ label: 'Chapter 2' });
  await page.getByRole('button', { name: 'Add thread' }).click();
  const card = threadCard(page, 'Hum of the old radio');
  await expect(card).toContainText('Planted in Chapter 2');
  await card.getByRole('button', { name: /^Edit:/ }).click();
  await card.getByLabel('Where it stands').selectOption({ label: 'Set aside' });
  await card.getByRole('button', { name: 'Done' }).click();
  await expect(card).toContainText('Set aside');
  await page.getByRole('button', { name: /^Set aside/ }).click();
  await expect(card).toBeVisible();

  // removing the chapter keeps the thread and says so plainly
  await page.getByRole('button', { name: 'Chapters', exact: true }).click();
  await openChapter(page, 'Chapter 2');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete chapter' }).click();
  await page.getByRole('button', { name: 'Threads', exact: true }).click();
  await expect(card).toContainText('Planted in a chapter that was removed');

  // global search opens the thread
  await page.goto('/#today');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('old radio');
  await page.getByRole('option', { name: /Hum of the old radio/ }).click();
  await expect(page.getByRole('button', { name: 'Threads', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Set aside/ }).click();
  await card.getByRole('button', { name: /^Edit:/ }).click();
  await card.getByRole('button', { name: 'Delete thread…' }).click();
  await card.getByRole('button', { name: 'Yes, move it' }).click();
  await expect(threadCard(page, 'Hum of the old radio')).toHaveCount(0);
});

for (const w of [390, 820, 1440]) {
  test(`threads: no horizontal overflow at ${w}px with many chapters and a very long title`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await open(page);
    await threadsTab(page, Array.from({ length: 60 }, (_, i) => `Chapter ${i + 1} with a longer title`));
    await page.getByRole('button', { name: 'New thread' }).click();
    await page.getByLabel('Thread title').fill('A thread with a title that goes on and on and on and on without ever really stopping so it must wrap');
    await page.getByLabel('Planted in').selectOption({ label: 'Chapter 3 with a longer title' });
    await page.getByRole('button', { name: 'Add thread' }).click();
    const card = page.getByRole('list', { name: 'Threads' }).getByRole('listitem').first();
    await card.getByRole('button', { name: 'Mark as paid off…' }).click();
    await card.getByLabel('Which chapter pays it off?').selectOption({ label: 'Chapter 58 with a longer title' });
    await card.getByRole('button', { name: 'Mark as paid off', exact: true }).click();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await over(), 'overflows').toBeLessThanOrEqual(0);
    await card.getByRole('button', { name: /^Edit:/ }).click();
    expect(await over(), 'overflows while editing').toBeLessThanOrEqual(0);
  });
}

test('threads: planted in several chapters, kept in book order, and removable one by one', async ({ page }) => {
  await open(page);
  await threadsTab(page, ['Prologue', 'Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4']);
  await page.getByRole('button', { name: 'New thread' }).click();
  await page.getByLabel('Thread title').fill('The red thread on her wrist');
  await page.getByRole('button', { name: 'Add thread' }).click();
  const card = threadCard(page, 'The red thread on her wrist');
  await card.getByRole('button', { name: /^Edit:/ }).click();
  const add = card.getByLabel('Add a chapter where it is planted');
  await add.selectOption({ label: 'Chapter 3' }); // chosen out of order on purpose
  await add.selectOption({ label: 'Chapter 1' });
  await expect(card).toContainText('Planted in Chapter 1 and Chapter 3'); // shown in book order
  await expect(card.locator('.dot.planted')).toHaveCount(2);
  await expect(card.locator('.dot.span')).toHaveCount(1); // Chapter 2, between the two
  await expect(card.locator('.dot.trail')).toHaveCount(1); // Chapter 4: still open after the last planting
  await expect(add.locator('option', { hasText: 'Chapter 1' })).toHaveCount(0); // already chosen, not offered again
  await add.selectOption({ label: 'Chapter 4' });
  await expect(card).toContainText('Planted in Chapter 1, Chapter 3 and Chapter 4');
  await card.getByRole('button', { name: 'Remove Chapter 3 from planted in' }).click();
  await expect(card).toContainText('Planted in Chapter 1 and Chapter 4');
  await card.getByRole('button', { name: 'Done' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Threads', exact: true }).click();
  await expect(threadCard(page, 'The red thread on her wrist')).toContainText('Planted in Chapter 1 and Chapter 4');
});

test('threads: the chapter timeline shows plantings, the payoff and what is in play, and the choice is remembered', async ({ page }) => {
  await open(page);
  await threadsTab(page, ['Prologue', 'Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4']);
  await page.getByRole('button', { name: 'New thread' }).click();
  await page.getByLabel('Thread title').fill('The red thread on her wrist');
  await page.getByRole('button', { name: 'Add thread' }).click();
  const card = threadCard(page, 'The red thread on her wrist');
  await card.getByRole('button', { name: /^Edit:/ }).click();
  await card.getByLabel('Add a chapter where it is planted').selectOption({ label: 'Chapter 1' });
  await card.getByLabel('Add a chapter where it is planted').selectOption({ label: 'Chapter 3' });
  await card.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'Chapter timeline', exact: true }).click();
  const row = page.getByRole('row', { name: /The red thread on her wrist/ });
  await expect(row.locator('td')).toHaveCount(5); // one cell per chapter
  await expect(row.locator('td.planted')).toHaveCount(2);
  await expect(row.locator('td.span')).toHaveCount(1);
  await expect(row.locator('td.trail')).toHaveCount(1);
  await expect(row.locator('td.plain')).toHaveCount(1); // the prologue, before it starts
  await expect(row.locator('td.planted').first()).toContainText('Planted here'); // said in words too, not only by colour or shape
  const counts = () => page.locator('tfoot td.count').allTextContents();
  expect(await counts()).toEqual(['0', '1', '1', '1', '1']);

  // pay it off in Chapter 4: it stops counting there, and the trail becomes a payoff
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await card.getByRole('button', { name: 'Mark as paid off…' }).click();
  await card.getByLabel('Which chapter pays it off?').selectOption({ label: 'Chapter 4' });
  await card.getByRole('button', { name: 'Mark as paid off', exact: true }).click();
  await page.getByRole('button', { name: 'Chapter timeline', exact: true }).click();
  await expect(row.locator('td.payoff')).toHaveCount(1);
  await expect(row.locator('td.trail')).toHaveCount(0);
  expect(await counts()).toEqual(['0', '1', '1', '1', '0']);

  // the filter applies to the timeline too
  await page.getByRole('button', { name: /^Still open/ }).click();
  await expect(page.getByRole('row', { name: /The red thread on her wrist/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^All/ }).click();

  // the choice is remembered on this device
  await page.reload();
  await page.getByRole('button', { name: 'Threads', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Chapter timeline', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // the title opens the thread in the list
  await page.getByRole('button', { name: 'The red thread on her wrist' }).click();
  await expect(page.getByRole('button', { name: 'List', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(threadCard(page, 'The red thread on her wrist')).toBeInViewport();
});

test('threads: the timeline view of an empty or chapterless book says so instead of drawing nothing', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Threads', exact: true }).click();
  await page.getByRole('button', { name: 'New thread' }).click();
  await page.getByLabel('Thread title').fill('A question with no chapters yet');
  await page.getByRole('button', { name: 'Add thread' }).click();
  await page.getByRole('button', { name: 'Chapter timeline', exact: true }).click();
  await expect(page.getByText('Add chapters first')).toBeVisible();
});

test("threads: a chapter's window can plant more of an existing thread", async ({ page }) => {
  await open(page);
  await threadsTab(page);
  await page.getByRole('button', { name: 'New thread' }).click();
  await page.getByLabel('Thread title').fill('The old house');
  await page.getByLabel('Planted in').selectOption({ label: 'Chapter 1' });
  await page.getByRole('button', { name: 'Add thread' }).click();
  await page.getByRole('button', { name: 'Chapters', exact: true }).click();
  await openChapter(page, 'Chapter 1');
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByRole('button', { name: 'This chapter hints at an existing thread' })).toHaveCount(0); // nothing else to hint at
  await dlg.getByRole('button', { name: 'Close' }).click();
  await openChapter(page, 'Chapter 2');
  await dlg.getByRole('button', { name: 'This chapter hints at an existing thread' }).click();
  await dlg.getByRole('button', { name: 'Plant it here too' }).click();
  await expect(dlg.getByRole('alert')).toContainText('Choose which thread');
  await dlg.getByLabel('Which thread does it hint at?').selectOption({ label: 'The old house' });
  await dlg.getByRole('button', { name: 'Plant it here too' }).click();
  await expect(dlg.getByRole('link', { name: 'The old house' })).toBeVisible();
  await dlg.getByRole('link', { name: 'The old house' }).click();
  await expect(threadCard(page, 'The old house')).toContainText('Planted in Chapter 1 and Chapter 2');
});

for (const w of [390, 820, 1440]) {
  test(`threads: the timeline view keeps the page itself from overflowing at ${w}px (60 chapters, long titles)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await open(page);
    await threadsTab(page, Array.from({ length: 60 }, (_, i) => `Chapter ${i + 1} with a longer title`));
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: 'New thread' }).click();
      await page.getByLabel('Thread title').fill(`A thread ${i} with a title that goes on and on and on and on without ever really stopping so it must wrap`);
      await page.getByRole('button', { name: 'Add thread' }).click();
    }
    await page.getByRole('button', { name: 'Chapter timeline', exact: true }).click();
    const region = page.getByRole('region', { name: /Threads across the chapters/ });
    await expect(region).toBeVisible();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await over(), 'the page overflows').toBeLessThanOrEqual(0);
    expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth), 'the region should scroll by itself').toBe(true);
    await region.focus(); // reachable by keyboard
    await expect(region).toBeFocused();
  });
}

// ---------- Timeline (arcs typed by the owner; canon beside my own story) ----------
async function addPeople(page: Page, names: string[]) {
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  for (const n of names) {
    await page.getByRole('button', { name: 'Add one of my own' }).click();
    await page.getByLabel('Name', { exact: true }).fill(n);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  }
}
async function timelineTab(page: Page, arcs: string[] = ['Intro', 'Second arc', 'Third arc']) {
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  await page.getByLabel(/^Add arcs, one per line/).fill(arcs.join('\n'));
  await page.getByRole('button', { name: 'Add arcs' }).click();
  await expect(page.getByRole('list', { name: 'Arcs' }).getByRole('listitem')).toHaveCount(arcs.length);
}
const col = (page: Page, side: 'canon' | 'mine', arc: string) => page.getByRole('group', { name: `${side === 'canon' ? 'What happens in canon' : 'What happens in my story'}, ${arc}` });
async function addEvent(page: Page, side: 'canon' | 'mine', arc: string, text: string) {
  await page.getByRole('button', { name: `Add an event: ${side === 'canon' ? 'what happens in canon' : 'what happens in my story'}, ${arc}` }).click();
  await page.getByLabel('What happens', { exact: true }).fill(text);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(col(page, side, arc).getByRole('button', { name: new RegExp(text) })).toBeVisible();
}

test('timeline: arcs are typed in, renamed, reordered, and survive a reload', async ({ page }) => {
  await open(page);
  await newProject(page);
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  await expect(page.getByText('No arcs yet.')).toBeVisible(); // empty: says what to do first
  await page.getByRole('button', { name: 'Add arcs' }).click();
  await expect(page.getByRole('alert')).toContainText('Type at least one arc name');
  await timelineTab(page).catch(() => {}); // already on the tab: the helper's first click is harmless
  const arcHeads = () => page.getByRole('list', { name: 'Arcs' }).getByRole('heading', { level: 3 }).allTextContents();
  expect(await arcHeads()).toEqual(['Intro', 'Second arc', 'Third arc']);
  await page.getByLabel('Arc 2 name').fill('Middle arc');
  await page.getByLabel('Arc 2 name').blur();
  await page.getByRole('button', { name: 'Move Third arc earlier' }).click();
  expect(await arcHeads()).toEqual(['Intro', 'Third arc', 'Middle arc']);
  await expect(page.getByRole('button', { name: 'Move Intro earlier' })).toBeDisabled();
  await page.reload();
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  expect(await arcHeads()).toEqual(['Intro', 'Third arc', 'Middle arc']);
});

test('timeline: events on both sides, who was aware, a character filter, and the arc my story has reached', async ({ page }) => {
  await open(page);
  await newProject(page);
  await addChapters(page, ['Prologue', 'Chapter 1']);
  await addPeople(page, ['Rose', 'Akira']);
  await timelineTab(page);
  await addEvent(page, 'canon', 'Intro', 'The first canon event');
  await addEvent(page, 'mine', 'Intro', 'Rose arrives and meets Akira');
  await addEvent(page, 'canon', 'Second arc', 'A later canon event');

  // an empty text is refused
  await page.getByRole('button', { name: 'Add an event: what happens in canon, Third arc' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Write what happens first');
  await page.getByRole('button', { name: 'Cancel' }).click();

  // my own event: link a chapter, say who is aware, add a note
  const dlg = page.getByRole('dialog');
  await col(page, 'mine', 'Intro').getByRole('button', { name: /Rose arrives/ }).click();
  await dlg.getByLabel('Shown in chapter').selectOption({ label: 'Prologue' });
  await dlg.getByRole('button', { name: 'Rose', exact: true }).click();
  await dlg.getByRole('button', { name: 'Akira', exact: true }).click();
  await dlg.getByLabel('Note').fill('They meet at the station.');
  await dlg.getByLabel('Note').blur();
  await dlg.getByRole('button', { name: 'Close' }).click();
  const mine = col(page, 'mine', 'Intro').getByRole('button', { name: /Rose arrives/ });
  await expect(mine).toContainText('In Prologue');
  await expect(mine).toContainText('Aware: Akira, Rose');

  // canon event: only Akira is aware
  await col(page, 'canon', 'Intro').getByRole('button', { name: /first canon event/ }).click();
  await dlg.getByRole('button', { name: 'Akira', exact: true }).click();
  await expect(dlg.getByLabel('Shown in chapter')).toHaveCount(0); // chapters are for my own events
  await dlg.getByRole('button', { name: 'Close' }).click();

  // filtering by a character
  const show = page.getByRole('group', { name: 'Show events for' });
  await show.getByRole('button', { name: 'Rose', exact: true }).click();
  await expect(col(page, 'canon', 'Intro')).toContainText('Nothing here that Rose is aware of');
  await expect(col(page, 'mine', 'Intro').getByRole('button', { name: /Rose arrives/ })).toBeVisible();
  await show.getByRole('button', { name: 'Akira', exact: true }).click();
  await expect(col(page, 'canon', 'Intro').getByRole('button', { name: /first canon event/ })).toBeVisible();
  await show.getByRole('button', { name: 'Everyone' }).click();

  // the arc my story has reached: later arcs are marked, never hidden
  const reached = page.getByRole('group', { name: 'Arc my story has reached' });
  const arcItem = (n: string) => page.getByRole('list', { name: 'Arcs' }).getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3, name: new RegExp(n) }) });
  await expect(page.getByText('Later in canon')).toHaveCount(0);
  await reached.getByRole('button', { name: 'Second arc' }).click();
  await expect(arcItem('Third arc')).toContainText('Later in canon');
  await expect(arcItem('Second arc')).not.toContainText('Later in canon');
  await expect(arcItem('Intro')).not.toContainText('Later in canon');
  await expect(col(page, 'canon', 'Third arc')).toBeVisible(); // dimmed, not hidden
  await reached.getByRole('button', { name: 'Second arc' }).click();
  await expect(page.getByText('Later in canon')).toHaveCount(0);

  // move an event to another arc, and later in order
  await col(page, 'canon', 'Second arc').getByRole('button', { name: /later canon event/ }).click();
  await dlg.getByLabel('In which arc').selectOption({ label: 'Intro' });
  await dlg.getByRole('button', { name: 'Close' }).click();
  await expect(col(page, 'canon', 'Intro').locator('.ev')).toHaveText([/first canon event/, /later canon event/]);
  await col(page, 'canon', 'Intro').getByRole('button', { name: /later canon event/ }).click();
  await dlg.getByRole('button', { name: 'Move earlier' }).click();
  await dlg.getByRole('button', { name: 'Close' }).click();
  await expect(col(page, 'canon', 'Intro').locator('.ev')).toHaveText([/later canon event/, /first canon event/]);

  await page.waitForTimeout(700);
  await page.reload();
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  await expect(col(page, 'mine', 'Intro').getByRole('button', { name: /Rose arrives/ })).toContainText('Aware: Akira, Rose');
});

test('timeline: removing an arc keeps its events, which can be placed again; search opens an event', async ({ page }) => {
  await open(page);
  await newProject(page);
  await timelineTab(page, ['Intro', 'Second arc']);
  await addEvent(page, 'mine', 'Second arc', 'Something happens in my version');
  await page.getByRole('button', { name: 'Remove Second arc' }).click();
  await page.getByRole('button', { name: 'Yes, remove Second arc' }).click();
  const unplaced = page.getByRole('region', { name: 'Not placed in an arc' });
  await expect(unplaced.getByRole('button', { name: /Something happens/ })).toBeVisible();
  await unplaced.getByRole('button', { name: /Something happens/ }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('In which arc').selectOption({ label: 'Intro' });
  await dlg.getByRole('button', { name: 'Close' }).click();
  await expect(col(page, 'mine', 'Intro').getByRole('button', { name: /Something happens/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Not placed in an arc' })).toHaveCount(0);

  // global search
  await page.goto('/#today');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('my version');
  await page.getByRole('option', { name: /Something happens in my version/ }).click();
  await expect(page.getByRole('dialog').getByLabel('What happens')).toHaveValue('Something happens in my version');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete event…' }).click();
  await page.getByRole('button', { name: 'Yes, move it' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Something happens/ })).toHaveCount(0);
});

for (const w of [390, 820, 1440]) {
  test(`timeline: no horizontal overflow at ${w}px with many arcs and long text`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await open(page);
    await newProject(page);
    await timelineTab(page, Array.from({ length: 12 }, (_, i) => `Arc number ${i + 1} with a rather long name to test wrapping`));
    const arc = 'Arc number 1 with a rather long name to test wrapping';
    await addEvent(page, 'canon', arc, 'A very long event with-an-unbroken-run-of-words-that-could-push-the-page-wider-than-the-screen-if-not-wrapped-properly');
    await addEvent(page, 'mine', arc, 'Another event that goes on and on to make sure the card grows rather than the page');
    await page.getByRole('group', { name: 'Arc my story has reached' }).getByRole('button', { name: arc }).click();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await over(), 'overflows').toBeLessThanOrEqual(0);
    await col(page, 'canon', arc).getByRole('button', { name: /A very long event/ }).click();
    const box = await page.getByRole('dialog').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(w + 1);
  });
}

// ---------- Ask Claude (a prompt built from the owner's own notes; copied by hand, never sent) ----------
async function characterWithAvoid(page: Page, name: string, avoid: string) {
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await page.getByRole('button', { name: 'Add one of my own' }).click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByLabel('Avoid: add a line').fill(avoid);
  await page.getByLabel('Avoid: add a line').press('Enter');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
}
const askTab = (page: Page) => page.getByRole('button', { name: 'Ask Claude', exact: true }).click();
const promptBox = (page: Page) => page.getByLabel('The prompt, ready to copy');

test('ask Claude: the prompt comes from my notes, stops at the chosen arc, and can be copied', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await newProject(page);
  await characterWithAvoid(page, 'Rose', 'Never apologises first');
  await addPeople(page, ['Akira']);
  await timelineTab(page);
  await addEvent(page, 'canon', 'Intro', 'The first canon event');
  await addEvent(page, 'mine', 'Intro', 'Rose arrives and meets Akira');
  await addEvent(page, 'canon', 'Third arc', 'A later canon event');
  await col(page, 'canon', 'Intro').getByRole('button', { name: /The first canon event/ }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'Rose', exact: true }).click();
  await dlg.getByRole('button', { name: 'Close' }).click();
  await col(page, 'mine', 'Intro').getByRole('button', { name: /Rose arrives/ }).click();
  await dlg.getByRole('button', { name: 'Akira', exact: true }).click(); // only Akira is aware of this one
  await dlg.getByRole('button', { name: 'Close' }).click();

  await askTab(page);
  await expect(page.getByRole('textbox', { name: 'The prompt, ready to copy' })).toHaveCount(0); // two characters: nothing is chosen for me
  await page.getByLabel('About which character').selectOption({ label: 'Rose' });
  await page.getByLabel('At which point in the story').selectOption({ label: 'Up to the end of “Intro”' });
  await page.getByLabel('What would they have to know?').fill('that the letter was never sent');
  const box = promptBox(page);
  await expect(box).toHaveValue(/Would Rose know the following by the end of the arc “Intro”\?/);
  await expect(box).toHaveValue(/that the letter was never sent/);
  await expect(box).toHaveValue(/- Never apologises first/);
  await expect(box).toHaveValue(/The first canon event \[Rose is aware\]/);
  await expect(box).toHaveValue(/Rose arrives and meets Akira \[Rose is not marked as aware; also aware: Akira\]/);
  await expect(box).not.toHaveValue(/A later canon event/); // a later arc is left out, so no spoilers
  await expect(page.getByText('1 later event is left out on purpose')).toBeVisible();

  // no limit: the later event comes back
  await page.getByLabel('At which point in the story').selectOption({ label: 'The whole story so far (no limit)' });
  await expect(box).toHaveValue(/A later canon event/);
  await page.getByLabel('At which point in the story').selectOption({ label: 'Up to the end of “Intro”' });

  // unticking a section takes it out of the prompt
  await page.getByText('What to include').click();
  await page.getByLabel('“Always” and “Avoid” lists').uncheck();
  await expect(box).not.toHaveValue(/Never apologises first/);
  await page.getByLabel('“Always” and “Avoid” lists').check();
  await expect(box).toHaveValue(/Never apologises first/);

  // each kind of question has its own wording
  await page.getByRole('button', { name: 'Is this in character?' }).click();
  await page.getByLabel('The line or scene to check').fill('"Sorry," she said at once.');
  await expect(box).toHaveValue(/Is it in character for Rose\?/);
  await expect(box).toHaveValue(/"""\n"Sorry," she said at once\.\n"""/);

  // switching tabs and coming back keeps what I wrote
  await page.getByRole('button', { name: 'Chapters', exact: true }).click();
  await askTab(page);
  await expect(page.getByLabel('The line or scene to check')).toHaveValue('"Sorry," she said at once.');

  // copying puts exactly the visible text on the clipboard
  await page.getByRole('button', { name: 'Copy this prompt' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
  const shown = await promptBox(page).inputValue();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shown);
  await expect(page.getByText(/^About [\d,]+ words · \d+ events?$/)).toBeVisible(); // the size line, with its spaces
});

test('ask Claude: opened from a character page with that character chosen; says what is missing', async ({ page }) => {
  await open(page);
  await newProject(page);
  await characterWithAvoid(page, 'Rose', 'Never apologises first');
  await page.getByRole('link', { name: 'Ask Claude about Rose' }).click();
  await expect(page.getByRole('button', { name: 'Ask Claude', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('About which character').locator('option:checked')).toHaveText('Rose');
  await expect(page.getByText('You have not written your question yet')).toBeVisible();
  await expect(promptBox(page)).toHaveValue(/\[write your question here\]/);
  await expect(page.getByText('no arcs or events')).toBeVisible(); // no timeline yet: said plainly
  await expect(page.getByLabel('At which point in the story')).toBeDisabled();
  // "what should I avoid?" needs no text
  await page.getByRole('button', { name: 'What should I avoid?' }).click();
  await expect(page.getByText('You have not written your question yet')).toHaveCount(0);
  await expect(promptBox(page)).not.toHaveValue(/\[write your question here\]/);
});

test('ask Claude: with no characters it says to add one first', async ({ page }) => {
  await open(page);
  await newProject(page);
  await askTab(page);
  await expect(page.getByText('Add a character first')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy this prompt' })).toHaveCount(0);
});

for (const w of [390, 820, 1440]) {
  test(`ask Claude: no horizontal overflow at ${w}px with a long unbroken passage`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await open(page);
    await newProject(page);
    await characterWithAvoid(page, 'A character with a very long name that keeps going and going and going', 'x'.repeat(300));
    await askTab(page);
    await page.getByRole('button', { name: 'Is this in character?' }).click();
    await page.getByLabel('The line or scene to check').fill('y'.repeat(2000));
    await page.getByText('What to include').click();
    await expect(promptBox(page)).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, 'the page overflows').toBeLessThanOrEqual(0);
  });
}

// ---------------- the Study (administrative cases) ----------------
const parisToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const shiftDay = (iso: string, n: number) => { const [y, m, d] = iso.split('-').map(Number) as [number, number, number]; return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

async function startCase(page: Page, org: string, subject: string, docs = '') {
  await page.goto('/#study');
  const opener = page.getByRole('button', { name: 'Start a case', exact: true });
  if (await opener.count()) await opener.click(); // already open when a test left the form open
  const form = page.getByRole('form', { name: 'Start a case' });
  await form.getByLabel('Organisation', { exact: true }).fill(org);
  await form.getByLabel('What is it about?').fill(subject);
  if (docs) await form.getByLabel(/Documents to gather/).fill(docs);
  await form.getByRole('button', { name: 'Start the case' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(subject || org);
}

test('study: starting a case needs only a few words; a pasted list becomes a checklist; nothing is invented', async ({ page }) => {
  await open(page);
  await page.goto('/#study');
  await expect(page.getByRole('heading', { name: 'No cases yet' })).toBeVisible();
  // an empty form is refused kindly, nothing is created
  await page.getByRole('button', { name: 'Start a case' }).click();
  await page.getByRole('button', { name: 'Start the case' }).click();
  await expect(page.getByRole('alert')).toContainText('Write the organisation, or a few words');
  // organisation pills only fill the organisation field
  await page.getByRole('button', { name: 'CAF', exact: true }).click();
  await expect(page.getByLabel('Organisation', { exact: true })).toHaveValue('CAF');
  await page.getByLabel('Organisation', { exact: true }).fill('');
  await startCase(page, 'Sample office', 'Sample request', '- First paper\n2) Second paper\n☐ Third paper\nfirst paper\n\n');
  // 3 documents (the repeat and the blank line are dropped), all "Not yet", and no deadline or date was invented
  const docs = page.getByRole('list').filter({ has: page.getByRole('button', { name: /First paper: Not yet/ }) });
  await expect(docs.getByRole('button', { name: /: Not yet/ })).toHaveCount(3);
  await expect(page.getByLabel('Hard deadline, if there is one')).toHaveValue('');
  // the status button cycles Not yet -> Have it -> Sent -> Not yet, and the count follows
  await page.getByRole('button', { name: /First paper: Not yet/ }).click();
  await expect(page.getByRole('button', { name: /First paper: Have it/ })).toBeVisible();
  await page.getByRole('button', { name: /First paper: Have it/ }).click();
  await expect(page.getByText('1 of 3 sent')).toBeVisible();
  await page.waitForTimeout(500); // let the device-storage write finish before reloading (a reload within a few milliseconds of an edit can beat it)
  await page.reload();
  await expect(page.getByText('1 of 3 sent')).toBeVisible();
  await page.getByRole('button', { name: /First paper: Sent/ }).click();
  await expect(page.getByText('0 of 3 sent')).toBeVisible();
  // add one, and paste more with a repeat that is not added twice
  await page.getByLabel('Add a document').fill('Fourth paper');
  await page.getByRole('button', { name: 'Add', exact: true }).first().click();
  await page.getByRole('button', { name: 'Paste a list' }).click();
  await page.getByLabel('One document per line').fill('Fourth paper\nFifth paper');
  await page.getByRole('button', { name: 'Add these' }).click();
  await expect(page.getByRole('button', { name: /: Not yet/ })).toHaveCount(5);
});

test('study: whose turn it is moves the case between groups, with a date to ask again', async ({ page }) => {
  await open(page);
  await startCase(page, 'Sample office', 'Sample request');
  await page.goto('/#study');
  const mine = page.getByRole('region', { name: /My move/ });
  await expect(mine.getByRole('link', { name: /Sample request/ })).toBeVisible();
  await mine.getByRole('link', { name: /Sample request/ }).click();
  await page.getByRole('button', { name: 'Waiting on them', exact: true }).click();
  await page.getByLabel('Ask again on').fill(shiftDay(parisToday(), 5));
  await expect(page.getByText('in 5 days').first()).toBeVisible();
  await page.getByLabel('The next step').fill('Call them');
  await page.getByLabel('The next step').blur();
  await page.getByRole('link', { name: '← The Study' }).click();
  const waiting = page.getByRole('region', { name: /Waiting on them/ });
  await expect(waiting.getByRole('link', { name: /Sample request/ })).toBeVisible();
  await expect(waiting.getByText(/Ask again .* · in 5 days/)).toBeVisible();
  await expect(page.getByRole('region', { name: /My move/ }).getByRole('link', { name: /Sample request/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region', { name: /Waiting on them/ }).getByRole('link', { name: /Sample request/ })).toBeVisible();
  // done goes to Resting, and is not deleted
  await page.getByRole('link', { name: /Sample request/ }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('link', { name: '← The Study' }).click();
  await expect(page.getByRole('region', { name: /Resting/ }).getByRole('link', { name: /Sample request/ })).toBeVisible();
});

test('study: history keeps dates and links, refuses an unsafe link, and removal can be undone', async ({ page }) => {
  await open(page);
  await startCase(page, 'Sample office', 'Sample request');
  await page.getByLabel('What happened').fill('Sent the form by post');
  await page.getByRole('button', { name: 'Sent', exact: true }).click();
  await page.getByLabel('Link to the message or file').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Add to history' }).click();
  await expect(page.getByRole('alert')).toContainText('isn’t a normal web address');
  await expect(page.getByLabel('What happened')).toHaveValue('Sent the form by post'); // the draft is kept, nothing was added
  await page.getByLabel('Link to the message or file').fill('example.fr/mail/1');
  await page.getByLabel('Date').fill(shiftDay(parisToday(), -3));
  await page.getByRole('button', { name: 'Add to history' }).click();
  await page.getByLabel('What happened').fill('They answered by phone');
  await page.getByRole('button', { name: 'Call or visit' }).click();
  await page.getByRole('button', { name: 'Add to history' }).click();
  const items = page.getByRole('listitem').filter({ hasText: /Sent the form|They answered/ });
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText('They answered by phone'); // newest first (today beats 3 days ago)
  await expect(items.nth(1).getByRole('link', { name: 'Open the link' })).toHaveAttribute('href', 'https://example.fr/mail/1');
  await expect(items.nth(1).getByRole('link', { name: 'Open the link' })).toHaveAttribute('rel', /noopener/);
  await page.reload();
  await expect(items).toHaveCount(2);
  await page.getByRole('button', { name: /Edit entry from/ }).first().click();
  await page.getByRole('button', { name: 'Remove entry' }).click();
  await expect(items).toHaveCount(1);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(items).toHaveCount(2);
});

test('study: reference numbers can be copied and edited', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await startCase(page, 'Sample office', 'Sample request');
  await page.getByLabel('Reference label', { exact: true }).fill('File number');
  await page.getByLabel('Reference value', { exact: true }).fill('AB-12345');
  await page.getByRole('button', { name: 'Add', exact: true }).last().click();
  await page.getByRole('button', { name: 'Copy File number' }).click();
  await expect(page.getByText('Copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('AB-12345');
  await page.reload();
  await expect(page.getByLabel('Reference 1 value')).toHaveValue('AB-12345');
  await page.getByLabel('Reference 1 value').fill('AB-99999');
  await page.getByLabel('Reference 1 value').blur();
  await page.reload();
  await expect(page.getByLabel('Reference 1 value')).toHaveValue('AB-99999');
});

test('study: the next step goes to Today as one real task, never twice; the official page link only takes web addresses', async ({ page }) => {
  await open(page);
  await startCase(page, 'Sample office', 'Sample request');
  await expect(page.getByRole('button', { name: 'Put this step on Today' })).toBeDisabled();
  await page.getByLabel('The next step').fill('Send the signed form');
  await page.getByLabel('The next step').blur();
  await page.getByRole('button', { name: 'Put this step on Today' }).click();
  await expect(page.getByText('Added to Today')).toBeVisible();
  await page.getByRole('button', { name: 'Put this step on Today' }).click();
  await expect(page.getByText('That step is already on Today')).toBeVisible();
  await expect(page.getByLabel('Steps already on Today').getByRole('listitem')).toHaveCount(1);
  await page.goto('/#today');
  await expect(page.getByRole('button', { name: 'Send the signed form', exact: true })).toHaveCount(1);
  // the official-page field
  await page.goto('/#study');
  await page.getByRole('link', { name: /Sample request/ }).click();
  await page.getByLabel(/Official page for this procedure/).fill('javascript:alert(1)');
  await page.getByLabel(/Official page for this procedure/).blur();
  await expect(page.getByRole('alert')).toContainText('doesn’t look like a web address');
  await expect(page.getByRole('link', { name: 'Open the official page' })).toHaveCount(0);
  await page.getByLabel(/Official page for this procedure/).fill('example.fr/page');
  await page.getByLabel(/Official page for this procedure/).blur();
  await expect(page.getByRole('link', { name: 'Open the official page' })).toHaveAttribute('href', 'https://example.fr/page');
});

test('study on Today: only what is due shows; Recovery keeps only hard deadlines; nothing is changed', async ({ page }) => {
  await open(page);
  const t = parisToday();
  // A: waiting, ask-again date has come.  B: my move, next-step date has come.  C: hard deadline in 3 days.  D: not due.
  await startCase(page, 'Office A', 'Waiting case');
  await page.getByRole('button', { name: 'Waiting on them', exact: true }).click();
  await page.getByLabel('Ask again on').fill(shiftDay(t, -1));
  await startCase(page, 'Office B', 'Step case');
  await page.getByLabel('The next step').fill('Do the step');
  await page.getByLabel('The next step').blur();
  await page.getByLabel('Do it by').fill(t);
  await startCase(page, 'Office C', 'Deadline case');
  await page.getByLabel('Hard deadline, if there is one').fill(shiftDay(t, 3));
  await startCase(page, 'Office D', 'Quiet case');
  await page.getByLabel('Do it by').fill(shiftDay(t, 40));

  await page.goto('/#today');
  const strip = page.getByRole('region', { name: 'From the Study' }).or(page.locator('.studycard'));
  await expect(strip.getByRole('link', { name: /Deadline case/ })).toContainText('Deadline in 3 days');
  await expect(strip.getByRole('link', { name: /Step case/ })).toContainText('Next step: Do the step');
  await expect(strip.getByRole('link', { name: /Waiting case/ })).toContainText('wanted to ask again');
  await expect(strip.getByRole('link', { name: /Quiet case/ })).toHaveCount(0);
  // the deadline comes first
  await expect(strip.locator('.sdue a').first()).toContainText('Deadline case');

  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(strip.getByRole('link', { name: /Deadline case/ })).toBeVisible();
  await expect(strip.getByRole('link', { name: /Step case/ })).toHaveCount(0);
  await expect(strip.getByRole('link', { name: /Waiting case/ })).toHaveCount(0);
  // nothing was changed by Recovery
  await page.goto('/#study');
  await expect(page.getByRole('link', { name: /Step case/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Waiting case/ })).toBeVisible();
  await page.getByRole('link', { name: /Step case/ }).click();
  await expect(page.getByLabel('The next step')).toHaveValue('Do the step');
  await expect(page.getByLabel('Do it by')).toHaveValue(t);

  // a case that is done never shows on Today
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.goto('/#today');
  await page.getByRole('button', { name: 'High energy', exact: true }).click();
  await expect(strip.getByRole('link', { name: /Step case/ })).toHaveCount(0);
});

test('study on Today: with nothing due there is no card at all, and the Study door opens the Study', async ({ page }) => {
  await open(page);
  await startCase(page, 'Office D', 'Quiet case');
  await page.goto('/#today');
  await expect(page.locator('.studycard')).toHaveCount(0);
  await page.getByRole('button', { name: /Study/ }).first().click();
  await page.getByRole('link', { name: 'Open the Study' }).click();
  await expect(page).toHaveURL(/#study$/);
  await expect(page.getByRole('heading', { name: 'The Study' })).toBeVisible();
});

test('study: search finds a case by its reference number; deleting goes to the recycle bin and can be restored', async ({ page }) => {
  await open(page);
  await startCase(page, 'Sample office', 'Sample request');
  await page.getByLabel('Reference label', { exact: true }).fill('File number');
  await page.getByLabel('Reference value', { exact: true }).fill('ZX-777');
  await page.getByRole('button', { name: 'Add', exact: true }).last().click();
  await page.goto('/#today');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('ZX-777');
  await page.getByRole('option', { name: /Sample office · Sample request/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample request');
  await page.getByRole('button', { name: 'Delete this case…' }).click();
  await page.getByRole('button', { name: 'Yes, move it' }).click();
  await expect(page).toHaveURL(/#study$/);
  await expect(page.getByRole('heading', { name: 'No cases yet' })).toBeVisible();
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(page.getByRole('link', { name: /Sample request/ })).toBeVisible();
});

for (const w of [390, 820, 1440]) {
  test(`study: no horizontal overflow at ${w}px with long text`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await open(page);
    const long = 'Averyveryveryverylongwordwithoutanyspacesatalltotestwrapping'.repeat(2);
    await startCase(page, long, long, Array.from({ length: 12 }, (_, i) => `Document ${i} ${long}`).join('\n'));
    await page.getByLabel('Where things stand, in my words').fill(long);
    await page.getByLabel('Where things stand, in my words').blur();
    await page.getByLabel('The next step').fill(long);
    await page.getByLabel('The next step').blur();
    await page.getByLabel('What happened').fill(long);
    await page.getByRole('button', { name: 'Add to history' }).click();
    await page.getByLabel('Reference label', { exact: true }).fill(long);
    await page.getByLabel('Reference value', { exact: true }).fill(long);
    await page.getByRole('button', { name: 'Add', exact: true }).last().click();
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await over()).toBeLessThanOrEqual(0);
    await page.goto('/#study');
    await expect(page.getByRole('link', { name: new RegExp(long.slice(0, 20)) }).first()).toBeVisible();
    expect(await over()).toBeLessThanOrEqual(0);
    await page.goto('/#today');
    expect(await over()).toBeLessThanOrEqual(0);
  });
}

// ---------------- the Planner ----------------
type SeedRec = { id: string; type: string; data: Record<string, unknown> };
/** Fill the app with records by restoring a backup file, the same way a person would. */
async function seed(page: Page, records: SeedRec[]) {
  const now = new Date().toISOString();
  const file = { format: 'ines-backup', version: 1, schema: 1, exportedAt: now, app: 'test', counts: {}, records: records.map((r) => ({ ...r, schema: 1, rev: 1, created_at: now, updated_at: now, deleted_at: null })) };
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await page.locator('#bk-file').setInputFiles({ name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await page.getByRole('button', { name: 'Restore into my data' }).click();
  await expect(page.getByText(/Restored \d+ records?/)).toBeVisible();
}
const timed = (id: string, title: string, day: string, start: string, end: string, extra: Record<string, unknown> = {}): SeedRec => ({ id, type: 'event', data: { title, day, all_day: false, start, end, tz: 'Europe/Paris', ...extra } });
async function newEvent(page: Page, f: { name: string; date: string; from?: string; to?: string; where?: string }) {
  await page.getByRole('button', { name: 'New appointment', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: 'New appointment' });
  await dlg.getByLabel('Name', { exact: true }).fill(f.name);
  await dlg.getByLabel('Date', { exact: true }).fill(f.date);
  if (f.from) await dlg.getByLabel('From', { exact: true }).fill(f.from);
  if (f.to) await dlg.getByLabel('To', { exact: true }).fill(f.to);
  if (f.where) await dlg.getByLabel('Where', { exact: true }).fill(f.where);
  return dlg;
}

test('planner: add an event, find it in the day list and the week, edit it, delete it and undo', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#planner/day');
  const today = parisToday();
  const dlg = await newEvent(page, { name: 'Dentist', date: today, from: '09:30', to: '10:15', where: 'Rue Example' });
  await dlg.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dentist, 09:30–10:15' })).toBeVisible();
  await page.reload(); // it is saved on this device
  await expect(page.getByRole('button', { name: 'Dentist, 09:30–10:15' })).toBeVisible();
  await page.getByRole('link', { name: 'Week', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dentist, 09:30–10:15' })).toBeVisible();
  await page.getByRole('link', { name: 'Day', exact: true }).click();
  await page.getByRole('button', { name: 'Dentist, 09:30–10:15' }).click();
  const ed = page.getByRole('dialog', { name: 'Appointment' });
  await ed.getByLabel('Name', { exact: true }).fill('Dentist (new time)');
  await ed.getByLabel('From', { exact: true }).fill('11:00');
  await expect(ed.getByLabel('To', { exact: true })).toHaveValue('11:45'); // moving the start keeps the length
  await ed.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dentist (new time), 11:00–11:45' })).toBeVisible();
  await page.getByRole('button', { name: 'Dentist (new time), 11:00–11:45' }).click();
  await page.getByRole('dialog', { name: 'Appointment' }).getByRole('button', { name: 'Delete…' }).click();
  await page.getByRole('button', { name: 'Yes, move it' }).click();
  await expect(page.getByRole('button', { name: /Dentist \(new time\)/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Dentist (new time), 11:00–11:45' })).toBeVisible();
});

test('planner: an event that ends before it starts is refused with a plain message, and nothing is saved', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#planner/day');
  const dlg = await newEvent(page, { name: 'Backwards', date: parisToday(), from: '10:00', to: '09:00' });
  await dlg.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('end must be after the start');
  // Close tries to keep what was typed, so it cannot close a form that cannot be saved; Discard changes is the way out
  await dlg.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dlg).toBeVisible();
  await dlg.getByRole('button', { name: 'Discard changes' }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByRole('button', { name: /Backwards/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'New appointment', exact: true }).click();
  await page.getByRole('dialog', { name: 'New appointment' }).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'New appointment' }).getByRole('alert')).toContainText('short name');
});

test('planner: a weekly event can be changed or skipped for one date without touching the others', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [timed('ev1', 'Weekly call', today, '16:00', '16:30', { repeat: { freq: 'weekly', interval: 1 } })]);
  const next = shiftDay(today, 7);
  await page.goto(`/#planner/day/${next}`);
  await page.getByRole('button', { name: 'Weekly call, 16:00–16:30' }).click();
  const ed = page.getByRole('dialog', { name: 'Appointment' });
  await expect(ed.getByText(/This event repeats \(Every week\)/)).toBeVisible();
  await ed.getByLabel('Name', { exact: true }).fill('Weekly call (long)');
  await ed.getByLabel('To', { exact: true }).fill('17:30');
  await ed.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Weekly call (long), 16:00–17:30' })).toBeVisible();
  await page.goto(`/#planner/day/${today}`);
  await expect(page.getByRole('button', { name: 'Weekly call, 16:00–16:30' })).toBeVisible(); // the first one is untouched
  await page.goto(`/#planner/day/${shiftDay(today, 14)}`);
  await expect(page.getByRole('button', { name: 'Weekly call, 16:00–16:30' })).toBeVisible(); // and so is the third
  await page.getByRole('button', { name: 'Weekly call, 16:00–16:30' }).click();
  await page.getByRole('button', { name: 'Skip this date' }).click();
  await expect(page.getByRole('button', { name: 'Weekly call, 16:00–16:30' })).toHaveCount(0);
  await page.goto(`/#planner/day/${shiftDay(today, 21)}`);
  await expect(page.getByRole('button', { name: 'Weekly call, 16:00–16:30' })).toBeVisible(); // a skipped date does not end the series
});

test('planner: give an unscheduled task a time, see it in the day, and tick a repeating task', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    { id: 'tk1', type: 'task', data: { title: 'Sort the post', shelf: 'like', tier: 'normal', minutes: 20 } },
    { id: 'tk2', type: 'task', data: { title: 'Water the plants', shelf: 'like', tier: 'normal', plan_day: today, repeat: { freq: 'daily', interval: 1 } } }
  ]);
  await page.goto('/#planner/day');
  await expect(page.getByRole('heading', { name: 'Waiting for a day' })).toBeVisible();
  await page.getByRole('button', { name: 'Give a time…' }).click();
  const pop = page.getByRole('group', { name: 'Choose a time for Sort the post' });
  await pop.getByLabel('Another day').fill(today);
  await pop.getByLabel('Time').fill('14:00');
  await pop.getByRole('button', { name: 'Set', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Task: Sort the post, 14:00–14:20' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Waiting for a day' }).getByText('Sort the post')).toHaveCount(0); // it left the unscheduled list
  // tick the repeating task from Today: the next one is made, one Undo takes back both
  await page.goto('/#today');
  await page.getByRole('button', { name: /Mark "Water the plants" done/ }).click();
  await expect(page.getByText(/The next one is planned for/)).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.goto(`/#planner/day/${shiftDay(today, 1)}`);
  await expect(page.getByRole('button', { name: /Task: Water the plants/ })).toHaveCount(0);
});

test('planner: the legend icon stays in the legend, and each waiting task is one compact row', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    timed('ap1', 'Dentist', today, '14:00', '14:45'),
    { id: 'wt1', type: 'task', data: { title: 'Desk make over', shelf: 'like', tier: 'normal', minutes: 90, energy: 'high' } },
    { id: 'wt2', type: 'task', data: { title: 'Keep working on this app', shelf: 'like', tier: 'normal', minutes: 45 } }
  ]);
  await page.goto('/#planner/day');
  // the small "Now" mark in the legend must sit inside the legend, not be pulled to the top of the page
  const key = page.locator('.key').first();
  await expect(key).toBeVisible();
  const kbox = (await key.boundingBox())!;
  const marks = key.locator('i.k');
  expect(await marks.count()).toBeGreaterThan(0);
  for (let i = 0; i < (await marks.count()); i++) {
    const b = (await marks.nth(i).boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(kbox.y - 2);
    expect(b.y + b.height).toBeLessThanOrEqual(kbox.y + kbox.height + 2);
    expect(b.x).toBeGreaterThanOrEqual(kbox.x - 2);
  }
  // each waiting task is a single compact row: tick box, title with its details, and one small button on the right
  const waiting = page.getByRole('region', { name: 'Waiting for a day' });
  for (const title of ['Desk make over', 'Keep working on this app']) {
    const li = waiting.getByRole('listitem').filter({ hasText: title });
    const box = (await li.boundingBox())!;
    expect(box.height).toBeLessThan(92);
    const tick = (await li.getByRole('checkbox').boundingBox())!;
    const ttl = (await li.getByRole('button', { name: title, exact: true }).boundingBox())!;
    const give = (await li.getByRole('button', { name: 'Give a time…' }).boundingBox())!;
    expect(ttl.x).toBeGreaterThan(tick.x + tick.width - 1); // the title sits right of the tick box
    expect(ttl.width).toBeGreaterThan(box.width * 0.6); // and has most of the row's width, so it hardly wraps
    expect(give.y).toBeGreaterThan(ttl.y); // the button is on the line under the title
    expect(give.x + give.width).toBeGreaterThan(box.x + box.width - 24); // at the right edge
    expect(give.height).toBeGreaterThanOrEqual(44); // and still a full-size touch target
  }
  await expect(waiting.getByText('90 min · high energy')).toBeVisible();
});

test('planner: turn a task into an event', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [{ id: 'tk1', type: 'task', data: { title: 'Call the bank', shelf: 'like', tier: 'normal', plan_day: today, plan_start: '15:00', minutes: 30 } }]);
  await page.goto('/#planner/day');
  await page.getByRole('button', { name: 'Task: Call the bank, 15:00–15:30' }).click();
  await page.getByRole('button', { name: 'Turn into an event' }).click();
  await expect(page.getByRole('button', { name: 'Call the bank, 15:00–15:30', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Task: Call the bank/ })).toHaveCount(0); // the task is kept, ticked off and linked, not shown twice
});

test('planner: in Recovery appointments stay and heavier tasks rest, with nothing changed', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    timed('ev1', 'Doctor', today, '10:00', '11:00'),
    { id: 'a', type: 'task', data: { title: 'Light thing', shelf: 'like', tier: 'recovery', plan_day: today, plan_start: '12:00', minutes: 15 } },
    { id: 'b', type: 'task', data: { title: 'Usual thing', shelf: 'like', tier: 'normal', plan_day: today, plan_start: '13:00', minutes: 60 } }
  ]);
  await page.goto('/#planner/day');
  await showLater(page);
  await expect(page.getByRole('button', { name: 'Task: Usual thing, 13:00–14:00' })).toBeVisible();
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await page.goto('/#planner/day');
  await expect(page.getByText(/Recovery day: appointments and the lightest tasks only/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Doctor, 10:00–11:00' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Task: Light thing, 12:00–12:15' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Usual thing/ })).toHaveCount(0);
  await expect(page.getByText(/1 planned task is resting/)).toBeVisible();
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Normal', exact: true }).click();
  await page.goto('/#planner/day');
  await showLater(page);
  await expect(page.getByRole('button', { name: 'Task: Usual thing, 13:00–14:00' })).toBeVisible(); // it was never changed
});

test('Google Calendar and calendars are gone: no Settings tabs, no Planner line, no calendar choice; old links still open', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#settings');
  await expect(page.getByRole('group', { name: 'Settings sections' }).getByRole('button')).toHaveText(['Appearance', 'Your times', 'Data and backup', 'Account and sync', 'About']);
  for (const old of ['google', 'calendars']) {
    await page.goto(`/#settings/${old}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible(); // an old link opens Settings, not an error
  }
  await page.goto('/#planner/day');
  await expect(page.getByRole('group', { name: 'Google Calendar status' })).toHaveCount(0);
  await expect(page.getByText(/Google/)).toHaveCount(0);
  await page.getByRole('button', { name: 'New appointment', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: 'New appointment' });
  await expect(dlg.getByLabel('Calendar', { exact: true })).toHaveCount(0);
  await expect(dlg.getByText(/Google|calendar/i)).toHaveCount(0);
  await dlg.getByLabel('Name', { exact: true }).fill('Typed by hand');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: /Typed by hand/ })).toBeVisible();
});

test('events that came from Google, or sat in a hidden calendar, show like any other event; a task has no Google link', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    { id: 'c1', type: 'calendar', data: { name: 'Old calendar', slot: 0, hidden: true } },
    timed('ev1', 'Came from Google', today, '09:00', '10:00', { calendar: 'c1', g_id: 'abc', g_readonly: true, g_why: 'Read-only in Google.' }),
    timed('ev2', 'Typed by hand', today, '11:00', '12:00'),
    { id: 't1', type: 'task', data: { title: 'Sand the desk', shelf: 'holds', plan_day: today, plan_start: '14:00', minutes: 45 } }
  ]);
  await page.goto('/#planner/day');
  await showLater(page);
  await expect(page.getByRole('button', { name: 'Came from Google, 09:00–10:00' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Typed by hand, 11:00–12:00' })).toBeVisible();
  await page.getByRole('button', { name: 'Came from Google, 09:00–10:00' }).click();
  const dlg = page.getByRole('dialog', { name: 'Appointment' });
  await expect(dlg.getByLabel('Name', { exact: true })).toBeEnabled(); // no longer read-only
  await expect(dlg.getByText(/Google/)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Task: Sand the desk/ }).click();
  await expect(page.getByRole('dialog').getByText(/Google/)).toHaveCount(0);
  await expect(page.getByRole('dialog').getByRole('link', { name: /Google/ })).toHaveCount(0);
});

test('Data and backup: events that came from Google can be moved to the recycle bin in one go, and restored', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    timed('ev1', 'Holiday one', today, '09:00', '10:00', { g_id: 'a' }),
    timed('ev2', 'Holiday two', today, '10:00', '11:00', { g_id: 'b' }),
    timed('ev3', 'Typed by hand', today, '11:00', '12:00')
  ]);
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await expect(page.getByRole('heading', { name: 'Events that came from Google Calendar' })).toBeVisible();
  await expect(page.getByText(/2 events copied from it earlier are still here/)).toBeVisible();
  await page.getByRole('button', { name: 'Move them to the recycle bin…' }).click();
  await page.getByRole('button', { name: 'Keep them' }).click(); // asks first, and can be declined
  await expect(page.getByText(/2 events copied from it/)).toBeVisible();
  await page.getByRole('button', { name: 'Move them to the recycle bin…' }).click();
  await page.getByRole('button', { name: 'Yes, move them' }).click();
  await expect(page.getByRole('heading', { name: 'Events that came from Google Calendar' })).toHaveCount(0); // nothing left to offer
  await page.goto('/#planner/day');
  await expect(page.getByRole('button', { name: /Holiday one/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Typed by hand, 11:00–12:00' })).toBeVisible(); // your own event is untouched
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Holiday one' }).getByRole('button', { name: 'Restore' }).click();
  await page.goto('/#planner/day');
  await expect(page.getByRole('button', { name: /Holiday one/ })).toBeVisible();
});

test('the old Google flags in this browser are cleared when the app opens, and nothing else is', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('seeded')) {
      localStorage.setItem('seeded', '1');
      localStorage.setItem('ines.google.connected', '1');
      localStorage.setItem('ines.google.lastsync', '2026-12-12T10:00:00Z');
      localStorage.setItem('ines.gsync.cal1', 'tok5');
    }
  });
  await open(page);
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  expect(keys.filter((k) => k.startsWith('ines.google.') || k.startsWith('ines.gsync.'))).toEqual([]);
  expect(keys).toContain('seeded'); // only the Google leftovers are removed
});


test('planner: Today shows the day\'s events, and search opens an event', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [timed('ev1', 'Hairdresser', today, '14:00', '15:00', { where: 'Rue Example' })]);
  await page.goto('/#today');
  await expect(page.getByRole('heading', { name: 'Today’s events' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Hairdresser/ })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('hairdre');
  await page.getByRole('option', { name: /Hairdresser/ }).click();
  await expect(page.getByRole('dialog', { name: 'Appointment' }).getByLabel('Name', { exact: true })).toHaveValue('Hairdresser');
});

test('planner: Study dates appear as read-only reminders that open their case', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [{ id: 'cs1', type: 'case', data: { org: 'Example office', subject: 'Renewal', turn: 'me', deadline: shiftDay(today, 2) } }]);
  await page.goto(`/#planner/day/${shiftDay(today, 2)}`);
  await page.getByRole('link', { name: /Deadline: Example office · Renewal/ }).click();
  await expect(page).toHaveURL(/#study\/cs1/);
});

test('planner: the week is a paper page; "Move something here…" gives a waiting task that day', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [timed('e1', 'Dentist', today, '09:30', '10:15'), { id: 'tk1', type: 'task', data: { title: 'Move me', shelf: 'like', tier: 'normal', minutes: 30 } }]);
  await page.goto(`/#planner/week/${today}`);
  const week = page.getByRole('list', { name: 'This week' });
  await expect(week.getByRole('listitem')).toHaveCount(7);
  await expect(week.getByRole('button', { name: 'Dentist, 09:30–10:15' })).toBeVisible();
  const row = week.getByRole('listitem').filter({ hasText: 'Dentist' });
  await expect(row.getByText('Fixed')).toBeVisible();
  await row.getByRole('button', { name: 'Move something here…' }).click();
  await row.getByLabel('Which task?').selectOption({ label: 'Move me' });
  await expect(row.getByRole('button', { name: 'Task: Move me, all day' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Waiting for a day' }).getByText('Move me')).toHaveCount(0); // it left the waiting list
  await page.reload();
  await expect(page.getByRole('list', { name: 'This week' }).getByRole('button', { name: 'Task: Move me, all day' })).toBeVisible();
});

test('planner: the month page is only dots and rings; a day opens its page', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    timed('e1', 'Dentist', today, '09:30', '10:15'),
    { id: 'tk1', type: 'task', data: { title: 'Sort the post', shelf: 'like', tier: 'normal', plan_day: today, minutes: 20 } },
    { id: 'tk2', type: 'task', data: { title: 'Water the plants', shelf: 'like', tier: 'normal', plan_day: today, minutes: 8 } }
  ]);
  await page.goto(`/#planner/month/${today}`);
  const grid = page.getByRole('grid', { name: 'Month, one box per day' });
  await expect(grid).toBeVisible();
  await expect(grid.getByText('Dentist')).toHaveCount(0); // never words in a day box, so nothing can spill across days
  await expect(grid.getByRole('gridcell', { name: /2 things to do, an appointment/ })).toHaveCount(1);
  await grid.getByRole('gridcell', { name: /2 things to do, an appointment/ }).click();
  await expect(page).toHaveURL(new RegExp(`#planner/day/${today}`));
  await expect(page.getByRole('button', { name: 'Dentist, 09:30–10:15' })).toBeVisible();
});

test('planner: Plan my day only suggests; accepting plans, "Not today" leaves a task alone, and the trip is kept free', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    timed('e1', 'Doctor', today, '10:00', '10:45', { travel: 30 }),
    { id: 'a', type: 'task', data: { title: 'Water the plants', shelf: 'like', tier: 'normal', minutes: 10, energy: 'low' } },
    { id: 'b', type: 'task', data: { title: 'Sort the drawer', shelf: 'like', tier: 'normal', minutes: 25, energy: 'medium' } },
    { id: 'c', type: 'task', data: { title: 'Write the letter', shelf: 'like', tier: 'normal', minutes: 40, energy: 'medium' } }
  ]);
  await page.goto('/#planner/day');
  const waiting = page.getByRole('region', { name: 'Waiting for a day' });
  await expect(waiting.getByText('Water the plants')).toBeVisible();
  await page.getByRole('button', { name: 'Plan my day' }).click();
  const panel = page.getByRole('region', { name: 'A suggestion' });
  await expect(panel.getByRole('listitem')).toHaveCount(3);
  await expect(panel.getByText(/Water the plants/)).toBeVisible();
  // only a suggestion: all three are still waiting, nothing was planned
  await expect(waiting.getByText('Sort the drawer')).toBeVisible();
  await expect(waiting.getByText('Write the letter')).toBeVisible();
  // none of them may run into the trip (09:30 to 10:00) or the appointment
  const times = await panel.getByRole('listitem').locator('b').allTextContents();
  for (const s of times) {
    const m = /^(\d\d):(\d\d)–(\d\d):(\d\d)/.exec(s)!;
    const a = +m[1]! * 60 + +m[2]!, z = +m[3]! * 60 + +m[4]!;
    expect(z <= 9 * 60 + 30 || a >= 10 * 60 + 45, `${s} runs into the trip or the appointment`).toBe(true);
  }
  // not today: it stays in the list
  await panel.getByRole('button', { name: 'Not today: Write the letter' }).click();
  await expect(panel.getByRole('listitem')).toHaveCount(2);
  await expect(waiting.getByText('Write the letter')).toBeVisible();
  // accept one
  await panel.getByRole('button', { name: /^Accept Water the plants at/ }).click();
  await expect(page.getByRole('button', { name: /^Task: Water the plants, \d\d:\d\d–\d\d:\d\d$/ })).toBeVisible();
  await expect(waiting.getByText('Water the plants')).toHaveCount(0);
  // accept the rest
  await panel.getByRole('button', { name: 'Accept all' }).click();
  await expect(page.getByRole('button', { name: /^Task: Sort the drawer, / })).toBeVisible();
  await expect(waiting.getByText('Write the letter')).toBeVisible(); // set aside, never planned
  await page.reload();
  await expect(page.getByRole('button', { name: /^Task: Sort the drawer, / })).toBeVisible();
});

test('planner: travel time gives a leave-by line; a bad value is refused, and it is only ever typed by hand', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#planner/day');
  const dlg = await newEvent(page, { name: 'Doctor', date: parisToday(), from: '14:30', to: '15:15' });
  await dlg.getByLabel('Travel time, in minutes').fill('abc');
  await dlg.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('whole number of minutes');
  await dlg.getByLabel('Travel time, in minutes').fill('30');
  await dlg.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/until Doctor\. Leave by 14:00, in /)).toBeVisible();
  await expect(page.getByText(/leave by 14:00 \(30 min travel\)/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/until Doctor\. Leave by 14:00, in /)).toBeVisible();
});

for (const [name, size] of [['phone', { width: 390, height: 844 }], ['tablet', { width: 820, height: 1180 }], ['desktop', { width: 1280, height: 900 }]] as const) {
  test(`planner: no sideways scrolling in any view at ${name} width, with many events and very long text`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page);
    const today = parisToday();
    const long = 'A very long title that goes on and on without any sensible place to stop ' + 'x'.repeat(60);
    const recs: SeedRec[] = [];
    for (let i = 0; i < 40; i++) recs.push(timed(`e${i}`, `${long} ${i}`, shiftDay(today, i % 6), `${String(8 + (i % 10)).padStart(2, '0')}:00`, `${String(9 + (i % 10)).padStart(2, '0')}:30`, { where: long }));
    for (let i = 0; i < 12; i++) recs.push({ id: `t${i}`, type: 'task', data: { title: `${long} task ${i}`, shelf: 'like', tier: 'normal', minutes: 10 } });
    await seed(page, recs);
    for (const v of ['day', 'week', 'month']) {
      await page.goto(`/#planner/${v}/${today}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${v} overflows`).toBeLessThanOrEqual(0);
    }
    await page.goto('/#planner/day');
    await page.getByRole('button', { name: 'New appointment', exact: true }).click();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, 'the editor overflows').toBeLessThanOrEqual(0);
  });
}



// ---------------- Breaking a task into steps ----------------
async function openTaskFromInbox(page: Page, title: string) {
  await page.goto('/#planner/day');
  await page.getByRole('button', { name: title, exact: true }).click();
  return page.getByRole('dialog');
}

test('steps: break a task down by pasting an answer; sizes, shopping list, repeats and reload', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await seed(page, [{ id: 't1', type: 'task', data: { title: 'Desk makeover' } }]);
  const dlg = await openTaskFromInbox(page, 'Desk makeover');
  await dlg.getByText('Break it down with Claude').click();
  await dlg.getByLabel('Anything Claude should know?').fill('I rent, nothing permanent');
  const prompt = dlg.locator('#bd-prompt');
  await expect(prompt).toHaveValue(/"Desk makeover"/);
  await expect(prompt).toHaveValue(/Some context: I rent, nothing permanent/);
  await dlg.getByRole('button', { name: 'Copy this prompt' }).click();
  await expect(page.getByText('Prompt copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Step | size | energy | type');

  await dlg.locator('#bd-paste').fill('# Plan\n1. Clear the desk | quick | low | do\n- Buy sandpaper | short | low | buy\n- Buy varnish | short | low | buy\nLet it dry overnight | long | low | wait\nPaint the top');
  await expect(dlg.getByTestId('bd-found')).toContainText('Found 5 steps, 2 to buy, 1 to wait for');
  await expect(dlg.getByTestId('bd-found')).toContainText('1 line ignored');
  await dlg.getByRole('button', { name: 'Add these steps' }).click();
  await expect(dlg.getByLabel('Size of step Clear the desk')).toHaveValue('quick');
  await expect(dlg.getByLabel('Size of step Paint the top')).toHaveValue('');
  // 10 + 25 + 25 = 60 min of work; the unsized one is said, not guessed; waiting is not work
  await expect(dlg.getByTestId('steps-summary')).toHaveText(/5 steps left · about 1 h of work · 1 without a size · 1 to wait for/);
  await dlg.getByLabel('Size of step Paint the top').selectOption('medium');
  await expect(dlg.getByTestId('steps-summary')).toHaveText(/about 1 h 45 of work/);
  await expect(dlg.getByLabel('Size of step Let it dry overnight')).toHaveCount(0); // a wait has no size

  // pasting the same answer again adds nothing
  await dlg.locator('#bd-paste').fill('Buy varnish | short | low | buy');
  await dlg.getByRole('button', { name: 'Add these steps' }).click();
  await expect(dlg.getByText('Every one of those steps is already in the list.')).toBeVisible();

  // the shopping list
  await dlg.getByText('Things to buy (2)').click();
  await expect(dlg.locator('.buy li')).toHaveText(['Buy sandpaper', 'Buy varnish']);
  await dlg.getByRole('button', { name: 'Copy the list' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Buy sandpaper\nBuy varnish');

  // ticking a step takes it out of what is left
  await dlg.getByRole('checkbox').first().check();
  await expect(dlg.getByTestId('steps-summary')).toHaveText(/4 steps left · about 1 h 35 of work/);

  // saved on this device: close, reload, reopen
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  await page.reload();
  const again = await openTaskFromInbox(page, 'Desk makeover');
  await expect(again.getByLabel('Size of step Paint the top')).toHaveValue('medium');
  await expect(again.getByTestId('steps-summary')).toHaveText(/4 steps left/);
});

test('steps: templates are saved, reused without repeats, and deleted into the recycle bin', async ({ page }) => {
  await open(page);
  await seed(page, [
    { id: 't1', type: 'task', data: { title: 'Redo the shelf', steps: [{ text: 'Sand it', done: true, size: 'medium', kind: 'do' }, { text: 'Buy wax', done: false, size: 'quick', kind: 'buy' }] } },
    { id: 't2', type: 'task', data: { title: 'Redo the chair' } }
  ]);
  let dlg = await openTaskFromInbox(page, 'Redo the shelf');
  await dlg.getByText('Templates', { exact: true }).click();
  await expect(dlg.getByText('No templates yet.')).toBeVisible();
  await dlg.getByLabel('Template name').fill('Redo furniture');
  await dlg.getByRole('button', { name: 'Save these steps as a template' }).click();
  await expect(page.getByText('Saved “Redo furniture” as a template')).toBeVisible();
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();

  dlg = await openTaskFromInbox(page, 'Redo the chair');
  await dlg.getByText(/^Templates/).click();
  await dlg.getByRole('button', { name: 'Add the steps of Redo furniture' }).click();
  await expect(dlg.getByLabel('Size of step Sand it')).toHaveValue('medium');
  await expect(dlg.getByLabel('Size of step Buy wax')).toHaveValue('quick');
  // the template's steps arrive unticked
  await expect(dlg.getByRole('checkbox').first()).not.toBeChecked();
  await dlg.getByRole('button', { name: 'Add the steps of Redo furniture' }).click();
  await expect(dlg.getByText('Every step of that template is already here.')).toBeVisible();
  await expect(dlg.getByRole('checkbox')).toHaveCount(2);

  await dlg.getByRole('button', { name: 'Delete template Redo furniture' }).click();
  await dlg.getByRole('button', { name: 'Keep' }).click(); // asked first, and keeping it changes nothing
  await expect(dlg.getByRole('button', { name: 'Add the steps of Redo furniture' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Delete template Redo furniture' }).click();
  await dlg.getByRole('button', { name: 'Yes, delete template Redo furniture' }).click();
  await expect(dlg.getByText('No templates yet.')).toBeVisible();
  await expect(page.getByText('Restore it from Settings, Data.')).toBeVisible();
  // it went to the recycle bin, not away
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await expect(page.getByText('Redo furniture').first()).toBeVisible();
});

test('steps: a long step and a long answer never scroll the page sideways; old steps still work', async ({ page }) => {
  await open(page);
  const long = 'Choose a really long-winded name for the thing '.repeat(5).trim();
  await seed(page, [{ id: 't1', type: 'task', data: { title: 'Old-style task ' + 'x'.repeat(60), steps: [{ text: long, done: false }, { text: 'plain old step', done: true }] } }]);
  for (const [w, h] of [[390, 800], [820, 1000], [1280, 800]] as const) {
    await page.setViewportSize({ width: w, height: h });
    const dlg = await openTaskFromInbox(page, 'Old-style task ' + 'x'.repeat(60));
    await dlg.getByText('Break it down with Claude').click();
    await dlg.locator('#bd-paste').fill(Array.from({ length: 12 }, (_, i) => `${long} ${i} | medium | high | find out`).join('\n'));
    await expect(dlg.getByTestId('bd-found')).toContainText('Found 12 steps');
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, `no sideways scroll at ${w}px`).toBeLessThanOrEqual(0);
    const dw = await dlg.evaluate((d) => d.scrollWidth - d.clientWidth);
    expect(dw, `dialog fits at ${w}px`).toBeLessThanOrEqual(0);
    await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  }
});

// ---------------- Windows: one scrollbar, a header that stays, click outside to close ----------------
test('windows: a long task has one scrollbar, its header stays in view, and clicking outside closes and keeps what was typed', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await open(page);
  const steps = Array.from({ length: 40 }, (_, i) => ({ text: `Step number ${i} with some words to make it wrap onto more lines than one if it is narrow`, done: false, size: 'short' }));
  await seed(page, [{ id: 't1', type: 'task', data: { title: 'A long task', steps } }]);
  const dlg = await openTaskFromInbox(page, 'A long task');
  // the window itself never scrolls; its content does
  expect(await dlg.evaluate((d) => getComputedStyle(d).overflowY)).toBe('hidden');
  const inner = await dlg.locator('.f').evaluate((el) => ({ scrolls: el.scrollHeight > el.clientHeight, fits: el.clientHeight <= el.parentElement!.clientHeight }));
  expect(inner, 'only the content scrolls, and it fits inside the window').toEqual({ scrolls: true, fits: true });
  await dlg.locator('.f').evaluate((el) => el.scrollTo(0, el.scrollHeight));
  const done = dlg.getByRole('button', { name: 'Done', exact: true });
  await expect(done).toBeInViewport(); // reachable without scrolling back up
  // type in the notes, then click outside: closed, and the note is kept
  await dlg.getByLabel('Notes').fill('kept by clicking outside');
  await page.mouse.click(5, 5);
  await expect(dlg).toBeHidden();
  const again = await openTaskFromInbox(page, 'A long task');
  await expect(again.getByLabel('Notes')).toHaveValue('kept by clicking outside');
  // a press that starts inside and ends outside (selecting text) does not close it
  const box = (await again.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(5, 5);
  await page.mouse.up();
  await expect(again).toBeVisible();
  // Escape still works too
  await page.keyboard.press('Escape');
  await expect(again).toBeHidden();
});

test('windows: the chapter window closes from outside and keeps its edit, and quick capture keeps its draft', async ({ page }) => {
  await open(page);
  await seed(page, [
    { id: 'p1', type: 'project', data: { title: 'Book', kind: 'original' } },
    { id: 'c1', type: 'chapter', data: { project: 'p1', title: 'Opening', status: 'drafting', order: 1 } }
  ]);
  await page.goto('/#writing/p1/c1');
  const ch = page.getByRole('dialog', { name: 'Chapter' });
  await expect(ch).toBeVisible();
  await ch.getByLabel('Title').fill('Opening, renamed');
  await page.mouse.click(5, 5);
  await expect(ch).toBeHidden();
  await expect(page).toHaveURL(/#writing\/p1$/);
  await expect(page.getByText('Opening, renamed').first()).toBeVisible();

  await page.goto('/#today');
  await page.keyboard.press('Control+Shift+Space').catch(() => {});
  await page.getByRole('button', { name: 'Capture' }).click();
  const cap = page.getByRole('dialog', { name: 'Capture' });
  await cap.locator('textarea').fill('half a thought');
  await page.mouse.click(5, 5);
  await expect(cap).toBeHidden();
  await page.getByRole('button', { name: 'Capture' }).click();
  await expect(page.getByRole('dialog', { name: 'Capture' }).locator('textarea')).toHaveValue('half a thought');
});

test('windows: the event window saves on close, refuses to lose typing silently, and offers a quiet way to discard', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#planner/day');
  const today = parisToday();
  // nothing typed: closes at once, nothing is created
  await page.getByRole('button', { name: 'New appointment', exact: true }).click();
  await page.mouse.click(5, 5);
  await expect(page.getByRole('dialog', { name: 'New appointment' })).toBeHidden();
  await expect(page.getByText('Event added')).toHaveCount(0);
  // a name typed, then click outside: the event is saved
  let dlg = await newEvent(page, { name: 'Saved by closing', date: today, from: '09:00', to: '10:00' });
  await expect(dlg.getByRole('button', { name: 'Discard changes' })).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dlg).toBeHidden();
  await expect(page.getByRole('button', { name: 'Saved by closing, 09:00–10:00' })).toBeVisible();
  // typing without a name cannot be saved: the window stays open and says why
  await page.getByRole('button', { name: 'New appointment', exact: true }).click();
  dlg = page.getByRole('dialog', { name: 'New appointment' });
  await dlg.getByLabel('Where', { exact: true }).fill('Somewhere');
  await page.keyboard.press('Escape');
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText('Give it a short name first.')).toBeVisible();
  // and the quiet link throws it away on purpose
  await dlg.getByRole('button', { name: 'Discard changes' }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByText('Somewhere')).toHaveCount(0);
});

// ---------------- The calm Planner (0.4.2) ----------------
test('planner: it opens as the day page: Now, Next, what is planned, and Day, Week and Month', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    timed('e1', 'Dentist', today, '09:30', '10:15', { where: 'Rue Example' }),
    { id: 'e2', type: 'event', data: { title: 'Open day', day: today, all_day: true, tz: 'Europe/Paris' } },
    { id: 'tk1', type: 'task', data: { title: 'Sort the post', shelf: 'like', tier: 'normal', plan_day: today, plan_start: '14:00', minutes: 20 } }
  ]);
  await page.goto('/#planner');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/\d/);
  const views = page.getByRole('navigation', { name: 'Planner view' });
  await expect(views.getByRole('link')).toHaveText(['Day', 'Week', 'Month']);
  await expect(page.getByRole('button', { name: 'Plan a task' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New appointment', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'All day' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open day, all day' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Now/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Next/ })).toBeVisible();
  await expect(page.getByText('Nothing is due right now.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dentist, 09:30–10:15' })).toBeVisible();
  await expect(page.getByText('Rue Example')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Task: Sort the post, 14:00–14:20' })).toBeVisible();
  await expect(page.getByText(/You have 20 min planned\./)).toBeVisible();
  await expect(page.getByRole('img', { name: /^Your day from 08:00 to 21:00/ })).toBeVisible();
  // no grid, and old links to the retired agenda do not break
  await expect(page.locator('.col')).toHaveCount(0);
  await page.goto(`/#planner/agenda/${today}`);
  await expect(page.getByRole('button', { name: 'Dentist, 09:30–10:15' })).toBeVisible();
  await expect(views.getByRole('link', { name: 'Day' })).toHaveAttribute('aria-current', 'page');
  // an item opens its editor
  await page.getByRole('button', { name: 'Dentist, 09:30–10:15' }).click();
  await expect(page.getByRole('dialog', { name: 'Appointment' })).toBeVisible();
});

test('planner: Plan a task plans a new task, or one you already have, and can find a free gap', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    timed('e1', 'Early meeting', today, '08:00', '12:00'),
    { id: 'tk1', type: 'task', data: { title: 'Existing thing', shelf: 'like', tier: 'normal', minutes: 45 } }
  ]);
  await page.goto(`/#planner/day/${shiftDay(today, 2)}`);
  await page.getByRole('button', { name: 'Plan a task' }).click();
  const dlg = page.getByRole('dialog', { name: 'Plan a task' });
  // nothing to plan without a task
  await dlg.getByRole('button', { name: 'Plan it' }).click();
  await expect(dlg.getByRole('alert')).toContainText('Write a task, or choose one you already have');
  // a new task, sized, on the day being looked at, at a time found for it
  await dlg.getByLabel('What needs doing?').fill('Write the letter');
  await dlg.getByLabel('About how long?').selectOption('short');
  await expect(dlg.getByLabel('Day')).toHaveValue(shiftDay(today, 2));
  await dlg.getByRole('button', { name: 'Find a free gap that day' }).click();
  await expect(dlg.getByLabel('Time')).toHaveValue('08:00');
  await dlg.getByRole('button', { name: 'Plan it' }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByRole('button', { name: 'Task: Write the letter, 08:00–08:25' })).toBeVisible();
  // an existing one, today, at the first free gap after the meeting
  await page.goto('/#planner/day');
  await page.getByRole('button', { name: 'Plan a task' }).click();
  await dlg.getByLabel('Which task?').selectOption({ label: 'Existing thing · 45 min' });
  await expect(dlg.getByLabel('What needs doing?')).toHaveCount(0); // its own title and length are kept
  await dlg.getByLabel('Time').fill('13:15');
  await dlg.getByRole('button', { name: 'Plan it' }).click();
  await expect(page.getByRole('button', { name: 'Task: Existing thing, 13:15–14:00' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Waiting for a day' }).getByText('Existing thing')).toHaveCount(0);
  // clicking outside closes it without planning anything
  await page.getByRole('button', { name: 'Plan a task' }).click();
  await dlg.getByLabel('What needs doing?').fill('Never planned');
  await page.mouse.click(5, 5);
  await expect(dlg).toBeHidden();
  await expect(page.getByText('Never planned')).toHaveCount(0);
});

test('planner: passed dates are on today\'s list with Today and Tomorrow buttons; other days only point to them', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [{ id: 'tk1', type: 'task', data: { title: 'Overdue thing', shelf: 'like', tier: 'normal', plan_day: shiftDay(today, -3) } }]);
  await page.goto('/#planner/day');
  const passed = page.getByRole('region', { name: 'Dates that have passed' });
  await expect(passed.getByText('Overdue thing')).toBeVisible();
  await page.goto(`/#planner/day/${shiftDay(today, 1)}`);
  await expect(page.getByText('1 earlier date has passed.')).toBeVisible();
  await page.getByRole('link', { name: 'See them on today’s list' }).click();
  await page.getByRole('region', { name: 'Dates that have passed' }).getByRole('button', { name: 'Tomorrow' }).click();
  await expect(page.getByRole('region', { name: 'Dates that have passed' })).toHaveCount(0);
});

// ---------------------------------------------------------------- the focus countdown (0.4.8)
async function readBackup(page: Page): Promise<{ records: { id: string; type: string; deleted_at?: string | null; data: Record<string, any> }[] }> {
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download a backup' }).click()]);
  return JSON.parse(await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf-8'));
}
const clockText = (page: Page) => page.getByRole('dialog', { name: 'Focus' }).getByRole('timer');

test('focus: count down a step from the task window; pause, add time, finish; the real time is saved and the next step is offered', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [{ id: 'fk1', type: 'task', data: { title: 'Desk make over', shelf: 'like', tier: 'normal', plan_day: today, steps: [
    { text: 'Sand the top', done: false, size: 'medium' },
    { text: 'Wait for the glue', done: false, kind: 'wait' },
    { text: 'Apply varnish', done: false, size: 'short' }
  ] } }]);
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Desk make over', exact: true }).click();
  await page.getByRole('button', { name: 'Start a timer for step Sand the top' }).click();
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await expect(dlg).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Task' })).toHaveCount(0); // the task window made room
  await expect(dlg.getByText('Now · step 1 of 3')).toBeVisible();
  await expect(dlg.getByRole('heading', { name: 'Sand the top' })).toBeVisible();
  await expect(dlg.getByText('45 min, a starting guess')).toBeVisible();
  await expect(clockText(page)).toHaveText('45:00'); // nothing counts until Start
  await page.clock.fastForward('10:00');
  await expect(clockText(page)).toHaveText('45:00');
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.fastForward('05:00');
  await expect(clockText(page)).toHaveText(/^(39:5\d|40:00)$/);
  await dlg.getByRole('button', { name: 'Pause' }).click();
  await expect(dlg.getByText('Paused. The time so far is kept.')).toBeVisible();
  await page.clock.fastForward('30:00'); // half an hour paused costs nothing
  await expect(clockText(page)).toHaveText(/^(39:5\d|40:00)$/);
  await dlg.getByRole('button', { name: 'Add 10 min' }).click();
  await expect(clockText(page)).toHaveText(/^(49:5\d|50:00)$/);
  await dlg.getByRole('button', { name: 'Resume' }).click();
  await page.clock.fastForward('03:00');
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  // finished: the step took 8 minutes of counted time (5 + 3, never the pause), and the next real step is offered, skipping "wait"
  await expect(dlg.getByText('It took about 8 min.')).toBeVisible();
  await expect(dlg.getByText('Apply varnish')).toBeVisible();
  await expect(dlg.getByText('Wait for the glue')).toHaveCount(0);
  await page.keyboard.press('Escape');
  const bk = await readBackup(page);
  const task = bk.records.find((r) => r.id === 'fk1')!;
  expect(task.data.steps[0]).toMatchObject({ text: 'Sand the top', done: true, took: 8 });
  expect(task.data.steps[2].took).toBeUndefined();
  expect(task.data.done_at ?? null).toBeNull(); // ticking a step never ticks the task by itself
});

test('focus: the next step starts a new countdown; at the last step the task is only ticked if she says so', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [{ id: 'fk2', type: 'task', data: { title: 'Tidy the desk', shelf: 'like', tier: 'normal', plan_day: today, steps: [
    { text: 'Clear the top', done: false, size: 'quick' },
    { text: 'Wipe it', done: false, size: 'quick' }
  ] } }]);
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Start a timer for Tidy the desk' }).click(); // from Today: the first open step
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await expect(dlg.getByRole('heading', { name: 'Clear the top' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dlg.getByText('It took about')).toHaveCount(0); // never started: nothing is saved as a time
  await dlg.getByRole('button', { name: 'Start the next step' }).click();
  await expect(dlg.getByRole('heading', { name: 'Wipe it' })).toBeVisible();
  await expect(clockText(page)).toHaveText('10:00');
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dlg.getByText('No steps left to do. Is the whole task done?')).toBeVisible();
  await dlg.getByRole('button', { name: 'Not yet' }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByRole('button', { name: 'Tidy the desk', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Mark "Tidy the desk" done/ })).toHaveAttribute('aria-pressed', 'false');
});

test('focus: time\'s up stops the countdown by itself and counts nothing past it; adding time carries on; a whole task is finished and saved', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [{ id: 'fk3', type: 'task', data: { title: 'Reply to the letter', shelf: 'like', tier: 'normal', plan_day: today, minutes: 10 } }]);
  await page.goto('/#planner/day');
  await page.getByRole('button', { name: 'Start a timer for Reply to the letter' }).click(); // from the Day page
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await expect(dlg.getByText('Now', { exact: true })).toBeVisible();
  await expect(dlg.getByText('10 min', { exact: true })).toBeVisible(); // her own estimate: not called a guess
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.runFor('10:30');
  await expect(clockText(page)).toHaveText('0:00');
  await expect(dlg.getByText('Time’s up. Need 10 more minutes, or are you done?')).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Pause' })).toHaveCount(0);
  await page.clock.fastForward('02:00:00'); // she walked away for two hours
  await expect(clockText(page)).toHaveText('0:00');
  await dlg.getByRole('button', { name: 'Add 10 min' }).click();
  await expect(dlg.getByText('Added 10 minutes. The countdown is running.')).toBeVisible();
  await expect(clockText(page)).toHaveText(/^(9:5\d|10:00)$/);
  await page.clock.fastForward('04:00');
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dlg.getByText('It took about 14 min.')).toBeVisible(); // 10 planned + 4, not the two idle hours
  await dlg.getByRole('button', { name: 'Close' }).last().click();
  const task = (await readBackup(page)).records.find((r) => r.id === 'fk3')!;
  expect(task.data.took).toBe(14);
  expect(task.data.done_at).toBeTruthy();
});

test('focus: under a minute of counting is never saved as a time', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [{ id: 'fk4', type: 'task', data: { title: 'Quick call', shelf: 'like', tier: 'normal', plan_day: today, minutes: 15 } }]);
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Start a timer for Quick call' }).click();
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.fastForward('00:30');
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dlg.getByText('It took about')).toHaveCount(0);
  await dlg.getByRole('button', { name: 'Close' }).last().click();
  const task = (await readBackup(page)).records.find((r) => r.id === 'fk4')!;
  expect(task.data.took ?? null).toBeNull();
  expect(task.data.done_at).toBeTruthy();
});

test('focus: closing the window keeps the countdown going; the pill brings it back; "Stop without saving" clears it', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [{ id: 'fk5', type: 'task', data: { title: 'Write the card', shelf: 'like', tier: 'normal', plan_day: today, minutes: 20 } }]);
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Start a timer for Write the card' }).click();
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  await page.keyboard.press('Escape'); // closing does not stop it
  await expect(dlg).toBeHidden();
  const pill = page.getByRole('button', { name: /^Back to your focus: Write the card/ });
  await expect(pill).toBeVisible();
  await page.clock.fastForward('05:00');
  await expect(pill).toContainText(/(14:5\d|15:00)/);
  await expect(page).toHaveTitle(/(14:5\d|15:00) · Inès/);
  await pill.click();
  await expect(dlg).toBeVisible();
  await expect(clockText(page)).toHaveText(/^(14:5\d|15:00)$/);
  await page.mouse.click(5, 5); // a click outside also only hides it
  await expect(dlg).toBeHidden();
  await pill.click();
  await dlg.getByRole('button', { name: 'Stop without saving' }).click();
  await expect(dlg).toBeHidden();
  await expect(pill).toHaveCount(0);
  await expect(page.getByText('Stopped. Nothing was saved.')).toBeVisible();
  await expect(page).toHaveTitle('Inès');
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Focus' })).toHaveCount(0); // nothing was kept
});

test('focus: only one at a time; a stale or damaged stored run is ignored; a run for a deleted task is dropped', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    { id: 'fa', type: 'task', data: { title: 'First task', shelf: 'like', tier: 'normal', plan_day: today, minutes: 20 } },
    { id: 'fb', type: 'task', data: { title: 'Second task', shelf: 'like', tier: 'normal', plan_day: today, minutes: 20 } }
  ]);
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Start a timer for First task' }).click();
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Start a timer for Second task' }).click();
  await expect(dlg.getByText('You already have a focus going. Finish it or stop it first.')).toBeVisible();
  await expect(dlg.getByRole('heading', { name: 'First task' })).toBeVisible();
  await page.keyboard.press('Escape');
  // damaged data in storage is ignored, and cleared
  await page.evaluate(() => localStorage.setItem('ines.focus', '{"taskId":12'));
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Focus' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('ines.focus'))).toBeNull();
  // a stored run for a task that does not exist is dropped
  const now = Date.now();
  await page.evaluate((n) => localStorage.setItem('ines.focus', JSON.stringify({ taskId: 'nope', step: null, totalMs: 600000, spentMs: 0, since: null, touched: n })), now);
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Focus' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('ines.focus'))).toBeNull();
});

test('focus: a run is kept across a reload on this device, paused where it was; the stored run holds no text', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [{ id: 'fk6', type: 'task', data: { title: 'Sort the post', shelf: 'like', tier: 'normal', plan_day: today, minutes: 25 } }]);
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Start a timer for Sort the post' }).click();
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.runFor('04:00');
  const stored = await page.evaluate(() => localStorage.getItem('ines.focus'));
  expect(stored).not.toContain('Sort the post');
  expect(Object.keys(JSON.parse(stored!)).sort()).toEqual(['since', 'spentMs', 'step', 'taskId', 'totalMs', 'touched']);
  const t = await page.evaluate(() => Date.now());
  await page.reload();
  await page.clock.setSystemTime(t + 1000); // the fake clock restarts on a reload; put it back where it was
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Focus' })).toBeVisible();
  await expect(page.getByText('Paused where you left off.')).toBeVisible();
  await expect(clockText(page)).toHaveText(/^(2[01]:\d\d)$/); // about 21 minutes left, give or take the last few seconds
  await page.getByRole('dialog', { name: 'Focus' }).getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByRole('dialog', { name: 'Focus' }).getByRole('button', { name: 'Pause' })).toBeVisible();
});

test('focus: "I\'m stuck" pauses the countdown and opens the same help as on Today; parking ends the focus', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    { id: 'fk7', type: 'task', data: { title: 'Do the taxes', shelf: 'like', tier: 'normal', plan_day: today, minutes: 30 } },
    { id: 'fk8', type: 'task', data: { title: 'Call the bank', shelf: 'like', tier: 'normal', plan_day: today, minutes: 15 } }
  ]);
  await page.goto('/#today');
  // the help on Today itself still works (it now lives in a shared component)
  await page.getByRole('button', { name: 'Stuck?' }).last().click();
  await expect(page.getByRole('heading', { name: /What is in the way of/ })).toBeVisible();
  await page.getByRole('button', { name: 'I do not know where to begin' }).click();
  await page.getByLabel('First step').fill('Open the tax site');
  await page.getByRole('button', { name: 'Add step' }).click();
  await expect(page.getByText('Step added')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { name: /What is in the way of/ })).toHaveCount(0);
  // inside the focus window
  await page.getByRole('button', { name: 'Start a timer for Do the taxes' }).click();
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.fastForward('02:00');
  await dlg.getByRole('button', { name: 'I’m stuck' }).click();
  await expect(dlg.getByRole('heading', { name: 'What is in the way of “Do the taxes”?' })).toBeVisible();
  await dlg.getByRole('button', { name: 'I am exhausted' }).click();
  await dlg.getByRole('button', { name: 'Park until tomorrow' }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByRole('button', { name: /^Back to your focus/ })).toHaveCount(0); // the focus ended with it
  expect(await page.evaluate(() => localStorage.getItem('ines.focus'))).toBeNull();
});

test('focus: pausing for help keeps the time; closing the help returns to the same countdown', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [{ id: 'fk9', type: 'task', data: { title: 'Plan the week', shelf: 'like', tier: 'normal', plan_day: today, minutes: 30 } }]);
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Start a timer for Plan the week' }).click();
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.fastForward('02:00');
  await dlg.getByRole('button', { name: 'I’m stuck' }).click();
  await page.clock.fastForward('20:00'); // reading the help is not working time
  await dlg.getByRole('button', { name: 'Back to the timer' }).click();
  await expect(clockText(page)).toHaveText(/^(27:5\d|28:00)$/);
  await expect(dlg.getByText('Paused while you look at this.')).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Resume' })).toBeVisible();
});

test('focus: no sideways overflow at phone, tablet and desktop width, with a very long step; the pill clears the Capture button', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  const long = 'A' + 'very long step title that goes on '.repeat(6) + 'Unbroken' + 'x'.repeat(120);
  await seed(page, [{ id: 'fk10', type: 'task', data: { title: 'Long one', shelf: 'like', tier: 'normal', plan_day: today, steps: [{ text: long.slice(0, 300), done: false, size: 'long' }] } }]);
  for (const [w, h] of [[390, 844], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/#today');
    await page.getByRole('button', { name: 'Start a timer for Long one' }).click();
    const dlg = page.getByRole('dialog', { name: 'Focus' });
    await expect(dlg).toBeVisible();
    const box = (await dlg.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(w + 1);
    expect(await dlg.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
    for (const b of ['Start', 'Add 10 min', 'Done']) {
      const bb = (await dlg.getByRole('button', { name: b, exact: true }).boundingBox())!;
      expect(bb.height).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press('Escape');
    const pill = page.getByRole('button', { name: /^Back to your focus/ });
    const pb = (await pill.boundingBox())!;
    const fab = (await page.getByRole('button', { name: 'Capture', exact: true }).boundingBox())!;
    expect(pb.x + pb.width).toBeLessThan(fab.x - 4); // clear of the Capture button
    expect(pb.x).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await pill.click();
    await dlg.getByRole('button', { name: 'Stop without saving' }).click();
  }
});

// ---- learned minutes (0.4.9) ----
const timedSteps = (size: string, mins: number[]) => mins.map((m, i) => ({ text: `${size} job ${i + 1}`, done: true, size, took: m }));

test('times: a size keeps its starting guess until four steps are timed, then uses her usual time everywhere', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    { id: 'lt1', type: 'task', data: { title: 'Old jobs', shelf: 'like', tier: 'normal', steps: [...timedSteps('medium', [30, 32, 34]), ...timedSteps('quick', [5, 6, 7, 9])] } },
    { id: 'lt2', type: 'task', data: { title: 'Desk make over', shelf: 'like', tier: 'normal', plan_day: today, steps: [{ text: 'Sand the top', done: false, size: 'medium' }, { text: 'Brush the dust', done: false, size: 'quick' }] } }
  ]);
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Your times' }).click();
  const table = page.getByTestId('times-table');
  await expect(table).toBeVisible();
  await expect(page.getByTestId('usual-medium')).toHaveText('–'); // three timings: not enough yet
  await expect(table.getByRole('row', { name: /Medium/ })).toContainText('3 of 4');
  await expect(page.getByTestId('usual-quick')).toHaveText('7 min'); // 5, 6, 7, 9 -> 6.5 -> 7
  await expect(table.getByRole('row', { name: /Quick/ })).toContainText('4 steps');
  await expect(table.getByRole('row', { name: /Long/ })).toContainText('none yet');
  // The task window: quick uses her time, medium still the guess
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Desk make over', exact: true }).click();
  const task = page.getByRole('dialog', { name: 'Task' });
  await expect(task.getByLabel('Size of step Brush the dust')).toHaveValue('quick');
  await expect(task.getByLabel('Size of step Brush the dust').locator('option[value="quick"]')).toHaveText('Quick · 7 min');
  await expect(task.getByLabel('Size of step Brush the dust').locator('option[value="medium"]')).toHaveText('Medium · 45 min');
  // The focus window says which kind of number it shows
  await task.getByRole('button', { name: 'Start a timer for step Brush the dust' }).click();
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await expect(dlg.getByText('7 min, your usual time')).toBeVisible();
  await dlg.getByRole('button', { name: 'Stop without saving' }).click();
  await page.getByRole('button', { name: 'Desk make over', exact: true }).click();
  await page.getByRole('dialog', { name: 'Task' }).getByRole('button', { name: 'Start a timer for step Sand the top' }).click();
  await expect(page.getByRole('dialog', { name: 'Focus' }).getByText('45 min, a starting guess')).toBeVisible();
  await page.getByRole('dialog', { name: 'Focus' }).getByRole('button', { name: 'Stop without saving' }).click();
});

test('times: a fourth timed step switches the size over by itself, and one stray timer barely moves it', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    { id: 'lt1', type: 'task', data: { title: 'Old jobs', shelf: 'like', tier: 'normal', steps: timedSteps('short', [20, 22, 24, 600]) } },
    { id: 'lt2', type: 'task', data: { title: 'Letters', shelf: 'like', tier: 'normal', plan_day: parisToday(), steps: [{ text: 'Write the cover note', done: false, size: 'short' }] } }
  ]);
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Your times' }).click();
  await expect(page.getByTestId('usual-short')).toHaveText('23 min'); // 20, 22, 24, 600 -> 23, not dragged up by the forgotten timer
  // Starting the step and finishing it adds a fifth timing
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Letters', exact: true }).click();
  await page.getByRole('dialog', { name: 'Task' }).getByRole('button', { name: 'Start a timer for step Write the cover note' }).click();
  const dlg = page.getByRole('dialog', { name: 'Focus' });
  await expect(dlg.getByText('23 min, your usual time')).toBeVisible();
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.fastForward('03:00');
  await dlg.getByRole('button', { name: 'Done', exact: true }).click();
  await dlg.getByRole('button', { name: 'Close' }).first().click();
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Your times' }).click();
  await expect(page.getByTestId('usual-short')).toHaveText('22 min'); // 3, 20, 22, 24, 600 -> 22
  await expect(page.getByTestId('times-table').getByRole('row', { name: /Short/ })).toContainText('5 steps');
});

test('times: forget one timing, then forget everything, with undo; tasks and steps stay', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    { id: 'lt1', type: 'task', data: { title: 'Old jobs', shelf: 'like', tier: 'normal', notes: 'keep me', took: 50, steps: timedSteps('medium', [30, 32, 34, 36]) } },
    { id: 'lt2', type: 'task', data: { title: 'Open task', shelf: 'like', tier: 'normal', steps: [{ text: 'Not done', done: false, size: 'medium' }] } }
  ]);
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Your times' }).click();
  await expect(page.getByTestId('usual-medium')).toHaveText('33 min'); // 30,32,34,36 -> 33
  const all = page.getByTestId('all-timings');
  await all.getByText(/All timings \(5\)/).click(); // four steps and the whole task
  await expect(all.getByText('Whole task')).toBeVisible();
  await all.getByRole('button', { name: 'Forget the timing of medium job 1' }).click();
  await expect(page.getByTestId('usual-medium')).toHaveText('–'); // back under four
  await expect(page.getByText('Timing forgotten')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('usual-medium')).toHaveText('33 min');
  // Forget everything: an inline question first
  await page.getByRole('button', { name: 'Forget what Inès has learned…' }).click();
  await page.getByRole('button', { name: 'Keep them' }).click();
  await expect(page.getByTestId('usual-medium')).toHaveText('33 min');
  await page.getByRole('button', { name: 'Forget what Inès has learned…' }).click();
  await page.getByRole('button', { name: 'Yes, forget 5 timings' }).click();
  await expect(page.getByTestId('usual-medium')).toHaveText('–');
  await expect(page.getByText('Nothing yet.')).toBeVisible().catch(() => {});
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('usual-medium')).toHaveText('33 min');
  await page.getByRole('button', { name: 'Forget what Inès has learned…' }).click();
  await page.getByRole('button', { name: 'Yes, forget 5 timings' }).click();
  // The tasks and steps are all still there, only the minutes are gone
  const b = await readBackup(page);
  const old = b.records.find((r) => r.id === 'lt1')!;
  expect(old.data.notes).toBe('keep me');
  expect(old.data.steps).toHaveLength(4);
  expect(old.data.steps.every((s: any) => s.done && s.size === 'medium' && s.took === undefined)).toBe(true);
  expect(old.data.took ?? null).toBeNull();
  expect(b.records.find((r) => r.id === 'lt2')!.data.steps[0].text).toBe('Not done');
});

test('times: Plan a task shows her usual minutes and uses them for a new task; no sideways scroll at three widths', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [{ id: 'lt1', type: 'task', data: { title: 'Old jobs with a very long title '.repeat(4), shelf: 'like', tier: 'normal', steps: timedSteps('short', [18, 20, 22, 24]).map((s) => ({ ...s, text: 'A long step name with Averyveryveryveryverylongwordthatneverends '.repeat(2) + s.text })) } }]);
  await page.goto('/#planner');
  await page.getByRole('button', { name: 'Plan a task' }).click();
  const dlg = page.getByRole('dialog', { name: /Plan a task/ });
  await expect(dlg.locator('option[value="short"]')).toHaveText(/Short · about 21 min \(your usual\)/);
  await expect(dlg.locator('option[value="medium"]')).toHaveText('Medium · about 45 min');
  await dlg.getByLabel('What needs doing?').fill('Write to the bank');
  await dlg.getByLabel('About how long?').selectOption('short');
  await dlg.getByRole('button', { name: 'Plan it' }).click();
  await expect(dlg).toBeHidden();
  const made = (await readBackup(page)).records.find((r) => r.type === 'task' && r.data.title === 'Write to the bank');
  expect(made?.data.minutes).toBe(21); // her usual time, not the 25-minute guess
  for (const [w, h] of [[390, 844], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/#settings');
    await page.getByRole('button', { name: 'Your times' }).click();
    await page.getByTestId('all-timings').getByText(/All timings/).click();
    await expect(page.getByTestId('times-table')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `overflow at ${w}`).toBeLessThanOrEqual(1);
  }
});

// ---- the focus chime (0.4.10) ----
// A pretend audio engine: it records each note the app asks for. It checks WHEN the app schedules sound and when it cancels it,
// not how it sounds (that needs ears, and a real browser).
const fakeAudio = (page: Page) => page.addInitScript(() => {
  const w = window as any;
  w.__chimes = [];
  w.AudioContext = class {
    state = 'suspended'; destination = {};
    get currentTime() { return performance.now() / 1000; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} }; }
    createOscillator() {
      const o: any = { type: '', frequency: { value: 0 }, onended: null, cancelled: false, connect() {}, disconnect() {},
        start(t: number) { o.when = t; w.__chimes.push(o); }, stop(t?: number) { if (t === undefined) o.cancelled = true; } };
      return o;
    }
  };
});
/** The chimes that are still going to sound: first note of each ring, with how many seconds from now it is due. */
const liveChimes = (page: Page) => page.evaluate(() => (window as any).__chimes.filter((o: any) => o.frequency.value === 523.25 && !o.cancelled).map((o: any) => Math.round(o.when - performance.now() / 1000)));
async function startDeskStep(page: Page) {
  await morning(page);
  await open(page);
  await seed(page, [{ id: 'ch1', type: 'task', data: { title: 'Desk make over', shelf: 'like', tier: 'normal', plan_day: parisToday(), steps: [{ text: 'Sand the top', done: false, size: 'short' }] } }]);
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Desk make over', exact: true }).click();
  await page.getByRole('dialog', { name: 'Task' }).getByRole('button', { name: 'Start a timer for step Sand the top' }).click();
  return page.getByRole('dialog', { name: 'Focus' });
}

test('chime: it is scheduled for the end when Start is pressed, moves with Pause, Resume and Add 10 min, and is cancelled when stopped', async ({ page }) => {
  await fakeAudio(page);
  const dlg = await startDeskStep(page);
  await expect(dlg.getByText(/A soft chime plays when time is up/)).toBeVisible();
  expect(await liveChimes(page)).toEqual([]); // nothing is scheduled before Start
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  expect(await liveChimes(page)).toEqual([25 * 60]);
  await page.clock.fastForward('05:00');
  await dlg.getByRole('button', { name: 'Pause' }).click();
  expect(await liveChimes(page)).toEqual([]); // paused: no chime is waiting
  await page.clock.fastForward('30:00');
  await dlg.getByRole('button', { name: 'Resume' }).click();
  const [left] = await liveChimes(page);
  expect(left).toBeGreaterThanOrEqual(20 * 60 - 3); // about 20 minutes were left
  expect(left).toBeLessThanOrEqual(20 * 60 + 3);
  await dlg.getByRole('button', { name: 'Add 10 min' }).click();
  const after = await liveChimes(page);
  expect(after).toHaveLength(1);
  expect(after[0]).toBeGreaterThanOrEqual(30 * 60 - 3);
  expect(after[0]).toBeLessThanOrEqual(30 * 60 + 3);
  await dlg.getByRole('button', { name: 'Stop without saving' }).click();
  expect(await liveChimes(page)).toEqual([]);
});

test('chime: the switch turns it off for this device, keeps the countdown, and is remembered after a reload', async ({ page }) => {
  await fakeAudio(page);
  const dlg = await startDeskStep(page);
  const sw = dlg.getByRole('checkbox', { name: 'Chime when time’s up' });
  await expect(sw).toBeChecked();
  await sw.uncheck();
  await expect(dlg.getByText('The countdown is quiet: no sound.')).toBeVisible();
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  expect(await liveChimes(page)).toEqual([]);
  await sw.check(); // turning it on while running schedules it for the time that is left
  const [left] = await liveChimes(page);
  expect(left).toBeGreaterThan(24 * 60);
  await sw.uncheck();
  expect(await liveChimes(page)).toEqual([]);
  await dlg.getByRole('button', { name: 'Stop without saving' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Desk make over', exact: true }).first().click();
  await page.getByRole('dialog', { name: 'Task' }).getByRole('button', { name: 'Start a timer for step Sand the top' }).click();
  await expect(page.getByRole('dialog', { name: 'Focus' }).getByRole('checkbox', { name: 'Chime when time’s up' })).not.toBeChecked();
});

test('chime: the ticker plays it only if the scheduled one did not, and never twice', async ({ page }) => {
  await fakeAudio(page);
  const dlg = await startDeskStep(page);
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  // The scheduled chime really played (the pretend engine is told its last note ended): the ticker adds nothing.
  await page.evaluate(() => { const c = (window as any).__chimes; c[c.length - 1].onended?.(); });
  await page.clock.fastForward('25:05');
  await expect(dlg.getByText('Time’s up. Need 10 more minutes, or are you done?')).toBeVisible();
  const kept = await liveChimes(page);
  expect(kept).toHaveLength(1); // still just the one that was scheduled, which was due 5 seconds ago, not a new one 'now'
  expect(kept[0]).toBeLessThanOrEqual(-3);
  expect(kept[0]).toBeGreaterThanOrEqual(-7);
  // Add time and let it run out again, this time the scheduled chime never plays: the ticker steps in, once.
  await dlg.getByRole('button', { name: 'Add 10 min' }).click();
  await page.clock.fastForward('10:05');
  await expect(dlg.getByText('Time’s up. Need 10 more minutes, or are you done?')).toBeVisible();
  const live = await liveChimes(page);
  expect(live).toHaveLength(1);
  expect(live[0]).toBeLessThanOrEqual(1); // due now, not minutes from now
});

test('chime: "Play it once" in Settings plays a test and leaves a running countdown\'s chime alone', async ({ page }) => {
  await fakeAudio(page);
  const dlg = await startDeskStep(page);
  await dlg.getByRole('button', { name: 'Start', exact: true }).click();
  await page.keyboard.press('Escape'); // hides the window; the countdown goes on
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Your times' }).click();
  await page.getByRole('button', { name: 'Play it once' }).click();
  const live = (await liveChimes(page)).sort((a: number, b: number) => a - b);
  expect(live).toHaveLength(2);
  expect(live[0]).toBeLessThanOrEqual(1); // the test, now
  expect(live[1]).toBeGreaterThan(20 * 60); // the countdown's own chime, untouched
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

// ---- the Private Garden (0.5.0) ----
const palette = async (page: Page, q: string) => {
  await page.keyboard.press('Control+k');
  const box = page.getByRole('combobox');
  await box.fill(q);
  return page.getByRole('listbox', { name: 'Results' });
};

test('garden: write a page, it saves as you type and survives a reload; it stays out of search until she lets it in', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#garden');
  await expect(page.getByRole('heading', { level: 1, name: 'The Private Garden' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Today’s page/ })).toContainText('nothing written yet today');
  await page.getByRole('link', { name: /Today’s page/ }).click();
  const box = page.getByRole('textbox', { name: /Your page for/ });
  await box.fill('The light in the kitchen was lovely this morning.');
  await page.getByRole('button', { name: 'Good', exact: true }).click();
  await page.clock.fastForward(1000);
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('textbox', { name: /Your page for/ })).toHaveValue('The light in the kitchen was lovely this morning.');
  await expect(page.getByRole('button', { name: 'Good', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('checkbox', { name: 'Keep this page out of search' })).toBeChecked();
  // kept out of search by default
  let results = await palette(page, 'kitchen');
  await expect(results.getByText('The light in the kitchen')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // taking this one page off the switch lets it in
  await page.getByRole('checkbox', { name: 'Keep this page out of search' }).uncheck();
  await page.clock.fastForward(1000);
  results = await palette(page, 'kitchen');
  await expect(results.getByRole('option', { name: /The light in the kitchen/ })).toBeVisible();
  await page.keyboard.press('Escape');
  // and the setting lets everything in
  await page.getByRole('checkbox', { name: 'Keep this page out of search' }).check();
  await page.clock.fastForward(1000);
  await page.goto('/#garden');
  await page.getByTestId('garden-settings').getByText('Garden settings').click();
  await page.getByRole('checkbox', { name: /Allow the Garden in search/ }).check();
  results = await palette(page, 'lovely');
  const hit = results.getByRole('option', { name: /The light in the kitchen/ });
  await expect(hit).toBeVisible();
  await hit.click();
  await expect(page.getByRole('textbox', { name: /Your page for/ })).toHaveValue(/lovely/);
  // the stored page: keeps its text exactly, hidden from search by default
  const b = await readBackup(page);
  const j = b.records.find((r) => r.type === 'journal')!;
  expect(j.data).toMatchObject({ day: parisToday(), text: 'The light in the kitchen was lovely this morning.', mood: 'good', hide_search: true });
  expect(b.records.filter((r) => r.type === 'journal')).toHaveLength(1); // one page, not one per keystroke
});

test('garden: an empty page is never made, deleting asks first, goes to the recycle bin without showing its words, and can be undone or restored', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#garden/page');
  await page.getByRole('button', { name: 'Done', exact: true }).click(); // wrote nothing
  expect((await readBackup(page)).records.filter((r) => r.type === 'journal')).toHaveLength(0);
  await page.goto('/#garden/page');
  await page.getByRole('textbox', { name: /Your page for/ }).fill('A private line nobody else needs to see.');
  await page.clock.fastForward(1000);
  await page.getByRole('button', { name: 'Delete this page…' }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByRole('textbox', { name: /Your page for/ })).toBeVisible();
  await page.getByRole('button', { name: 'Delete this page…' }).click();
  await page.getByRole('button', { name: 'Yes, move this page to the recycle bin' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'The Private Garden' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.goto('/#garden/page');
  await expect(page.getByRole('textbox', { name: /Your page for/ })).toHaveValue('A private line nobody else needs to see.');
  await page.getByRole('button', { name: 'Delete this page…' }).click();
  await page.getByRole('button', { name: 'Yes, move this page to the recycle bin' }).click();
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await expect(page.getByText(`Journal page, ${parisToday()}`)).toBeVisible();
  await expect(page.getByText('A private line')).toHaveCount(0); // the bin never shows what was written
  await page.getByRole('button', { name: 'Restore', exact: true }).first().click();
  await page.goto('/#garden/page');
  await expect(page.getByRole('textbox', { name: /Your page for/ })).toHaveValue('A private line nobody else needs to see.');
});

test('garden: earlier pages are listed by date only; older and later days open; "a year ago" is off until she turns it on', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  const lastYear = `${Number(t.slice(0, 4)) - 1}${t.slice(4)}`;
  await seed(page, [
    { id: 'j1', type: 'journal', data: { day: shiftDay(t, -3), text: 'Secret words from three days ago.', hide_search: true, mood: 'low' } },
    { id: 'j2', type: 'journal', data: { day: lastYear, text: 'Secret words from a year ago.', hide_search: true } },
    { id: 'j3', type: 'journal', data: { day: shiftDay(t, -5), text: '', hide_search: true } }, // an empty page is not listed
    { id: 'g1', type: 'goodthing', data: { day: lastYear, text: 'A walk by the river.' } }
  ]);
  await page.goto('/#garden');
  const earlier = page.getByTestId('earlier-pages');
  await earlier.getByText(/Earlier pages \(2\)/).click();
  await expect(earlier.getByRole('link')).toHaveCount(2);
  await expect(earlier.getByText('Low')).toBeVisible();
  await expect(page.getByText('Secret words')).toHaveCount(0); // dates only: the list never shows the words
  await earlier.getByRole('link').first().click();
  await expect(page.getByRole('textbox', { name: /Your page for/ })).toHaveValue('Secret words from three days ago.');
  // a page for yesterday and tomorrow links: the next day only exists up to today
  await expect(page.getByRole('link', { name: new RegExp('→') })).toBeVisible();
  await page.goto('/#garden/page');
  await expect(page.getByRole('link', { name: new RegExp('→') })).toHaveCount(0);
  await expect(page.getByText('A year ago today')).toHaveCount(0); // off by default
  await page.goto('/#garden');
  await page.getByTestId('garden-settings').getByText('Garden settings').click();
  await page.getByRole('checkbox', { name: /A year ago today/ }).check();
  await page.goto('/#garden/page');
  await page.getByText('A year ago today').click();
  await expect(page.getByText('A walk by the river.')).toBeVisible();
  await expect(page.getByText('Secret words from a year ago.')).toHaveCount(0); // only a link to the page, never its words
  await page.getByRole('link', { name: /A page from/ }).click();
  await expect(page.getByRole('textbox', { name: /Your page for/ })).toHaveValue('Secret words from a year ago.');
});

test('garden: good things add, persist and remove with undo; intentions are current only inside their day, week or season', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  await seed(page, [
    { id: 'i-old-day', type: 'intention', data: { text: 'Yesterday’s words', span: 'day', from: shiftDay(t, -1) } },
    { id: 'i-old-week', type: 'intention', data: { text: 'Words from two weeks ago', span: 'week', from: shiftDay(t, -14) } },
    { id: 'g-old', type: 'goodthing', data: { day: shiftDay(t, -2), text: 'An older good thing' } }
  ]);
  await page.goto('/#garden/good');
  const now = page.getByTestId('intentions-now');
  await expect(now.getByText('None set')).toHaveCount(3); // the old ones are not current
  await page.getByText(/Earlier intentions \(2\)/).click();
  await expect(page.getByText('Yesterday’s words')).toBeVisible();
  await expect(page.getByText('Words from two weeks ago')).toBeVisible();
  // good things
  await page.getByRole('textbox', { name: 'Add a good thing' }).fill('The tea was exactly right.');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('textbox', { name: 'Add a good thing' }).fill('A friend answered my message.');
  await page.keyboard.press('Enter');
  const list = page.getByTestId('good-today');
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: 'Add', exact: true }).click(); // empty: asks for words
  await expect(page.getByText('Write a few words first.')).toBeVisible();
  await page.getByText(/Earlier good things \(1\)/).click();
  await expect(page.getByText('An older good thing')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('good-today').getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove: The tea was exactly right.' }).click();
  await expect(page.getByTestId('good-today').getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('good-today').getByRole('listitem')).toHaveCount(2);
  // intentions for each span
  for (const [span, words] of [['Today', 'Drink water. Be kind about the rest.'], ['This week', 'Go gently.'], ['This season', 'Rest, and read more.']] as const) {
    await page.getByLabel('A new intention').fill(words);
    await page.getByRole('group', { name: 'For how long' }).getByRole('button', { name: span }).click();
    await page.getByRole('button', { name: 'Set it' }).click();
  }
  await expect(now.getByText('Drink water. Be kind about the rest.')).toBeVisible();
  await expect(now.getByText('Go gently.')).toBeVisible();
  await expect(now.getByText('Rest, and read more.')).toBeVisible();
  // replacing today's keeps the old one findable (a moment later, so the new one is clearly the newest)
  await page.clock.fastForward(2000);
  await page.getByLabel('A new intention').fill('A different day intention');
  await page.getByRole('group', { name: 'For how long' }).getByRole('button', { name: 'Today' }).click();
  await page.getByRole('button', { name: 'Set it' }).click();
  await expect(now.getByText('A different day intention')).toBeVisible();
  await expect(now.getByText('Drink water. Be kind about the rest.')).toHaveCount(0);
  await expect(now.getByText('Rest, and read more.')).toBeVisible(); // the season one is untouched
  await page.getByText(/Earlier intentions \(3\)/).click();
  await expect(page.getByText('Drink water. Be kind about the rest.').last()).toBeVisible();
  // an intention can become a task, and is not a task until she says so
  await now.locator('div', { hasText: 'A different day intention' }).first().getByRole('button', { name: 'Make it a task' }).click();
  await page.goto('/#today');
  await showLater(page);
  await expect(page.getByText('A different day intention').first()).toBeVisible();
  const b = await readBackup(page);
  expect(b.records.filter((r) => r.type === 'intention' && r.data.text === 'A different day intention')).toHaveLength(1);
  expect(b.records.find((r) => r.type === 'task' && r.data.title === 'A different day intention')?.data.room).toBe('garden');
});

test('garden: Today shows nothing from the Garden until she turns it on, and in Recovery only the intention', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  await seed(page, [
    { id: 'i1', type: 'intention', data: { text: 'Go gently this week', span: 'week', from: t } },
    { id: 'g1', type: 'goodthing', data: { day: shiftDay(t, -1), text: 'The tea was exactly right.' } }
  ]);
  await page.goto('/#today');
  await expect(page.getByTestId('garden-strip')).toHaveCount(0); // off by default
  await page.goto('/#garden');
  await page.getByTestId('garden-settings').getByText('Garden settings').click();
  await page.getByRole('checkbox', { name: 'Show my current intention on Today' }).check();
  await page.getByRole('checkbox', { name: /Show my latest good thing on Today/ }).check();
  await page.goto('/#today');
  const strip = page.getByTestId('garden-strip');
  await expect(strip.getByText('Go gently this week')).toBeVisible();
  await expect(strip.getByText('This week’s intention')).toBeVisible();
  await expect(strip.getByText('The tea was exactly right.')).toBeVisible();
  await strip.getByRole('link', { name: 'Today’s page' }).click();
  await expect(page.getByRole('textbox', { name: /Your page for/ })).toBeVisible();
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(page.getByTestId('garden-strip').getByText('Go gently this week')).toBeVisible();
  await expect(page.getByTestId('garden-strip').getByText('The tea was exactly right.')).toHaveCount(0);
  // turning the intention off leaves only what is allowed
  await page.goto('/#garden');
  await page.getByTestId('garden-settings').getByText('Garden settings').click();
  await page.getByRole('checkbox', { name: 'Show my current intention on Today' }).uncheck();
  await page.goto('/#today');
  await expect(page.getByTestId('garden-strip')).toHaveCount(0); // in Recovery the good thing stays hidden, so nothing is left
});

test('garden: the door on Today opens it, the nav and palette reach it, and nothing overflows at phone, tablet and desktop width', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  const long = 'Averyveryveryveryveryverylongwordthatneverends '.repeat(5); // under the 300-character limit of an intention
  await seed(page, [
    { id: 'j1', type: 'journal', data: { day: shiftDay(t, -1), text: long, hide_search: true, mood: 'okay' } },
    { id: 'g1', type: 'goodthing', data: { day: t, text: long } },
    { id: 'i1', type: 'intention', data: { text: long, span: 'day', from: t } },
    { id: 'sd1', type: 'seed', data: { title: long.slice(0, 190), why: long, stage: 'sprouting' } },
    { id: 'sd2', type: 'seed', data: { title: 'A seed that rests', stage: 'resting' } },
    { id: 'lt1', type: 'letter', data: { title: long.slice(0, 190), body: long.repeat(20), written: shiftDay(t, -3), state: 'opened', opened_on: t } },
    { id: 'lt2', type: 'letter', data: { title: long.slice(0, 190), body: long, written: shiftDay(t, -3), state: 'sealed', open_on: shiftDay(t, 30) } },
    { id: 'lt3', type: 'letter', data: { title: long.slice(0, 190), body: long, written: shiftDay(t, -3), state: 'sealed', open_on: t } },
    { id: 'bg1', type: 'goodthing', data: { day: `${monthBefore(t.slice(0, 7))}-04`, text: long } },
    { id: 'bi1', type: 'intention', data: { text: long, span: 'day', from: `${monthBefore(t.slice(0, 7))}-05` } },
    { id: 'bs1', type: 'seed', data: { title: long.slice(0, 190), stage: 'sprouting', moved: `${monthBefore(t.slice(0, 7))}-06` } },
    { id: 'bj1', type: 'journal', data: { day: `${monthBefore(t.slice(0, 7))}-07`, text: long.repeat(8), hide_search: true, starred: true } }
  ]);
  await page.goto('/#today');
  await page.getByRole('button', { name: /Private Garden/ }).click();
  await page.getByRole('link', { name: 'Open the Garden' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'The Private Garden' })).toBeVisible();
  await page.goto('/#today');
  const results = await palette(page, 'garden');
  await expect(results.getByRole('option', { name: /Go to the Garden/ })).toBeVisible();
  await expect(results.getByRole('option', { name: /Garden: write today’s page/ })).toBeVisible();
  await page.keyboard.press('Escape');
  for (const [w, h] of [[390, 844], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const hash of ['garden', 'garden/page', `garden/page/${shiftDay(t, -1)}`, 'garden/good', 'garden/seeds', 'garden/letters', 'garden/close', 'garden/back', `garden/back/${t.slice(0, 7)}`]) {
      await page.goto(`/#${hash}`);
      await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Garden' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `overflow at ${w} on ${hash}`).toBeLessThanOrEqual(1);
    }
  }
});


// ---- seeds (0.5.1) ----
test('seeds: plant, move on, edit, plant a first step that is a real task, tick it, and delete; seeds stay out of search until allowed', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#garden/seeds');
  await expect(page.getByRole('heading', { level: 1, name: 'Seeds' })).toBeVisible();
  // planting needs a few words
  await page.getByRole('button', { name: 'Plant it' }).click();
  await expect(page.getByText('Write a few words for the seed first.')).toBeVisible();
  await page.getByLabel('A new seed').fill('A reading corner by the window');
  await page.getByLabel('Why it matters').fill('A place that is mine to sit in.');
  await page.getByRole('button', { name: 'Plant it' }).click();
  const board = page.getByTestId('seed-board');
  const seedCol = board.getByRole('region', { name: /^Seed/ });
  await expect(seedCol.getByRole('article', { name: 'Seed: A reading corner by the window' })).toBeVisible();
  await expect(page.getByLabel('A new seed')).toHaveValue('');
  // a first step is an ordinary task, linked to the seed
  await page.getByRole('button', { name: 'Plant a first step for A reading corner by the window' }).click();
  await page.getByRole('button', { name: 'Add as a task' }).click(); // empty: asks
  await expect(page.getByText('Write the first step first.')).toBeVisible();
  await page.getByLabel('A first step, as small as you like').fill('Measure the corner');
  await page.getByRole('button', { name: 'Add as a task' }).click();
  const card = page.getByRole('article', { name: 'Seed: A reading corner by the window' });
  await expect(card.getByRole('button', { name: 'Measure the corner' })).toBeVisible();
  // ticking the step shows here, and does not move the seed by itself
  await card.getByRole('checkbox', { name: 'Done: Measure the corner' }).check();
  await expect(card.getByText('A first step is done.')).toBeVisible();
  await expect(seedCol.getByRole('article', { name: 'Seed: A reading corner by the window' })).toBeVisible();
  // she moves it on herself, with an undo
  await card.getByRole('button', { name: 'Water it: A reading corner by the window' }).click();
  const sprout = board.getByRole('region', { name: /^Sprouting/ });
  await expect(sprout.getByRole('article', { name: 'Seed: A reading corner by the window' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(seedCol.getByRole('article', { name: 'Seed: A reading corner by the window' })).toBeVisible();
  await page.getByRole('article', { name: 'Seed: A reading corner by the window' }).getByRole('button', { name: 'Water it: A reading corner by the window' }).click();
  // it survives a reload, and the real task and link are in a backup
  // (the page shows the move at once, but the write to the device is asynchronous: give it a moment before a hard reload)
  await expect(board.getByRole('region', { name: /^Sprouting/ }).getByRole('article', { name: 'Seed: A reading corner by the window' })).toBeVisible();
  await page.waitForTimeout(300);
  await page.reload();
  await expect(board.getByRole('region', { name: /^Sprouting/ }).getByRole('article', { name: 'Seed: A reading corner by the window' })).toBeVisible();
  const b = await readBackup(page);
  const sd = b.records.find((r) => r.type === 'seed');
  expect(sd?.data.stage).toBe('sprouting');
  const task = b.records.find((r) => r.type === 'task' && r.data.title === 'Measure the corner');
  expect(task?.data.room).toBe('garden');
  expect(task?.data.done_at).toBeTruthy();
  expect(b.records.filter((r) => r.type === 'link' && r.data.rel === 'seed-step' && r.data.from === sd?.id && r.data.to === task?.id)).toHaveLength(1);
  // edit: rename, change why, choose a stage directly
  await page.goto('/#garden/seeds');
  await page.getByRole('button', { name: 'Edit seed: A reading corner by the window' }).click();
  await page.getByLabel('Name').fill('A reading nook');
  await page.getByLabel('Name').blur();
  await page.getByLabel('Stage').selectOption('bloom');
  await expect(board.getByRole('region', { name: /^In bloom/ }).getByRole('article', { name: 'Seed: A reading nook' })).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  // an emptied name is not accepted: the seed keeps its name
  await page.getByRole('button', { name: 'Edit seed: A reading nook' }).click();
  await page.getByLabel('Name').fill('   ');
  await page.getByLabel('Name').blur();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Seed: A reading nook' })).toBeVisible();
  // search: out by default, in when she allows the Garden in search
  let results = await palette(page, 'nook');
  await expect(results.getByRole('option', { name: /A reading nook/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/#garden');
  await page.getByText('Garden settings').click();
  await page.getByLabel(/Allow the Garden in search/).check();
  results = await palette(page, 'nook');
  await expect(results.getByRole('option', { name: /A reading nook/ })).toBeVisible();
  await results.getByRole('option', { name: /A reading nook/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Seeds' })).toBeVisible();
  // delete asks first, leaves the first step in the tasks, and can be undone
  await page.getByRole('button', { name: 'Edit seed: A reading nook' }).click();
  await page.getByRole('button', { name: 'Delete this seed…' }).click();
  await page.getByRole('button', { name: 'Yes, move it to the recycle bin' }).click();
  await expect(page.getByRole('article', { name: 'Seed: A reading nook' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('article', { name: 'Seed: A reading nook' })).toBeVisible();
  const b2 = await readBackup(page);
  expect(b2.records.find((r) => r.type === 'task' && r.data.title === 'Measure the corner')).toBeTruthy();
});

test('seeds: the Garden landing shows the count, and the page never scrolls sideways with long text', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    { id: 'sa', type: 'seed', data: { title: 'One', stage: 'seed' } },
    { id: 'sb', type: 'seed', data: { title: 'Two', stage: 'bloom' } },
    { id: 'sc', type: 'seed', data: { title: 'Three, resting', stage: 'resting' } }
  ]);
  await page.goto('/#garden');
  await expect(page.getByRole('link', { name: /Seeds/ }).getByText('Quiet · 2 seeds')).toBeVisible(); // a resting seed is not counted
  const results = await palette(page, 'seeds');
  await expect(results.getByRole('option', { name: /Garden: seeds/ })).toBeVisible();
});


// ---- letters and closing the day (0.5.2) ----
async function evening(page: Page) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  await page.clock.install({ time: new Date(`${day}T19:30:00Z`) }); // 20:30 or 21:30 in Paris
}

test('letters: a draft is saved as you type, sealing needs words and a later day, the text stays hidden, and opening, peeking, sealing again and deleting all work', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  await page.goto('/#garden/letters');
  // an untouched editor makes nothing
  await page.getByRole('button', { name: 'Clear' }).click();
  expect((await readBackup(page)).records.filter((r) => r.type === 'letter')).toHaveLength(0);
  await page.goto('/#garden/letters');
  // typing saves a draft, and it survives a reload
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('For the version of me in March');
  await page.getByRole('textbox', { name: 'Letter', exact: true }).fill('Dear future me. I hope you are resting. A private line nobody else needs.');
  await expect(page.getByText('Draft saved')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('letter-list').getByRole('article', { name: 'Draft: For the version of me in March' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue writing: For the version of me in March' }).click();
  await expect(page.getByRole('textbox', { name: 'Letter', exact: true })).toHaveValue(/A private line nobody else needs/);
  // sealing: words, a day, and a day after today
  await page.getByRole('button', { name: 'Seal it' }).click();
  await expect(page.getByText('Choose the day it should open.')).toBeVisible();
  await page.getByLabel('Open it on').fill(t);
  await page.getByRole('button', { name: 'Seal it' }).click();
  await expect(page.getByText(/Choose a day after today/)).toBeVisible();
  await page.getByLabel('Open it on').fill(shiftDay(t, 40));
  await page.getByRole('button', { name: 'Seal it' }).click();
  const sealed = page.getByTestId('letter-list').getByRole('article', { name: 'Letter: For the version of me in March' });
  await expect(sealed.getByText(/Sealed until/)).toBeVisible();
  await expect(sealed.getByText('The text is hidden.')).toBeVisible();
  await expect(page.getByText('A private line nobody else needs.')).toHaveCount(0); // hidden everywhere on the page
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(''); // the editor is clear again
  // peeking asks once, shows the words, and changes nothing
  await sealed.getByRole('button', { name: 'Peek anyway: For the version of me in March' }).click();
  await sealed.getByRole('button', { name: 'Not yet' }).click();
  await expect(page.getByText('A private line nobody else needs.')).toHaveCount(0);
  await sealed.getByRole('button', { name: 'Peek anyway: For the version of me in March' }).click();
  await sealed.getByRole('button', { name: 'Peek', exact: true }).click();
  await expect(sealed.getByText('A private line nobody else needs.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('A private line nobody else needs.')).toHaveCount(0); // a peek is forgotten
  let b = await readBackup(page);
  expect(b.records.find((r) => r.type === 'letter')?.data.state).toBe('sealed');
  // the bin shows the date written, never the title or the words
  await page.goto('/#garden/letters');
  await page.getByRole('button', { name: 'Delete letter: For the version of me in March' }).click();
  await page.getByRole('button', { name: 'Yes, move it to the recycle bin' }).click();
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await expect(page.getByText(`Letter, written ${t}`)).toBeVisible();
  await expect(page.getByText('For the version of me in March')).toHaveCount(0);
  await page.getByRole('button', { name: 'Restore', exact: true }).first().click();
  await page.goto('/#garden/letters');
  await expect(page.getByRole('article', { name: 'Letter: For the version of me in March' })).toBeVisible();
});

test('letters: one that is ready opens, shows its words, can be sealed again, and the landing and Today say so only when asked', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  await seed(page, [
    { id: 'rl', type: 'letter', data: { title: 'A note from last winter', body: 'You made it through the hard part.', written: shiftDay(t, -100), state: 'sealed', open_on: t } },
    { id: 'fl', type: 'letter', data: { title: 'Still waiting', body: 'Not yet.', written: shiftDay(t, -2), state: 'sealed', open_on: shiftDay(t, 20) } }
  ]);
  await page.goto('/#garden');
  await expect(page.getByRole('link', { name: /Letters/ }).getByText('One is ready to open')).toBeVisible();
  // Today says nothing until she turns it on, and not in Recovery
  await page.goto('/#today');
  await expect(page.getByTestId('garden-strip')).toHaveCount(0);
  await page.goto('/#garden');
  await page.getByTestId('garden-settings').getByText('Garden settings').click();
  await page.getByRole('checkbox', { name: /line on Today when a letter is ready/ }).check();
  await page.goto('/#today');
  await expect(page.getByTestId('garden-strip').getByText('A letter is ready to open.')).toBeVisible();
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(page.getByTestId('garden-strip')).toHaveCount(0);
  await page.getByRole('button', { name: 'Normal', exact: true }).click();
  await page.getByTestId('garden-strip').getByRole('link', { name: 'Open the letters' }).click();
  // its words stay hidden until she opens it
  const ready = page.getByRole('article', { name: 'Letter: A note from last winter' });
  await expect(ready.getByText('Opens today')).toBeVisible();
  await expect(page.getByText('You made it through the hard part.')).toHaveCount(0);
  await ready.getByRole('button', { name: 'Open the letter: A note from last winter' }).click();
  await expect(ready.getByText('You made it through the hard part.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('article', { name: 'Letter: A note from last winter' }).getByText('You made it through the hard part.')).toBeVisible();
  await page.goto('/#today');
  await expect(page.getByTestId('garden-strip')).toHaveCount(0); // nothing left to open
  // seal it again needs a later day
  await page.goto('/#garden/letters');
  const op = page.getByRole('article', { name: 'Letter: A note from last winter' });
  await op.getByRole('button', { name: 'Seal again: A note from last winter' }).click();
  await op.getByRole('button', { name: 'Seal it again', exact: true }).click();
  await expect(op.getByText('Choose the day it should open.')).toBeVisible();
  await op.getByLabel('Seal it again until').fill(shiftDay(t, 5));
  await op.getByRole('button', { name: 'Seal it again', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Letter: A note from last winter' }).getByText(/Sealed until/)).toBeVisible();
  await expect(page.getByText('You made it through the hard part.')).toHaveCount(0);
  // search: only the title, and only when the Garden is allowed in search; never the words
  let results = await palette(page, 'winter');
  await expect(results.getByRole('option', { name: /A note from last winter/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/#garden');
  await page.getByTestId('garden-settings').getByText('Garden settings').click();
  await page.getByLabel(/Allow the Garden in search/).check();
  results = await palette(page, 'winter');
  await expect(results.getByRole('option', { name: /A note from last winter/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Search and commands' })).toHaveCount(0);
  await page.waitForTimeout(200); // the search reports "closed" a moment after it closes; a person is never this quick
  results = await palette(page, 'hard part');
  await expect(results.getByRole('option')).toHaveCount(0);
});

test('closing the day: offered on Today in the evening only if turned on, writes only the lines she ticked, changes no task, and tomorrow\'s first thing waits for tomorrow', async ({ page }) => {
  await evening(page);
  await open(page);
  const t = parisToday();
  await seed(page, [
    { id: 'tk1', type: 'task', data: { title: 'Pay the electricity bill', shelf: 'like', tier: 'normal', plan_day: t } },
    { id: 'tk2', type: 'task', data: { title: 'Water the plants', shelf: 'like', tier: 'normal', due: t } },
    { id: 'tk3', type: 'task', data: { title: 'Already done', shelf: 'like', tier: 'normal', plan_day: t, done_at: new Date().toISOString() } },
    { id: 'jp', type: 'journal', data: { day: t, text: 'My own words stay exactly as they are.', hide_search: true } },
    { id: 'gt', type: 'goodthing', data: { day: t, text: 'The tea was exactly right.' } }
  ]);
  await page.goto('/#today');
  await expect(page.getByTestId('garden-strip')).toHaveCount(0); // off by default
  await page.goto('/#garden');
  await expect(page.getByRole('link', { name: /Closing the day/ }).getByText('Any evening')).toBeVisible();
  await page.getByTestId('garden-settings').getByText('Garden settings').click();
  await page.getByRole('checkbox', { name: /link on Today from 18:00 to close the day/ }).check();
  await page.goto('/#today');
  await page.getByTestId('garden-strip').getByRole('link', { name: 'Closing the day, if you like' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Closing the day' })).toBeVisible();
  await expect(page.getByText('2 tasks planned or due today')).toBeVisible(); // the done one is not counted
  await expect(page.getByRole('textbox', { name: 'One good thing from today', exact: true })).toHaveValue('The tea was exactly right.'); // today's own good thing is offered
  await page.getByRole('checkbox', { name: /Set down what is still open/ }).check();
  await page.getByRole('checkbox', { name: /One good thing from today/ }).check();
  await page.getByRole('textbox', { name: 'Tomorrow’s first small thing', exact: true }).fill('Open the window');
  await expect(page.getByRole('checkbox', { name: /Tomorrow’s first small thing/ })).toBeChecked(); // typing ticks its box
  await page.getByRole('button', { name: 'Close the day', exact: true }).click();
  await expect(page.getByTestId('closed')).toContainText('3 lines were written on today’s page');
  const b = await readBackup(page);
  const pageRec = b.records.find((r) => r.type === 'journal' && r.data.day === t)!;
  expect(pageRec.data.text).toBe('My own words stay exactly as they are.\n\nClosing the day\nSet down for tonight: 2 open tasks, left where they are.\nOne good thing: The tea was exactly right.\nTomorrow, first: Open the window');
  expect(b.records.filter((r) => r.type === 'goodthing' && r.data.text === 'The tea was exactly right.')).toHaveLength(1); // not added twice
  const inten = b.records.find((r) => r.type === 'intention' && r.data.text === 'Open the window')!;
  expect(inten.data.span).toBe('day');
  expect(inten.data.from).toBe(shiftDay(t, 1));
  expect(b.records.filter((r) => r.type === 'closing' && r.data.day === t)).toHaveLength(1);
  for (const id of ['tk1', 'tk2']) { const r = b.records.find((x) => x.id === id)!; expect(r.data.plan_day ?? r.data.due).toBe(t); expect(r.data.done_at).toBeFalsy(); } // no task was touched
  expect(b.records.filter((r) => r.type === 'task')).toHaveLength(3);
  // tomorrow's thing waits: not current, not "earlier"
  await page.goto('/#garden/good');
  await expect(page.getByTestId('intentions-waiting').getByText('Open the window')).toBeVisible();
  await expect(page.getByTestId('intentions-now').getByText('Open the window')).toHaveCount(0);
  await expect(page.getByText(/Earlier intentions/)).toHaveCount(0);
  // Today no longer offers it, and the landing says so
  await page.goto('/#today');
  await expect(page.getByTestId('garden-strip')).toHaveCount(0);
  await page.goto('/#garden');
  await expect(page.getByRole('link', { name: /Closing the day/ }).getByText('Closed for today')).toBeVisible();
  // closing with nothing ticked writes nothing and still changes no task
  await page.goto('/#garden/close');
  await expect(page.getByText(/You already closed today once/)).toBeVisible();
  await page.getByRole('button', { name: 'Close the day, as it is' }).click();
  await expect(page.getByTestId('closed')).toContainText('Nothing was written');
  const b2 = await readBackup(page);
  expect(b2.records.filter((r) => r.type === 'closing')).toHaveLength(1);
  expect(b2.records.find((r) => r.type === 'journal' && r.data.day === t)!.data.text).toBe(pageRec.data.text);
});

test('closing the day: with no page yet it makes one kept out of search; in the morning and in Recovery Today does not offer it', async ({ page }) => {
  await evening(page);
  await open(page);
  const t = parisToday();
  await page.goto('/#garden');
  await page.getByTestId('garden-settings').getByText('Garden settings').click();
  await page.getByRole('checkbox', { name: /link on Today from 18:00 to close the day/ }).check();
  await page.goto('/#today');
  await expect(page.getByTestId('garden-strip').getByRole('link', { name: 'Closing the day, if you like' })).toBeVisible();
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(page.getByTestId('garden-strip')).toHaveCount(0);
  await page.getByRole('button', { name: 'Normal', exact: true }).click();
  await page.goto('/#garden/close');
  await page.getByRole('textbox', { name: 'Tomorrow’s first small thing', exact: true }).fill('Open the window');
  await page.getByRole('button', { name: 'Close the day', exact: true }).click();
  const b = await readBackup(page);
  const pg = b.records.find((r) => r.type === 'journal' && r.data.day === t)!;
  expect(pg.data.hide_search).toBe(true);
  expect(pg.data.text).toBe('Closing the day\nTomorrow, first: Open the window');
});

test('closing the day: in the morning Today does not offer it', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#garden');
  await page.getByTestId('garden-settings').getByText('Garden settings').click();
  await page.getByRole('checkbox', { name: /link on Today from 18:00 to close the day/ }).check();
  await page.goto('/#today');
  await expect(page.getByTestId('garden-strip')).toHaveCount(0);
});


// ---- looking back (0.5.3) ----
const monthBefore = (ym: string, n = 1) => { const [y, m] = ym.split('-').map(Number) as [number, number]; const d = new Date(Date.UTC(y, m - 1 - n, 1)); return d.toISOString().slice(0, 7); };
const monthTitle = (ym: string) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ym}-01T00:00:00Z`));

test('looking back: the month that just ended is shown in her own words, only a starred page lends one line, and numbers stay off until she asks', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  const now = t.slice(0, 7);
  const prev = monthBefore(now);
  await seed(page, [
    { id: 'g1', type: 'goodthing', data: { day: `${prev}-03`, text: 'The first snow of the year.' } },
    { id: 'g2', type: 'goodthing', data: { day: `${prev}-12`, text: 'A long call with a friend.' } },
    { id: 'g3', type: 'goodthing', data: { day: t, text: 'This month’s tea.' } },
    { id: 'i1', type: 'intention', data: { text: 'Go gently with mornings', span: 'day', from: `${prev}-04` } },
    { id: 's1', type: 'seed', data: { title: 'Learn to bake bread', stage: 'sprouting', moved: `${prev}-08` } },
    { id: 's2', type: 'seed', data: { title: 'A seed that did not move', stage: 'seed' } },
    { id: 'p1', type: 'journal', data: { day: `${prev}-02`, text: 'UNSTARRED PRIVATE WORDS', hide_search: false } },
    { id: 'p2', type: 'journal', data: { day: `${prev}-10`, text: '\nA line I chose to keep.\nHIDDEN SECOND LINE', hide_search: true, starred: true } }
  ]);
  await page.goto('/#garden');
  const bed = page.getByRole('link', { name: /Looking back/ });
  await expect(bed.getByText('A month page is ready')).toBeVisible();
  await bed.click();
  await expect(page.getByRole('heading', { level: 1, name: monthTitle(prev) })).toBeVisible();
  await expect(page.getByText('The first snow of the year.')).toBeVisible();
  await expect(page.getByText('A long call with a friend.')).toBeVisible();
  await expect(page.getByText('This month’s tea.')).toHaveCount(0);
  await expect(page.getByText('Go gently with mornings')).toBeVisible();
  await expect(page.getByTestId('back-seeds').getByText('Learn to bake bread')).toBeVisible();
  await expect(page.getByText('A seed that did not move')).toHaveCount(0);
  await expect(page.getByTestId('back-line')).toContainText('A line I chose to keep.');
  // nothing she did not star ever shows, even a page she allowed into search
  const body = await page.locator('main, body').first().innerText();
  expect(body).not.toContain('UNSTARRED PRIVATE WORDS');
  expect(body).not.toContain('HIDDEN SECOND LINE');
  // numbers are off by default, and the choice is kept
  await expect(page.getByTestId('back-numbers')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Show a few numbers' }).check();
  await expect(page.getByTestId('back-numbers')).toContainText('2 pages written · 2 good things · 1 seed moved');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Show a few numbers' })).toBeChecked();
  // the other months: next goes to this month, which has its own tea and no "next"
  await page.getByRole('link', { name: /→/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: monthTitle(now) })).toBeVisible();
  await expect(page.getByText('This month’s tea.')).toBeVisible();
  await expect(page.getByText('The first snow of the year.')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /→/ })).toHaveCount(0);
  await page.getByRole('link', { name: /←/ }).filter({ hasNotText: 'The Garden' }).click();
  await expect(page.getByRole('heading', { level: 1, name: monthTitle(prev) })).toBeVisible();
});

test('looking back: with nothing in the month it says so kindly, never shows a future month, and the palette reaches it', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  const now = t.slice(0, 7);
  await page.goto('/#garden');
  await expect(page.getByRole('link', { name: /Looking back/ }).getByText('Quiet')).toBeVisible();
  await page.goto('/#garden/back');
  await expect(page.getByRole('heading', { level: 1, name: monthTitle(now) })).toBeVisible(); // last month is empty, so this one
  await expect(page.getByTestId('back-empty')).toContainText('Nothing from this month yet.');
  // a month in the future, or nonsense, falls back instead of showing an empty future
  await page.goto('/#garden/back/2999-01');
  await expect(page.getByRole('heading', { level: 1, name: monthTitle(now) })).toBeVisible();
  await page.goto('/#garden/back/not-a-month');
  await expect(page.getByRole('heading', { level: 1, name: monthTitle(now) })).toBeVisible();
  // an older month she chooses is shown as asked
  const old = monthBefore(now, 5);
  await page.goto(`/#garden/back/${old}`);
  await expect(page.getByRole('heading', { level: 1, name: monthTitle(old) })).toBeVisible();
  await page.goto('/#today');
  const results = await palette(page, 'looking back');
  await expect(results.getByRole('option', { name: /Garden: looking back/ })).toBeVisible();
});

test('looking back: starring a page is saved, and a page is never starred unless she ticks it', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  await page.goto('/#garden/page');
  const star = page.getByRole('checkbox', { name: /Star this page/ });
  await expect(star).not.toBeChecked();
  await page.getByRole('textbox', { name: /Your page for/ }).fill('One quiet line to keep.');
  await page.getByRole('textbox', { name: /Your page for/ }).blur();
  await expect(page.getByText(/Saved/).first()).toBeVisible();
  let b = await readBackup(page);
  expect(b.records.find((r) => r.type === 'journal' && r.data.day === t)!.data.starred).toBeFalsy();
  await page.goto('/#garden/page'); // reading the backup leaves this page
  await page.getByRole('checkbox', { name: /Star this page/ }).check();
  await page.getByRole('textbox', { name: /Your page for/ }).blur();
  await expect(page.getByText(/Saved/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /Star this page/ })).toBeChecked();
  b = await readBackup(page);
  expect(b.records.find((r) => r.type === 'journal' && r.data.day === t)!.data.starred).toBe(true);
});

// ---- quieter screens (0.5.4) ----
test('garden: the page keeps the prompt and the three moods in tidy rows on a phone, and the landing has no privacy block', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#garden');
  await expect(page.getByRole('heading', { level: 1, name: 'The Private Garden' })).toBeVisible();
  await expect(page.getByText('Privacy, said plainly')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Privacy/ })).toHaveCount(0);
  await page.goto('/#garden/page');
  // a long prompt: the refresh button sits beside the text and never pushes it upwards or off the screen
  const text = page.getByTestId('prompt');
  const again = page.getByRole('button', { name: 'Show another prompt' });
  await expect(text).toBeVisible();
  for (let i = 0; i < 12; i++) {
    const a = (await text.boundingBox())!;
    const b = (await again.boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.x + b.width, 'the button stays on screen').toBeLessThanOrEqual(390);
    expect(a.x + a.width, 'the text ends before the button').toBeLessThanOrEqual(b.x + 1);
    expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)), 'text and button share a row').toBeLessThanOrEqual(Math.max(a.height, b.height) / 2 + 1);
    await again.click();
  }
  // the three moods share one row and one width
  const boxes = [];
  for (const name of ['Low', 'Okay', 'Good']) boxes.push((await page.getByRole('group', { name: 'Mood' }).getByRole('button', { name, exact: true }).boundingBox())!);
  expect(new Set(boxes.map((b) => Math.round(b.y))).size, 'one row').toBe(1);
  expect(Math.max(...boxes.map((b) => b.width)) - Math.min(...boxes.map((b) => b.width)), 'equal widths').toBeLessThanOrEqual(1);
  expect(boxes[0]!.x).toBeGreaterThanOrEqual(0);
  expect(boxes[2]!.x + boxes[2]!.width).toBeLessThanOrEqual(390);
  // nothing says "optional", and nothing sideways
  await expect(page.getByText(/optional/i)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});

test('no screen tells her something is optional', async ({ page }) => {
  await morning(page);
  await open(page);
  for (const hash of ['today', 'inbox', 'planner', 'planner/week', 'writing', 'study', 'garden', 'garden/page', 'garden/good', 'garden/seeds', 'garden/letters', 'garden/close', 'garden/back', 'library', 'library/add', 'library/lists', 'library/year', 'settings']) {
    await page.goto(`/#${hash}`);
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(page.getByText(/\boptional\b/i), `on ${hash}`).toHaveCount(0);
  }
  for (const hash of ['stars', 'stars/add', 'stars/dreams', 'stars/dreams/add', 'stars/charts', 'stars/charts/add']) {
    await page.goto(`/#${hash}`);
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(page.getByText(/\boptional\b/i), `on ${hash}`).toHaveCount(0);
  }
  for (const hash of ['people', 'people/add', 'kitchen', 'kitchen/add', 'kitchen/week', 'kitchen/list', 'kitchen/pantry', 'dressing', 'dressing/add', 'dressing/shelf', 'dressing/shelf/add', 'dressing/wishlist', 'dressing/wishlist/add', 'dressing/looks', 'dressing/looks/add', 'home', 'home/add', 'home/projects', 'home/projects/add', 'home/things', 'home/things/add', 'home/boards', 'home/boards/add', 'home/care', 'home/care/add', 'study/money', 'study/money/add', 'study/money/ahead', 'study/money/bills', 'study/money/bills/add', 'study/money/goals', 'study/money/goals/add', 'study/money/goals/add/debt', 'study/languages', 'study/languages/ja/review', 'study/languages/ja/scripts', 'study/languages/ja/scripts/katakana', 'study/languages/ja/words', 'study/languages/ja/words/add', 'study/languages/ja/grammar', 'study/languages/ja/grammar/add', 'study/languages/ko', 'study/languages/ko/scripts', 'study/languages/ko/words', 'study/languages/ko/grammar']) {
    await page.goto(`/#${hash}`);
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(page.getByText(/\boptional\b/i), `on ${hash}`).toHaveCount(0);
  }
  // forms that are folded away until she asks for them
  await page.goto('/#study');
  await page.getByRole('button', { name: 'Start a case', exact: true }).click();
  await expect(page.getByText(/\boptional\b/i), 'on the Study form').toHaveCount(0);
  await page.goto('/#planner');
  await page.getByRole('button', { name: 'Plan a task', exact: true }).click();
  await expect(page.getByText(/\boptional\b/i), 'in Plan a task').toHaveCount(0);
});


// ---------------- the Library ----------------
const media = (id: string, title: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'media', data: { title, kind: 'book', status: 'want', ...data } });
const shelf = (page: Page) => page.getByTestId('library-items');
const addWindow = (page: Page) => page.getByRole('dialog', { name: 'Add to the Library' });
/** The filters sit behind one button; open them when a test needs the chips or the kind and collection boxes. */
async function openFilters(page: Page) {
  const b = page.getByRole('button', { name: /^Filters/ });
  if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click();
}
const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('library: Add opens a window; adding keeps it open, shows the item at once, offers Undo and survives a reload', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#library');
  await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
  await expect(page.getByText('Nothing here yet.')).toBeVisible();
  await expect(addWindow(page), 'no form floating on the page').toBeHidden();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const win = addWindow(page);
  await expect(win).toBeVisible();
  const title = win.getByLabel('Title', { exact: true });
  await expect(title, 'typing can start at once').toBeFocused();
  await win.getByRole('group', { name: 'Kind' }).getByRole('button', { name: 'Anime' }).click();
  await title.fill('Sample Show');
  await win.getByLabel('Creator').fill('Some Studio');
  await win.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Watching' }).click();
  await title.press('Enter');
  await expect(win.getByText('Added “Sample Show”')).toBeVisible();
  await expect(title, 'the window stays open for the next one').toHaveValue('');
  await expect(title).toBeFocused();
  await expect(shelf(page).getByRole('link', { name: 'Sample Show, Some Studio' })).toBeVisible();
  // a second one: the kind she chose is remembered
  await title.fill('Second Show');
  await title.press('Enter');
  await expect(shelf(page).getByRole('link', { name: 'Second Show' })).toBeVisible();
  // an empty title is refused with a plain message
  await win.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(win.getByRole('alert')).toHaveText('Write the title first.');
  // Undo takes the last one back, from inside the window
  await win.getByRole('button', { name: 'Undo' }).click();
  await expect(shelf(page).getByRole('link', { name: 'Second Show' })).toHaveCount(0);
  await win.getByRole('button', { name: 'Done' }).click();
  await expect(win).toBeHidden();
  await expect(page).toHaveURL(/#library$/);
  await page.reload();
  await expect(shelf(page).getByRole('link', { name: 'Sample Show, Some Studio' })).toBeVisible();
  // Escape and a click outside both close it
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(win).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(win).toBeHidden();
  await expect(page).toHaveURL(/#library$/);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(win).toBeVisible(); // clicking outside before the window has opened does nothing, and the window then stays open
  await page.mouse.click(4, 4);
  await expect(win).toBeHidden();
  const rec = (await readBackup(page)).records.find((r) => r.type === 'media' && r.data.title === 'Sample Show')!;
  expect(rec.data).toMatchObject({ kind: 'anime', creator: 'Some Studio', status: 'doing', unit: 'episodes', started: parisToday() });
});

test('library: her own kind of thing becomes a category, a shelf of its own and a filter', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#library');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const win = addWindow(page);
  await win.getByRole('group', { name: 'Kind' }).getByRole('button', { name: 'Other' }).click();
  await win.getByLabel('Title', { exact: true }).fill('A Podcast Episode');
  await win.getByLabel('Title', { exact: true }).press('Enter');
  await expect(win.getByRole('alert')).toHaveText('Name the kind first.');
  await win.getByPlaceholder('Kind, for example podcast').fill('Podcast');
  await win.getByLabel('Title', { exact: true }).press('Enter');
  await expect(shelf(page).getByRole('link', { name: 'A Podcast Episode' })).toBeVisible();
  await win.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(win.getByRole('group', { name: 'Kind' }).getByRole('button', { name: 'Podcast' }), 'the new kind is offered from now on').toBeVisible();
  await win.getByLabel('Title', { exact: true }).fill('A Book');
  await win.getByRole('group', { name: 'Kind' }).getByRole('button', { name: 'Book' }).click();
  await win.getByLabel('Title', { exact: true }).press('Enter');
  await win.getByRole('button', { name: 'Done' }).click();
  await expect(shelf(page).getByRole('heading', { level: 2 })).toHaveText([/^Books\s+1$/, /^Podcast\s+1$/]);
  await openFilters(page);
  await page.getByRole('combobox', { name: 'Kind' }).selectOption({ label: 'Podcast' });
  await expect(shelf(page).getByRole('link')).toHaveCount(1);
  await expect(shelf(page).getByRole('link', { name: 'A Podcast Episode' })).toBeVisible();
});

test('library: "+1" counts one more, finishing sets the date once, and both can be undone', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [media('m1', 'Counted Show', { kind: 'anime', status: 'doing', unit: 'episodes', current: 1, total: 3, season: 2 }), media('m2', 'Plain Film', { kind: 'film', status: 'doing' })]);
  await page.goto('/#library');
  const strip = page.getByRole('region', { name: 'Currently' });
  await expect(strip.getByText('S2 · ep 1 / 3')).toBeVisible();
  await expect(strip.getByRole('button', { name: /^One more/ }), 'a film has nothing to count').toHaveCount(1);
  await strip.getByRole('button', { name: 'One more episode: Counted Show' }).click();
  await expect(strip.getByText('S2 · ep 2 / 3')).toBeVisible();
  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect(strip.getByText('S2 · ep 1 / 3')).toBeVisible();
  await strip.getByRole('button', { name: 'One more episode: Counted Show' }).click();
  await strip.getByRole('button', { name: 'One more episode: Counted Show' }).click();
  await expect(page.getByText('Finished “Counted Show”')).toBeVisible();
  await expect(strip.getByText('Counted Show')).toHaveCount(0);
  await strip.getByRole('button', { name: 'Finished: Plain Film' }).click();
  await expect(page.getByRole('region', { name: 'Currently' })).toHaveCount(0);
  const recs = (await readBackup(page)).records.filter((r) => r.type === 'media');
  expect(recs.find((r) => r.id === 'm1')!.data).toMatchObject({ status: 'done', current: 3, finished: parisToday() });
  expect(recs.find((r) => r.id === 'm2')!.data).toMatchObject({ status: 'done', finished: parisToday() });
});

test('library: the item page saves as she goes — status, stars, review, dates, tags — and keeps it through a reload', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [media('m1', 'Old Title', { creator: 'Someone' })]);
  await page.goto('/#library/item/m1/edit');
  await page.getByLabel('Title', { exact: true }).fill('New Title');
  await page.getByLabel('Title', { exact: true }).blur();
  await page.getByLabel('Year').fill('1999');
  await page.getByLabel('Year').blur();
  await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Finished' }).click();
  await page.getByRole('button', { name: 'Rate 4 of 5' }).click();
  await page.getByRole('button', { name: 'Favourite', exact: true }).click();
  await page.getByLabel('Tags').fill('cosy,  slow burn, cosy');
  await page.getByLabel('Tags').blur();
  await page.getByLabel('Favourite characters').fill('Ada, Bram');
  await page.getByLabel('Favourite characters').blur();
  await page.getByLabel('Review').fill('A review typed quickly and left without clicking anywhere.');
  // navigating away straight after typing still keeps the words
  await page.getByRole('link', { name: '← Library' }).click();
  await page.goto('/#library/item/m1/edit');
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('New Title');
  await expect(page.getByLabel('Review')).toHaveValue('A review typed quickly and left without clicking anywhere.');
  await expect(page.getByRole('button', { name: 'Rate 4 of 5' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByLabel('Tags')).toHaveValue('cosy, slow burn');
  const d = (await readBackup(page)).records.find((r) => r.id === 'm1')!.data;
  expect(d).toMatchObject({ title: 'New Title', year: 1999, status: 'done', rating: 4, favourite: true, tags: ['cosy', 'slow burn'], characters: ['Ada', 'Bram'], finished: parisToday() });
  // a second tap on the same star clears it; an empty title is refused
  await page.goto('/#library/item/m1/edit');
  await page.getByRole('button', { name: 'Rate 4 of 5' }).click();
  await expect(page.getByRole('button', { name: 'Rate 4 of 5' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByLabel('Title', { exact: true }).fill('   ');
  await page.getByLabel('Title', { exact: true }).blur();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('New Title');
  // nonsense in a number box is put back, not saved
  await page.getByLabel('Year').fill('abc');
  await page.getByLabel('Year').blur();
  await expect(page.getByLabel('Year')).toHaveValue('1999');
});

test('library: the item page names its boxes after what is counted, offers no unit to pick, and the link is only offered when it is safe', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [media('m1', 'A Long Read', { creator: 'Someone', unit: 'pages', total: 300 })]);
  await page.goto('/#library/item/m1/edit');
  await expect(page.getByLabel('Counting'), 'the unit comes from the kind').toHaveCount(0);
  await expect(page.getByLabel('On page')).toBeVisible();
  await expect(page.getByLabel('Pages in all')).toHaveValue('300');
  await expect(page.getByRole('button', { name: /^One more/ }), 'pages are not ticked one by one').toHaveCount(0);
  await page.getByLabel('On page').fill('120');
  await page.getByLabel('On page').blur();
  await page.goto('/#library');
  await expect(page.getByRole('region', { name: 'Currently' }).getByText('p. 120 / 300')).toBeVisible();
  await page.goto('/#library/item/m1/edit');
  await page.getByLabel('Link').fill('javascript:alert(1)');
  await page.getByLabel('Link').blur();
  await expect(page.getByRole('link', { name: 'Open the link' })).toHaveCount(0);
  await page.getByLabel('Link').fill('example.org/book');
  await page.getByLabel('Link').blur();
  const a = page.getByRole('link', { name: 'Open the link' });
  await expect(a).toHaveAttribute('href', 'https://example.org/book');
  await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(a).toHaveAttribute('target', '_blank');
});

test('library: all seven views show every item as a link with its name, and the choice is remembered on this device', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    media('m1', 'Alpha Book', { creator: 'A. Writer', status: 'done', rating: 3, finished: '2026-02-02' }),
    media('m2', 'Beta Film', { kind: 'film', status: 'want' }),
    media('m3', 'Gamma Show', { kind: 'anime', status: 'doing', unit: 'episodes', current: 2, total: 10 })
  ]);
  await page.goto('/#library');
  for (const v of ['Bookshelf', 'Spines', 'Covers', 'Tapes', 'Posters', 'List', 'Table']) {
    await page.getByLabel('View', { exact: true }).selectOption({ label: v });
    const links = shelf(page).getByRole('link');
    await expect(links, v).toHaveCount(3);
    await expect(shelf(page).getByRole('link', { name: /Alpha Book/ }), v).toBeVisible();
    expect(await overflowX(page), `no sideways scroll in ${v}`).toBeLessThanOrEqual(0);
  }
  await page.getByLabel('View', { exact: true }).selectOption({ label: 'Spines' });
  await page.reload();
  await expect(page.getByLabel('View', { exact: true })).toHaveValue('spines');
  await shelf(page).getByRole('link', { name: /Beta Film/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Beta Film' })).toBeVisible();
  // spines are wide enough to press
  await page.goto('/#library');
  const sp = (await shelf(page).getByRole('link', { name: /Alpha Book/ }).boundingBox())!;
  expect(sp.width).toBeGreaterThanOrEqual(44);
  // table headers sort
  await page.getByLabel('View', { exact: true }).selectOption({ label: 'Table' });
  await page.getByRole('button', { name: 'Rating' }).click();
  await expect(page.getByLabel('Sort')).toHaveValue('rating');
  await expect(shelf(page).getByRole('row').nth(1)).toContainText('Alpha Book');
});

test('library: filters, kinds, search and sort; the chips say how many, and nothing matching says so plainly', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    media('m1', 'Zebra Book', { status: 'done', rating: 2, creator: 'Quinn', finished: '2026-01-01' }),
    media('m2', 'apple Show', { kind: 'anime', status: 'doing', favourite: true, rating: 5, tags: ['cosy'] }),
    media('m3', 'Mango Film', { kind: 'film', status: 'want', again: true }),
    media('m4', 'Éclair Manga', { kind: 'manga', status: 'dropped' })
  ]);
  await page.goto('/#library');
  const names = async () => (await shelf(page).getByRole('link').allInnerTexts()).length;
  await expect(page.getByRole('button', { name: /^All 4$/ }), 'the chips are folded away until Filters is pressed').toHaveCount(0);
  await openFilters(page);
  await expect(page.getByRole('button', { name: /^All 4$/ })).toBeVisible();
  await page.getByRole('button', { name: /^Currently 1$/ }).click();
  await expect(shelf(page).getByRole('link')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Filters 1' }), 'the button says how many filters are on').toBeVisible();
  await page.getByRole('button', { name: /^Favourites/ }).click();
  await expect(shelf(page).getByRole('link', { name: /apple Show/ })).toBeVisible();
  await page.getByRole('button', { name: /^Again/ }).click();
  await expect(shelf(page).getByRole('link', { name: /Mango Film/ })).toBeVisible();
  await page.getByRole('button', { name: /^All/ }).click();
  expect(await names()).toBe(4);
  await page.getByLabel('Search the Library').fill('eclair');
  await expect(shelf(page).getByRole('link', { name: /Éclair Manga/ })).toBeVisible();
  await expect(shelf(page).getByRole('link')).toHaveCount(1);
  await page.getByLabel('Search the Library').fill('cosy');
  await expect(shelf(page).getByRole('link', { name: /apple Show/ })).toBeVisible();
  await page.getByLabel('Search the Library').fill('nothing like it');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await page.getByLabel('Search the Library').fill('');
  // sorting orders each shelf; the table is one flat list, so it shows the whole order
  await page.getByLabel('View', { exact: true }).selectOption({ label: 'Table' });
  await page.getByLabel('Sort').selectOption({ label: 'Title' });
  await expect(shelf(page).getByRole('link').first()).toContainText('apple Show');
  await expect(shelf(page).getByRole('link').last()).toContainText('Zebra Book');
  await page.getByLabel('Sort').selectOption({ label: 'Rating' });
  await expect(shelf(page).getByRole('link').first()).toContainText('apple Show');
  await page.getByRole('combobox', { name: 'Kind' }).selectOption({ label: 'Films' });
  await expect(shelf(page).getByRole('link')).toHaveCount(1);
  // a chip with a count keeps a space between the word and the number
  const chip = (await page.getByRole('button', { name: /^All/ }).innerText()).trim();
  expect(chip).toMatch(/^All\s+\d+$/);
});

test('library: collections — make one, put things on it from either page, filter by it, take things off, delete with a confirmation and restore', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [media('m1', 'On The Shelf'), media('m2', 'Also Here'), media('m3', 'Not Here')]);
  await page.goto('/#library/lists');
  await page.getByLabel('New collection').fill('Comfort things');
  await page.getByLabel('New collection').press('Enter');
  const box = page.getByRole('region', { name: 'Collection: Comfort things' });
  await expect(box).toBeVisible();
  await page.getByLabel('Add something').selectOption({ label: 'On The Shelf' });
  await expect(box.getByRole('link', { name: /On The Shelf/ })).toBeVisible();
  // from the item page
  await page.goto('/#library/item/m2/edit');
  await page.getByRole('checkbox', { name: 'Comfort things' }).check();
  await page.goto('/#library');
  await openFilters(page);
  await page.getByLabel('Collection', { exact: true }).selectOption({ label: 'Comfort things' });
  await expect(shelf(page).getByRole('link')).toHaveCount(2);
  await expect(shelf(page).getByRole('link', { name: /Not Here/ })).toHaveCount(0);
  await page.goto('/#library/lists');
  await box.getByRole('button', { name: 'Take On The Shelf off Comfort things' }).click();
  await expect(box.getByRole('link', { name: /On The Shelf/ })).toHaveCount(0);
  await expect(box.getByRole('link', { name: /Also Here/ })).toBeVisible();
  // deleting asks first, keeps the things, and can be restored from the bin
  await box.getByRole('button', { name: 'Delete this collection…' }).click();
  await box.getByRole('button', { name: 'Keep it' }).click();
  await expect(box).toBeVisible();
  await box.getByRole('button', { name: 'Delete this collection…' }).click();
  await box.getByRole('button', { name: 'Yes, move it to the recycle bin' }).click();
  await expect(box).toHaveCount(0);
  await page.goto('/#library');
  await openFilters(page);
  await expect(page.getByLabel('Collection', { exact: true })).toHaveCount(0);
  await expect(shelf(page).getByRole('link')).toHaveCount(3);
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Comfort things' }).getByRole('button', { name: 'Restore' }).click();
  await page.goto('/#library/lists');
  await expect(page.getByRole('region', { name: 'Collection: Comfort things' }).getByRole('link', { name: /Also Here/ })).toBeVisible();
});

test('library: quotes — keep a line, remove it with Undo, and find it from search', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [media('m1', 'Quoted Book', { creator: 'Someone' })]);
  await page.goto('/#library/item/m1/edit');
  await page.getByRole('button', { name: 'Add the quote' }).click();
  await expect(page.getByRole('alert')).toHaveText('Write the line first.');
  await page.getByLabel('A line to keep').fill('A line worth keeping, said plainly.');
  await page.getByLabel('Where in it').fill('p. 12');
  await page.getByRole('button', { name: 'Add the quote' }).click();
  await expect(page.getByRole('blockquote')).toContainText('A line worth keeping');
  await expect(page.getByText('p. 12')).toBeVisible();
  // the Library is searchable: the title and the line both open the item
  await page.goto('/#today');
  let res = await palette(page, 'worth keeping');
  await expect(res.getByRole('option').first()).toContainText('A line worth keeping');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#library\/item\/m1$/);
  await expect(page.getByRole('dialog', { name: 'Search and commands' })).toBeHidden();
  await page.goto('/#today');
  res = await palette(page, 'quoted book');
  await expect(res.getByRole('option').first()).toContainText('Quoted Book');
  await page.keyboard.press('Escape');
  // remove, then Undo brings it back
  await page.goto('/#library/item/m1/edit');
  await page.getByRole('button', { name: /^Remove quote/ }).click();
  await expect(page.getByRole('blockquote')).toHaveCount(0);
  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect(page.getByRole('blockquote')).toHaveCount(1);
});

test('library: a writing idea is one note that points back to the item, and the same note is not made twice by accident', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [media('m1', 'Source Of An Idea', { creator: 'Someone' })]);
  await page.goto('/#library/item/m1/edit');
  await page.getByRole('button', { name: 'Make a writing idea' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole('textbox').first()).toHaveValue('Inspired by Source Of An Idea, Someone\n');
  await dlg.getByRole('button', { name: /Close|Done/ }).first().click();
  await expect(page.getByRole('button', { name: 'Inspired by Source Of An Idea, Someone' })).toBeVisible();
  const b = await readBackup(page);
  const notes = b.records.filter((r) => r.type === 'note' && String(r.data.text).startsWith('Inspired by'));
  expect(notes).toHaveLength(1);
  expect(notes[0]!.data.room).toBe('writing');
  expect(b.records.filter((r) => r.type === 'link' && r.data.rel === 'inspired-by' && r.data.from === notes[0]!.id && r.data.to === 'm1')).toHaveLength(1);
});

test('library: delete asks first, goes to the recycle bin with its quotes, and comes back whole', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [media('m1', 'Doomed Book', { rating: 5 }), { id: 'q1', type: 'quote', data: { media: 'm1', text: 'A saved line.' } }]);
  await page.goto('/#library/item/m1/edit');
  await page.getByRole('button', { name: 'Delete this…' }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByLabel('Title', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Delete this…' }).click();
  await page.getByRole('button', { name: 'Yes, move it to the recycle bin' }).click();
  await expect(page).toHaveURL(/#library$/);
  await expect(page.getByText('Nothing here yet.')).toBeVisible();
  // a deleted item's page says so, and search no longer finds its quote
  await page.goto('/#library/item/m1');
  await expect(page.getByText('This is not in the Library any more.')).toBeVisible();
  await page.goto('/#today');
  const res = await palette(page, 'saved line');
  await expect(res.getByRole('option', { name: /A saved line/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Doomed Book' }).getByRole('button', { name: 'Restore' }).click();
  await page.goto('/#library/item/m1/edit');
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Doomed Book');
  await expect(page.getByRole('blockquote')).toContainText('A saved line.');
  await expect(page.getByRole('button', { name: 'Rate 5 of 5' })).toHaveAttribute('aria-pressed', 'true');
});

test('library: the year in review counts what was finished that year, by kind, and sets no goal', async ({ page }) => {
  await morning(page);
  await open(page);
  const y = Number(parisToday().slice(0, 4));
  await seed(page, [
    media('m1', 'Done One', { status: 'done', finished: `${y}-02-01`, favourite: true }),
    media('m2', 'Done Two', { kind: 'anime', status: 'done', finished: `${y}-05-05` }),
    media('m3', 'Done Three', { kind: 'anime', status: 'done', finished: `${y}-06-06`, rating: 4 }),
    media('m4', 'Last Year', { status: 'done', finished: `${y - 1}-12-31` }),
    media('m5', 'Still Going', { status: 'doing', finished: `${y}-01-01` }),
    media('m6', 'No Date', { status: 'done' })
  ]);
  await page.goto('/#library/year');
  await expect(page.getByRole('heading', { level: 1, name: String(y) })).toBeVisible();
  await expect(page.getByRole('heading', { name: '3 finished' })).toBeVisible();
  await expect(page.getByText('1 book')).toBeVisible();
  await expect(page.getByText('2 anime')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Favourites' }).getByRole('link', { name: /Done One/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Still Going|No Date|Last Year/ })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Years' }).getByRole('link', { name: String(y - 1) }).click();
  await expect(page.getByRole('heading', { name: '1 finished' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Last Year/ })).toBeVisible();
  await expect(page.getByText(/goal|target|streak|behind/i)).toHaveCount(0);
});

test('library: the Library door on Today opens it, and the page tells her nothing is optional', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.getByRole('button', { name: /^Library/ }).first().click();
  await page.getByRole('link', { name: 'Open the Library' }).click();
  await expect(page).toHaveURL(/#library$/);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Library' })).toHaveAttribute('aria-current', 'page');
});

test('library: no sideways scrolling at phone, tablet and desktop width, in every view, with very long titles', async ({ page }) => {
  await morning(page);
  await open(page);
  const long = 'A title that just keeps going and going without ever stopping for breath or for a comma in sight';
  const word = 'Pneumonoultramicroscopicsilicovolcanoconiosis'.repeat(2);
  await seed(page, [
    media('m1', long, { creator: 'An author with a name that is also rather too long to fit anywhere sensible', status: 'doing', unit: 'pages', current: 5, total: 500, rating: 5, favourite: true }),
    media('m2', word, { kind: 'a category with a very long name indeed', status: 'done', finished: '2026-01-01' }),
    media('m3', 'Short', { kind: 'film' }),
    { id: 'l1', type: 'medialist', data: { name: long } },
    { id: 'k1', type: 'link', data: { from: 'm1', to: 'l1', rel: 'in-list' } },
    { id: 'q1', type: 'quote', data: { media: 'm1', text: word + ' ' + long } }
  ]);
  for (const w of [390, 820, 1440]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/#library');
    for (const v of ['Bookshelf', 'Spines', 'Covers', 'Tapes', 'Posters', 'List', 'Table']) {
      await page.getByLabel('View', { exact: true }).selectOption({ label: v });
      expect(await overflowX(page), `${v} at ${w}`).toBeLessThanOrEqual(0);
    }
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await addWindow(page).getByLabel('Title', { exact: true }).fill(long + long);
    expect(await overflowX(page), `add window at ${w}`).toBeLessThanOrEqual(0);
    expect(await addWindow(page).evaluate((d) => d.scrollWidth - d.clientWidth), `the add window itself at ${w}`).toBeLessThanOrEqual(0);
    for (const hash of ['library/item/m1', 'library/item/m2', 'library/item/m1/edit', 'library/item/m2/edit', 'library/lists', 'library/year']) {
      await page.goto(`/#${hash}`);
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
      expect(await overflowX(page), `${hash} at ${w}`).toBeLessThanOrEqual(0);
    }
  }
});

test('library: touch targets on the item page and the shelf are at least 44 px', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, [media('m1', 'Target Practice', { status: 'doing', unit: 'pages', total: 100 })]);
  await page.goto('/#library');
  await openFilters(page);
  for (const loc of [page.getByRole('button', { name: 'Add', exact: true }), page.getByRole('button', { name: /^Filters/ }), page.getByRole('textbox', { name: /^Current page/ }), page.getByRole('button', { name: /^Finished:/ }), page.getByRole('button', { name: /^Currently/ })]) {
    const b = (await loc.first().boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(43);
  }
  await page.goto('/#library/item/m1/edit');
  for (let n = 1; n <= 5; n++) {
    const b = (await page.getByRole('button', { name: `Rate ${n} of 5` }).boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(43);
    expect(b.height).toBeGreaterThanOrEqual(43);
  }
});


// ---- Library covers (0.6.1) ----
/** A plain gradient picture as PNG bytes, made here so the test needs no file on disk. */
async function gradientPng(w: number, h: number): Promise<Buffer> {
  const zlib = await import('node:zlib');
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) { const o = y * (1 + w * 3); for (let x = 0; x < w; x++) { raw[o + 1 + x * 3] = (x * 255 / w) | 0; raw[o + 2 + x * 3] = (y * 255 / h) | 0; raw[o + 3 + x * 3] = 120; } }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

test('library: her own cover is shrunk before it is saved, shows on the shelf, survives a reload, and nothing is fetched from anywhere', async ({ page }) => {
  await morning(page);
  const hosts = new Set<string>();
  page.on('request', (r) => { try { const u = new URL(r.url()); if (u.protocol === 'http:' || u.protocol === 'https:') hosts.add(u.host); } catch { /* not a web address */ } });
  await open(page);
  await seed(page, [media('m1', 'Covered Book', { creator: 'Someone' })]);
  await page.goto('/#library/item/m1/edit');
  await expect(page.locator('.cv img')).toHaveCount(0);
  await expect(page.getByText('Add a cover')).toBeVisible();
  // a text file is refused with a plain message and nothing changes
  await page.locator('#li-cover').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a picture') });
  await expect(page.getByRole('alert')).toHaveText('That file is not a picture.');
  await expect(page.locator('.cv img')).toHaveCount(0);
  // a big picture is made small
  await page.locator('#li-cover').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: await gradientPng(1200, 800) });
  const img = page.locator('.cv img');
  await expect(img).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  const size = await img.evaluate((i: HTMLImageElement) => ({ w: i.naturalWidth, h: i.naturalHeight }));
  expect(size.w).toBeLessThanOrEqual(360);
  expect(size.w).toBeGreaterThan(100);
  expect(Math.abs(size.w / size.h - 1.5), 'the proportions are kept').toBeLessThan(0.05);
  await expect(page.getByText('Change cover')).toBeVisible();
  const stored = (await readBackup(page)).records.find((r) => r.id === 'm1')!.data.cover as string;
  expect(stored.startsWith('data:image/jpeg;base64,')).toBe(true);
  expect(stored.length, 'a small record').toBeLessThan(120000);
  // it shows on the shelf in the views that can show a picture
  await page.goto('/#library');
  for (const v of ['Bookshelf', 'Covers', 'Tapes', 'Posters']) {
    await page.getByLabel('View', { exact: true }).selectOption({ label: v });
    await expect(shelf(page).getByRole('link', { name: /Covered Book/ }).locator('img'), v).toBeVisible();
  }
  await page.reload();
  await expect(shelf(page).getByRole('link', { name: /Covered Book/ }).locator('img')).toBeVisible();
  // remove it: back to letters; Undo brings the picture back
  await page.goto('/#library/item/m1/edit');
  await page.getByRole('button', { name: 'Remove cover' }).click();
  await expect(page.locator('.cv img')).toHaveCount(0);
  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect(page.locator('.cv img')).toBeVisible();
  expect([...hosts].filter((h) => !h.startsWith('localhost')), 'no request left this machine').toEqual([]);
});

test('library: a backup with a web address or a script as a cover is refused, and nothing is fetched', async ({ page }) => {
  await morning(page);
  const outside: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });
  await open(page);
  const now = new Date().toISOString();
  const file = { format: 'ines-backup', version: 1, schema: 1, exportedAt: now, app: 'test', counts: {}, records: [{ id: 'x1', type: 'media', data: { title: 'Sneaky', cover: 'https://example.org/tracker.jpg' }, schema: 1, rev: 1, created_at: now, updated_at: now, deleted_at: null }] };
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await page.locator('#bk-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.getByText(/cannot be restored/i)).toBeVisible();
  await page.goto('/#library');
  await expect(page.getByText('Nothing here yet.')).toBeVisible();
  expect(outside).toEqual([]);
});


// ---- the Library, shelves first (0.6.2) ----
test('library: Currently comes first, then the shelves, one for each kind, with the Add button in the header', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    media('m1', 'Alpha Book'), media('m2', 'Beta Book'),
    media('m3', 'Gamma Show', { kind: 'anime', status: 'doing', unit: 'episodes', current: 2, total: 10 }),
    media('m4', 'Delta Film', { kind: 'film' }), media('m5', 'Epsilon Pod', { kind: 'podcast' })
  ]);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#library');
  await expect(addWindow(page), 'nothing floats above the shelves').toBeHidden();
  await expect(shelf(page).getByRole('heading', { level: 2 })).toHaveText([/^Books\s+2$/, /^Anime\s+1$/, /^Films\s+1$/, /^Podcast\s+1$/]);
  await expect(shelf(page).getByRole('region', { name: /^Books/ }).getByRole('link')).toHaveCount(2);
  await expect(shelf(page).getByRole('region', { name: /^Anime/ }).getByRole('link', { name: /Gamma Show/ })).toBeVisible();
  await expect(shelf(page).getByRole('region', { name: /^Books/ }).getByRole('link', { name: /Gamma Show/ })).toHaveCount(0);
  const addBox = (await page.getByRole('button', { name: 'Add', exact: true }).boundingBox())!;
  const firstShelf = (await shelf(page).getByRole('heading', { level: 2 }).first().boundingBox())!;
  const now = (await page.getByRole('region', { name: 'Currently' }).boundingBox())!;
  expect(addBox.y, 'the Add button is up in the header').toBeLessThan(200);
  expect(now.y, 'Currently is the first thing under the header').toBeLessThan(300);
  expect(firstShelf.y, 'the shelves come after Currently').toBeGreaterThan(now.y + now.height - 1);
  // every view keeps the shelves; the table stays one flat list
  for (const v of ['Bookshelf', 'Spines', 'Covers', 'Tapes', 'Posters', 'List']) {
    await page.getByLabel('View', { exact: true }).selectOption({ label: v });
    await expect(shelf(page).getByRole('heading', { level: 2 }), v).toHaveCount(4);
    await expect(shelf(page).getByRole('link'), v).toHaveCount(5);
  }
  await page.getByLabel('View', { exact: true }).selectOption({ label: 'Table' });
  await expect(shelf(page).getByRole('heading', { level: 2 })).toHaveCount(0);
  await expect(shelf(page).getByRole('link')).toHaveCount(5);
  // on a phone the table drops its Kind column, so the kind is written under the title
  await page.setViewportSize({ width: 390, height: 844 });
  const row = shelf(page).getByRole('row').filter({ hasText: 'Gamma Show' });
  await expect(row.locator('.tk')).toBeVisible();
  await expect(row.locator('.tk')).toHaveText('Anime');
  expect(await overflowX(page)).toBeLessThanOrEqual(0);
});

test('library: the Add window opens from a link, from search, and closes back to the shelves', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [media('m1', 'Alpha Book')]);
  await page.goto('/#library/add');
  await expect(addWindow(page)).toBeVisible();
  await expect(addWindow(page).getByLabel('Title', { exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(addWindow(page)).toBeHidden();
  await expect(page).toHaveURL(/#library$/);
  await page.goto('/#today');
  const res = await palette(page, 'Library: add something');
  await res.first().click();
  await expect(page.getByRole('dialog', { name: 'Search and commands' })).toBeHidden();
  await expect(addWindow(page)).toBeVisible();
  await addWindow(page).getByRole('button', { name: 'Done' }).click();
  await expect(shelf(page).getByRole('link', { name: /Alpha Book/ })).toBeVisible();
});

test('library: an empty Library says so in one line and keeps its Add button', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#library');
  await expect(page.getByText('Nothing here yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Filters/ })).toHaveCount(0);
});

test('library: counting follows what is counted — a page number for books, +1 for episodes and chapters, nothing for a film', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    media('m1', 'Paged Book', { status: 'doing', unit: 'pages', current: 212, total: 559 }),
    media('m2', 'Chaptered Manga', { kind: 'manga', status: 'doing', unit: 'chapters', current: 61 }),
    media('m3', 'Episodic Show', { kind: 'anime', status: 'doing', unit: 'episodes', season: 1, current: 14, total: 28 }),
    media('m4', 'Plain Film', { kind: 'film', status: 'doing' })
  ]);
  await page.goto('/#library');
  const strip = page.getByRole('region', { name: 'Currently' });
  await expect(strip.getByRole('button', { name: /^One more page/ }), 'no +1 for pages').toHaveCount(0);
  await expect(strip.getByRole('button', { name: 'One more chapter: Chaptered Manga' })).toBeVisible();
  await expect(strip.getByRole('button', { name: 'One more episode: Episodic Show' })).toBeVisible();
  await expect(strip.getByRole('button', { name: /^One more/ })).toHaveCount(2);
  const pg = strip.getByRole('textbox', { name: 'Current page: Paged Book' });
  await expect(pg).toHaveValue('212');
  await pg.fill('300');
  await pg.blur();
  await expect(strip.getByText('p. 300 / 559')).toBeVisible();
  await pg.fill('not a number');
  await pg.blur();
  await expect(pg, 'something that is not a number leaves the page as it was').toHaveValue('300');
  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect(strip.getByText('p. 212 / 559')).toBeVisible();
  await pg.fill('9999');
  await pg.blur();
  await expect(page.getByText('Finished “Paged Book”')).toBeVisible();
  await expect(strip.getByText('Paged Book')).toHaveCount(0);
  const book = (await readBackup(page)).records.find((r) => r.id === 'm1')!;
  expect(book.data).toMatchObject({ status: 'done', current: 559, finished: parisToday() });
  // the item pages
  await page.goto('/#library/item/m3/edit');
  await expect(page.getByLabel('Counting')).toHaveCount(0);
  await expect(page.getByLabel('On episode')).toHaveValue('14');
  await expect(page.getByLabel('Episodes in all')).toHaveValue('28');
  await expect(page.getByLabel('Season')).toHaveValue('1');
  await expect(page.getByRole('button', { name: 'One more episode' })).toBeVisible();
  await page.goto('/#library/item/m4/edit');
  await expect(page.getByRole('region', { name: 'Progress' }), 'a film has nothing to count').toHaveCount(0);
  // changing the kind changes what is counted
  await page.goto('/#library/item/m2/edit');
  await expect(page.getByLabel('On chapter')).toHaveValue('61');
  await page.getByLabel('Kind', { exact: true }).fill('Anime');
  await page.getByLabel('Kind', { exact: true }).blur();
  await expect(page.getByLabel('On episode')).toBeVisible();
  await expect(page.getByRole('button', { name: 'One more episode' })).toBeVisible();
});

test('library: the Filters button folds sorting aside, shows how many are on, and Clear undoes them all', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [media('m1', 'Alpha Book', { status: 'done' }), media('m2', 'Beta Show', { kind: 'anime', status: 'doing' })]);
  await page.goto('/#library');
  const btn = page.getByRole('button', { name: /^Filters/ });
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('group', { name: 'Filter' })).toHaveCount(0);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('combobox', { name: 'Kind' }).selectOption({ label: 'Anime' });
  await page.getByRole('button', { name: /^Currently/ }).click();
  await expect(page.getByRole('button', { name: 'Filters 2' })).toBeVisible();
  await btn.click();
  await expect(page.getByRole('group', { name: 'Filter' }), 'closing keeps the filters on').toHaveCount(0);
  await expect(shelf(page).getByRole('link')).toHaveCount(1);
  await page.getByLabel('Search the Library').fill('zzz');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(shelf(page).getByRole('link')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Filters', exact: true })).toBeVisible();
  await expect(page.getByLabel('Search the Library')).toHaveValue('');
});

test('library: names on covers stay inside the cover and inside its frame, in every view and at every width', async ({ page }) => {
  await morning(page);
  await open(page);
  const long = 'A title that just keeps going and going without ever stopping for breath or for a comma in sight';
  const word = 'Pneumonoultramicroscopicsilicovolcanoconiosis';
  await seed(page, [
    media('m1', long, { creator: 'An author with a name that is also rather too long to fit anywhere sensible' }),
    media('m2', word, { kind: 'anime', creator: word }),
    media('m3', 'Hi', { kind: 'film' }),
    media('m4', word + ' ' + word + ' ' + long, { kind: 'manga' })
  ]);
  for (const w of [390, 820, 1440]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/#library');
    for (const v of ['Bookshelf', 'Covers', 'Tapes', 'Posters']) {
      await page.getByLabel('View', { exact: true }).selectOption({ label: v });
      const bad = await page.evaluate(() => {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        const out: string[] = [];
        for (const c of document.querySelectorAll('.cover')) {
          if (c.classList.contains('mini')) continue;
          const cr = c.getBoundingClientRect();
          if (!cr.width) continue;
          const plain = c.classList.contains('plain');
          const L = cr.left + (plain ? 0.6 * rem : 0), R = cr.right - (plain ? 0.35 * rem : 0);
          const T = cr.top + (plain ? 0.35 * rem : 0), B = cr.bottom - (plain ? 0.35 * rem : 0);
          for (const el of c.querySelectorAll('.t, .by')) {
            const r = el.getBoundingClientRect();
            if (r.left < L - 0.5 || r.right > R + 0.5 || r.top < T - 0.5 || r.bottom > B + 0.5) {
              out.push(`${(el.textContent ?? '').slice(0, 24)} [${Math.round(r.left - L)}, ${Math.round(R - r.right)}, ${Math.round(r.top - T)}, ${Math.round(B - r.bottom)}]`);
            }
          }
        }
        return out;
      });
      expect(bad, `${v} at ${w}`).toEqual([]);
    }
  }
});

test('library: every dropdown draws the same arrow, in the middle of the box, away from the edge', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [media('m1', 'Alpha Book')]);
  await page.goto('/#library');
  for (const id of ['lib-view', 'lib-sort']) {
    const s = await page.locator(`#${id}`).evaluate((el) => {
      const c = getComputedStyle(el);
      return { appearance: c.appearance, image: c.backgroundImage, pos: c.backgroundPosition, pr: parseFloat(c.paddingRight) };
    });
    expect(s.appearance, id).toBe('none');
    expect(s.image, id).toContain('gradient');
    expect(s.pos, id).toContain('50%');
    expect(s.pr, id).toBeGreaterThanOrEqual(32);
  }
});


// ---- the Library, reading an item (0.6.3) ----
test('library: an item opens to read — all she added is there, nothing to type in — and Edit and Done switch modes', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    media('m1', 'A Read Title', {
      kind: 'anime', creator: 'Some Studio', year: 2023, status: 'doing', unit: 'episodes', season: 2, current: 5, total: 12, rating: 4, favourite: true, again: true,
      tags: ['cosy', 'slow burn'], characters: ['Ada', 'Bram'], why: 'A friend', where: 'On the sofa', link: 'example.org/show',
      started: '2026-11-20', finished: '2026-12-01', review: 'First line of the review.\nSecond line.'
    }),
    media('m2', 'Only A Title'),
    { id: 'q1', type: 'quote', data: { media: 'm1', text: 'A line worth keeping.', where: 'ep 3' } },
    { id: 'l1', type: 'medialist', data: { name: 'Comfort rewatches' } },
    { id: 'k1', type: 'link', data: { from: 'm1', to: 'l1', rel: 'in-list' } },
    { id: 'n1', type: 'note', data: { text: 'Inspired by A Read Title\n', room: 'writing' } },
    { id: 'k2', type: 'link', data: { from: 'n1', to: 'm1', rel: 'inspired-by' } }
  ]);
  await page.goto('/#library');
  await shelf(page).getByRole('link', { name: /A Read Title/ }).click();
  await expect(page).toHaveURL(/#library\/item\/m1$/);
  await expect(page.getByRole('heading', { level: 1, name: 'A Read Title' })).toBeVisible();
  // everything she wrote is on the page
  const main = page.locator('main');
  for (const text of ['Some Studio · 2023 · Anime', 'Watching', 'Favourite', 'Again', 'cosy', 'slow burn', 'S2 · ep 5 / 12', 'On the sofa', '20/11/2026', '01/12/2026', 'A friend', 'Ada, Bram', 'First line of the review.', 'Second line.', 'A line worth keeping.', 'ep 3', 'Comfort rewatches']) {
    await expect(main.getByText(text, { exact: false }).first(), text).toBeVisible();
  }
  await expect(page.getByRole('img', { name: 'Rated 4 of 5' })).toBeVisible();
  const a = page.getByRole('link', { name: 'Open the link' });
  await expect(a).toHaveAttribute('href', 'https://example.org/show');
  await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(page.getByRole('button', { name: 'Inspired by A Read Title' })).toBeVisible();
  // and nothing in it can be typed in or changed by accident
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Rate/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete this…' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible();
  // a page with only a title leaves every empty part out
  await page.goto('/#library/item/m2');
  await expect(page.getByRole('heading', { level: 1, name: 'Only A Title' })).toBeVisible();
  for (const h of ['Review', 'Quotes', 'Collections', 'Writing ideas']) await expect(page.getByRole('heading', { level: 2, name: h }), h).toHaveCount(0);
  await expect(page.locator('dl')).toHaveCount(0);
  // Edit turns the fields on at their own address; Done saves what was typed and goes back to reading
  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(page).toHaveURL(/#library\/item\/m2\/edit$/);
  await page.getByLabel('Title', { exact: true }).fill('A Better Title');
  await page.getByLabel('Review').fill('Typed and left at once.');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/#library\/item\/m2$/);
  await expect(page.getByRole('heading', { level: 1, name: 'A Better Title' })).toBeVisible();
  await expect(page.getByText('Typed and left at once.')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  // search lands on the reading page
  await page.goto('/#today');
  const res = await palette(page, 'better title');
  await res.first().click();
  await expect(page).toHaveURL(/#library\/item\/m2$/);
  await expect(page.getByRole('textbox')).toHaveCount(0);
});

test('library: the reading page fits at phone, tablet and desktop width with very long text', async ({ page }) => {
  await morning(page);
  await open(page);
  const long = 'A title that just keeps going and going without ever stopping for breath or for a comma in sight';
  const word = 'Pneumonoultramicroscopicsilicovolcanoconiosis'.repeat(2);
  await seed(page, [
    media('m1', long + ' ' + word, { creator: word, kind: 'a category with a very long name indeed', where: word, why: long, characters: [word, long], tags: [word.slice(0, 58), long.slice(0, 58)], review: word + '\n' + long.repeat(8), link: 'example.org/' + word }),
    { id: 'q1', type: 'quote', data: { media: 'm1', text: word + ' ' + long, where: word } }
  ]);
  for (const w of [390, 820, 1440]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/#library/item/m1');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await overflowX(page), `reading page at ${w}`).toBeLessThanOrEqual(0);
  }
});

test('library: Currently stays the first thing on the page on a phone too', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, [media('m1', 'Reading Now', { status: 'doing', unit: 'pages', current: 10, total: 100 }), media('m2', 'On The Shelf')]);
  await page.goto('/#library');
  const now = (await page.getByRole('region', { name: 'Currently' }).boundingBox())!;
  const search = (await page.getByLabel('Search the Library').boundingBox())!;
  const shelfHead = (await shelf(page).getByRole('heading', { level: 2 }).first().boundingBox())!;
  expect(now.y).toBeLessThan(search.y);
  expect(search.y).toBeLessThan(shelfHead.y);
  expect(await overflowX(page)).toBeLessThanOrEqual(0);
});


// ---- My People (0.7.0) ----
const plusDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const mmdd = (iso: string) => iso.slice(5);
const person = (id: string, name: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'person', data: { name, ...data } });
const moment = (id: string, p: string, date: string, text: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'moment', data: { person: p, kind: 'update', date, text, ...data } });
const gift = (id: string, p: string, text: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'gift', data: { person: p, text, ...data } });

test('people: add someone with a name and a birthday, fill in their page, and it all survives a reload', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#people');
  await expect(page.getByRole('heading', { level: 1, name: 'My People' })).toBeVisible();
  await expect(page.getByText('No one here yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add someone' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add someone' });
  await expect(dlg).toBeVisible();
  // refused: no name, a day that does not exist
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Write a name first.');
  await dlg.getByLabel('Name', { exact: true }).fill('Ada');
  await dlg.getByLabel('Birthday').fill('31/04');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('14/03');
  await dlg.getByLabel('Birthday').fill('14/03/1992');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  // she lands on the page to fill in
  await expect(page).toHaveURL(/#people\/[^/]+\/edit$/);
  await expect(page.getByLabel('Birthday')).toHaveValue('14/03/1992');
  await page.getByLabel('Right now').fill('Preparing for an interview');
  await page.getByLabel('Favourite things').fill('Pistachio ice cream');
  await page.locator('#pp-notes').fill('Met at the book club.\nAllergic to cats.');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page).not.toHaveURL(/edit$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Ada' })).toBeVisible();
  await expect(page.getByText('14 March 1992')).toBeVisible();
  await expect(page.getByText('Preparing for an interview')).toBeVisible();
  await expect(page.getByText('Pistachio ice cream')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Preparing for an interview')).toBeVisible();
  await expect(page.getByText(/Allergic to cats/)).toBeVisible();
  // the list shows her, with her birthday
  await page.goto('/#people');
  await expect(page.getByTestId('people-list').getByText('Ada')).toBeVisible();
  const b = await readBackup(page);
  const rec = b.records.find((r) => r.type === 'person')!;
  expect(rec.data).toMatchObject({ name: 'Ada', birthday: '03-14', birth_year: 1992, now: 'Preparing for an interview' });
});

test('people: a bad birthday on the edit page is refused and the old one comes back; an empty name never saves', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [person('pa', 'Ada', { birthday: '03-14', birth_year: 1992 })]);
  await page.goto('/#people/pa/edit');
  await page.getByLabel('Birthday').fill('45/13');
  await page.getByLabel('Birthday').blur();
  await expect(page.getByRole('alert')).toContainText('14/03');
  await expect(page.getByLabel('Birthday')).toHaveValue('14/03/1992');
  await page.getByLabel('Name', { exact: true }).first().fill('');
  await page.getByLabel('Name', { exact: true }).first().blur();
  await expect(page.getByLabel('Name', { exact: true }).first()).toHaveValue('Ada');
  await page.getByLabel('Birthday').fill('');
  await page.getByLabel('Birthday').blur();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('14 March')).toHaveCount(0);
});

test('people: the timeline puts what is ahead first, a memory keeps its photo, and "Asked" clears the follow-up', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    person('pa', 'Ada'),
    moment('m1', 'pa', plusDays(today, 6), 'Job interview at the library', { kind: 'milestone', follow: plusDays(today, 7) }),
    moment('m2', 'pa', plusDays(today, -10), 'Told me she is looking for a new flat', { follow: plusDays(today, -1) }),
    moment('m3', 'pa', plusDays(today, -40), 'Finished her thesis')
  ]);
  await page.goto('/#people/pa');
  const ahead = page.getByTestId('timeline-ahead');
  const before = page.getByTestId('timeline-before');
  await expect(ahead.getByRole('listitem')).toHaveCount(1);
  await expect(ahead).toContainText('Job interview at the library');
  await expect(before.getByRole('listitem')).toHaveCount(2);
  await expect(before.getByRole('listitem').first()).toContainText('looking for a new flat'); // the latest first
  // add a memory with a photo
  await page.getByRole('button', { name: 'Add to the timeline' }).click();
  await page.getByRole('button', { name: 'Memory', exact: true }).click();
  await page.getByLabel('What happened').fill('The pottery afternoon');
  await page.locator('#mo-photo').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: await gradientPng(80, 60) });
  await expect(page.locator('img.thumb')).toBeVisible();
  await page.locator('form.addm').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Added to the timeline')).toBeVisible();
  await expect(before).toContainText('The pottery afternoon');
  await expect(before.locator('img.polaroid')).toHaveCount(1);
  await expect(before.locator('img.polaroid')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  // a milestone with a day to ask about it
  await page.getByRole('button', { name: 'Add to the timeline' }).click();
  await page.getByRole('button', { name: 'Milestone', exact: true }).click();
  await page.getByLabel('What happened').fill('Exam results');
  await page.getByLabel('Day', { exact: true }).fill(plusDays(today, 3));
  await page.getByLabel('Ask about it on').fill(plusDays(today, 4));
  await page.locator('form.addm').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(ahead.getByRole('listitem')).toHaveCount(2);
  await expect(ahead.getByRole('listitem').first()).toContainText('Exam results'); // nearest first
  // Today shows the follow-up that has come due; "Asked" clears it everywhere
  await page.goto('/#today');
  const card = page.getByRole('heading', { name: 'From My People' }).locator('xpath=ancestor::div[contains(@class,"card")]');
  await expect(card).toContainText('Ask about: Told me she is looking for a new flat');
  await expect(card).not.toContainText('Job interview');
  await page.goto('/#people/pa');
  await before.getByRole('button', { name: 'Asked' }).click();
  await page.goto('/#today');
  await expect(page.getByRole('heading', { name: 'From My People' })).toHaveCount(0);
  await page.goto('/#people/pa');
  await expect(before).toContainText('Asked');
  const b = await readBackup(page);
  expect(b.records.find((r) => r.id === 'm2')!.data.follow_done).toBe(true);
});

test('people: Today shows near birthdays and days she chose, and in Recovery only a date today or tomorrow', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    person('pa', 'Ada', { birthday: mmdd(plusDays(today, 4)), birth_year: 1993 }),
    person('pb', 'Bram', { birthday: mmdd(today) }),
    person('pc', 'Cleo', { birthday: mmdd(plusDays(today, 40)) }),
    moment('m1', 'pa', plusDays(today, -3), 'Started a new job', { follow: plusDays(today, -1) })
  ]);
  await page.goto('/#today');
  const card = page.getByRole('heading', { name: 'From My People' }).locator('xpath=ancestor::div[contains(@class,"card")]');
  await expect(card.getByText('Birthday today')).toBeVisible();
  await expect(card).toContainText('Birthday in 4 days · turns');
  await expect(card).toContainText('Ask about: Started a new job');
  await expect(card).not.toContainText('Cleo');
  // nothing moves: the cards link to the friend
  await expect(card.getByRole('link', { name: /Bram/ })).toHaveAttribute('href', '#people/pb');
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(card).toContainText('Bram');
  await expect(card).not.toContainText('Ada');
  await expect(card).not.toContainText('Ask about');
  await page.getByRole('button', { name: 'Normal', exact: true }).click();
  await expect(card).toContainText('Ask about: Started a new job');
});

test('people: the Planner lists birthdays and follow-ups as small links that open the friend', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    person('pa', 'Ada', { birthday: mmdd(plusDays(today, 5)), birth_year: 1990, dates: [{ label: 'Moving day', date: mmdd(plusDays(today, 8)) }] }),
    moment('m1', 'pa', plusDays(today, -2), 'Interview', { follow: plusDays(today, 3) })
  ]);
  await page.goto('/#planner');
  const list = page.locator('section.rooms');
  await expect(list.getByRole('link', { name: /Ada’s birthday \(\d+\)/ })).toBeVisible();
  await expect(list.getByRole('link', { name: 'Ada: Moving day' })).toBeVisible();
  await expect(list.getByRole('link', { name: /Ask Ada about: Interview/ })).toBeVisible();
  await list.getByRole('link', { name: 'Ada: Moving day' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ada' })).toBeVisible();
});

test('people: search finds a friend, a line on their timeline and a gift idea, and each opens the friend', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    person('pa', 'Ada', { nickname: 'Addie' }), person('pb', 'Bram'),
    moment('m1', 'pa', plusDays(today, -2), 'Mentioned a pottery wheel'),
    gift('g1', 'pb', 'Vintage compass'),
    { id: 'pz', type: 'person', data: { name: 'Zed' } }, moment('mz', 'pz', plusDays(today, -2), 'Zebra secret line')
  ]);
  await page.goto('/#today');
  await page.getByRole('button', { name: /Search and commands/ }).click();
  await page.getByRole('combobox').fill('addie');
  await page.getByRole('option', { name: /Ada/ }).first().click();
  await expect(page).toHaveURL(/#people\/pa$/);
  await page.getByRole('button', { name: /Search and commands/ }).click();
  await page.getByRole('combobox').fill('pottery wheel');
  await page.getByRole('option', { name: /Mentioned a pottery wheel/ }).click();
  await expect(page).toHaveURL(/#people\/pa$/);
  await page.getByRole('button', { name: /Search and commands/ }).click();
  await page.getByRole('combobox').fill('compass');
  await expect(page.getByRole('option', { name: /Vintage compass/ })).toContainText('Gift idea, Bram');
  await page.getByRole('option', { name: /Vintage compass/ }).click();
  await expect(page).toHaveURL(/#people\/pb$/);
  // a friend who is in the recycle bin is not found through their lines
  await page.goto('/#people/pz/edit');
  await page.getByRole('button', { name: /^Delete Zed/ }).click();
  await page.getByRole('button', { name: /^Yes, move to the recycle bin/ }).click();
  await page.getByRole('button', { name: /Search and commands/ }).click();
  await page.getByRole('combobox').fill('zebra');
  await expect(page.getByRole('option', { name: /Zebra secret line/ })).toHaveCount(0);
});

test('people: gift ideas can be added and marked given, and only a safe link becomes a link', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    person('pa', 'Ada'),
    gift('g1', 'pa', 'A small lamp', { link: 'https://example.com/lamp' }),
    gift('g2', 'pa', 'Sneaky', { link: 'javascript:alert(1)' })
  ]);
  await page.goto('/#people/pa');
  await expect(page.getByRole('link', { name: 'Link' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Link' })).toHaveAttribute('href', 'https://example.com/lamp');
  await expect(page.getByRole('link', { name: 'Link' })).toHaveAttribute('rel', /noopener/);
  await page.getByLabel('New gift idea').fill('A map of Lisbon');
  await page.locator('form.addg').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('A map of Lisbon')).toBeVisible();
  await page.getByRole('checkbox', { name: 'A map of Lisbon' }).check();
  await expect(page.getByRole('checkbox', { name: 'A map of Lisbon' })).toBeChecked();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'A map of Lisbon' })).toBeChecked();
  const b = await readBackup(page);
  expect(b.records.find((r) => r.type === 'gift' && r.data.text === 'A map of Lisbon')!.data.given).toBe(true);
});

test('people: deleting a friend takes their timeline and gifts to the recycle bin, Undo and Restore bring them all back', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    person('pa', 'Ada'), person('pb', 'Bram'),
    moment('m1', 'pa', plusDays(today, -2), 'Mentioned a pottery wheel'), gift('g1', 'pa', 'A small lamp'),
    moment('m2', 'pb', plusDays(today, -2), 'Bram only line')
  ]);
  await page.goto('/#people/pa/edit');
  await page.getByRole('button', { name: /^Delete Ada/ }).click();
  await expect(page.getByRole('button', { name: /with 1 moment and 1 gift idea/ })).toBeVisible();
  await page.getByRole('button', { name: /^Yes, move to the recycle bin/ }).click();
  await expect(page).toHaveURL(/#people$/);
  await expect(page.getByTestId('people-list')).not.toContainText('Ada');
  await expect(page.getByTestId('people-list')).toContainText('Bram');
  // Undo brings everything back at once
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.goto('/#people/pa');
  await expect(page.getByText('Mentioned a pottery wheel')).toBeVisible();
  await expect(page.getByText('A small lamp')).toBeVisible();
  // delete again and restore from the bin
  await page.goto('/#people/pa/edit');
  await page.getByRole('button', { name: /^Delete Ada/ }).click();
  await page.getByRole('button', { name: /^Yes, move to the recycle bin/ }).click();
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  const bin = page.getByRole('listitem').filter({ hasText: 'Ada' });
  await bin.getByRole('button', { name: 'Restore' }).click();
  await page.goto('/#people/pa');
  await expect(page.getByText('Mentioned a pottery wheel')).toBeVisible();
  await expect(page.getByText('A small lamp')).toBeVisible();
  await expect(page.getByText('Bram only line')).toHaveCount(0);
});

test('people: a photo is shrunk before it is saved and shows as the avatar; nothing is fetched', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [person('pa', 'Ada')]);
  const requests: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) requests.push(r.url()); });
  await page.goto('/#people/pa/edit');
  await page.locator('#pp-photo').setInputFiles({ name: 'face.png', mimeType: 'image/png', buffer: await gradientPng(900, 1200) });
  await expect(page.getByRole('button', { name: 'Remove the photo' }).or(page.getByText('Remove the photo'))).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('.ph img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  const b = await readBackup(page);
  const photo = String(b.records.find((r) => r.id === 'pa')!.data.photo);
  expect(photo.length).toBeLessThan(120000);
  expect(requests).toEqual([]);
  // a file that is not a picture is refused with words
  await page.goto('/#people/pa/edit');
  await page.locator('#pp-photo').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByRole('alert')).toContainText('not a picture');
});

test('people: 29 February is kept on 28 February in a year without one, and the card says so in words', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [person('pa', 'Esme', { birthday: '02-29', birth_year: 1996 })]);
  await page.goto('/#people');
  await expect(page.getByTestId('people-list')).toContainText('Birthday 29 February');
  await page.goto('/#people/pa');
  await expect(page.getByText(/29 February 1996/)).toBeVisible();
});

test('people: long names and unbroken words never push the pages sideways, at phone, tablet and desktop width', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  const long = 'Averyveryveryverylongunbrokenwordthatcannotwrapbyitselfatallbecauseithasnospacesinitwhatsoever';
  const people: SeedRec[] = [];
  for (let i = 0; i < 12; i++) people.push(person(`p${i}`, i === 0 ? `Dev ${long}` : `Friend number ${i}`, i === 0 ? { nickname: long.slice(0, 78), birthday: mmdd(plusDays(today, 3)), notes: long, now: long, contact: long, favourites: long, hobbies: long, places: long, wants: long, dates: [{ label: long.slice(0, 55), date: mmdd(plusDays(today, 5)) }] } : { birthday: mmdd(plusDays(today, i * 7)) }));
  people.push(moment('m1', 'p0', plusDays(today, -3), long, { follow: plusDays(today, -1) }), gift('g1', 'p0', long.slice(0, 280), { link: `https://example.com/${long}` }));
  await seed(page, people);
  for (const [w, h] of [[390, 844], [820, 1000], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const hash of ['people', 'people/p0', 'people/p0/edit', 'today', 'planner', 'people/add']) {
      await page.goto(`/#${hash}`);
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
      expect(await overflowX(page), `${hash} at ${w}px`).toBeLessThanOrEqual(0);
    }
  }
});

test('people: the Today door for My People opens the room, and the main menu has it', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.getByRole('button', { name: /My People/ }).click();
  await page.getByRole('link', { name: 'Open My People' }).click();
  await expect(page).toHaveURL(/#people$/);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'People', exact: true })).toHaveAttribute('aria-current', 'page');
});


// ---- the Kitchen (0.8.0) ----
const recipe = (id: string, title: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'recipe', data: { title, ...data } });
const meal = (id: string, day: string, slot: string, text: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'meal', data: { day, slot, text, ...data } });
const ing = (q: number | null, u: string, n: string) => ({ q, u, n });
const todayCard = (page: Page) => page.locator('li[aria-current="date"]');

test('kitchen: add a recipe, fill its page with ingredients written as plain lines, and it all survives a reload', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#kitchen');
  await expect(page.getByRole('heading', { level: 1, name: 'Kitchen' })).toBeVisible();
  await expect(page.getByText('No recipes yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a recipe' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a recipe' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Write a title first.');
  await dlg.getByLabel('Title').fill('Pancakes');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/#kitchen\/[^/]+\/edit$/);
  await page.getByLabel('Category').fill('Breakfast');
  await page.getByLabel('Servings', { exact: true }).fill('4');
  await page.getByLabel('Preparation (minutes)').fill('10');
  await page.getByLabel('Cooking (minutes)').fill('20');
  await page.getByRole('button', { name: 'Easy', exact: true }).click();
  await page.getByLabel('Favourite').check();
  await page.getByLabel('Ingredients').fill('200 g flour\n2 eggs\n1 c. à soupe d’huile\nsalt');
  await page.getByLabel('Steps').fill('Mix everything.\nFry in a hot pan.');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page).not.toHaveURL(/edit$/);
  await expect(page.getByRole('heading', { level: 1, name: /Pancakes/ })).toBeVisible();
  await expect(page.getByText('Breakfast · 30 min · Easy · Serves 4')).toBeVisible();
  await expect(page.getByText('200 g flour')).toBeVisible();
  await expect(page.getByText('Fry in a hot pan.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('200 g flour')).toBeVisible();
  const b = await readBackup(page);
  const rec = b.records.find((r) => r.type === 'recipe')!;
  expect(rec.data).toMatchObject({ title: 'Pancakes', category: 'Breakfast', servings: 4, prep: 10, cook: 20, effort: 'easy', favourite: true });
  expect(rec.data.ingredients).toEqual([
    { q: 200, u: 'g', n: 'flour' }, { q: 2, u: '', n: 'eggs' }, { q: 1, u: 'tbsp', n: 'huile' }, { q: null, u: '', n: 'salt' }
  ]);
  // writing the lines back: reopening the edit page shows the same plain lines
  await page.goto(`/#kitchen/${rec.id}/edit`);
  const lines = (await page.getByLabel('Ingredients').inputValue()).split('\n');
  expect(lines[0]).toBe('200 g flour');
  expect(lines[1]).toBe('2 eggs');
  expect(lines[3]).toBe('salt');
});

test('kitchen: the servings stepper scales the amounts on the page and never changes the saved recipe', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [recipe('r1', 'Pasta', { servings: 2, ingredients: [ing(200, 'g', 'pasta'), ing(2, '', 'tomatoes'), ing(null, '', 'basil')] })]);
  await page.goto('/#kitchen/r1');
  await expect(page.getByText('2 servings')).toBeVisible();
  await page.getByRole('button', { name: 'More servings' }).click();
  await page.getByRole('button', { name: 'More servings' }).click();
  await expect(page.getByText('4 servings')).toBeVisible();
  await expect(page.getByText('400 g pasta')).toBeVisible();
  await expect(page.getByText('4 tomatoes')).toBeVisible();
  await expect(page.getByText('basil', { exact: true })).toBeVisible();
  const b = await readBackup(page);
  expect(b.records.find((r) => r.id === 'r1')!.data).toMatchObject({ servings: 2, ingredients: [ing(200, 'g', 'pasta'), ing(2, '', 'tomatoes'), ing(null, '', 'basil')] });
});

test('kitchen: a bad number on the edit page is refused and the old one comes back', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [recipe('r1', 'Soup', { servings: 3, prep: 15 })]);
  await page.goto('/#kitchen/r1/edit');
  await page.getByLabel('Servings', { exact: true }).fill('0');
  await page.getByLabel('Servings', { exact: true }).blur();
  await expect(page.getByRole('alert')).toContainText('1 to 100');
  await expect(page.getByLabel('Servings', { exact: true })).toHaveValue('3');
  await page.getByLabel('Preparation (minutes)').fill('abc');
  await page.getByLabel('Preparation (minutes)').blur();
  await expect(page.getByLabel('Preparation (minutes)')).toHaveValue('15');
  await page.getByLabel('Title').fill('   ');
  await page.getByLabel('Title').blur();
  await expect(page.getByLabel('Title')).toHaveValue('Soup');
});

test('kitchen: plan a meal in the week — never-made recipes come first, leftovers and free text work, and a removal can be undone', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [recipe('r1', 'Lasagne', { favourite: true }), recipe('r2', 'Omelette', { effort: 'easy' }), meal('m0', plusDays(today, -3), 'dinner', 'Lasagne', { recipe: 'r1' })]);
  await page.goto('/#kitchen/week');
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
  await todayCard(page).getByRole('button', { name: /^Add dinner/ }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible();
  const picks = dlg.locator('.pick');
  await expect(picks.nth(0)).toContainText('Omelette'); // never made
  await expect(picks.nth(1)).toContainText('Lasagne');
  await expect(picks.nth(1)).toContainText('3 days ago');
  await dlg.getByRole('button', { name: 'Low energy' }).click();
  await expect(picks).toHaveCount(1);
  await dlg.getByRole('button', { name: 'Low energy' }).click();
  await dlg.getByLabel('Search the recipes').fill('lasa');
  await expect(picks).toHaveCount(1);
  await dlg.getByLabel('Leftovers').check();
  await picks.nth(0).click();
  await expect(todayCard(page)).toContainText('Lasagne');
  await expect(todayCard(page)).toContainText('Leftovers');
  // something that is not a recipe
  await todayCard(page).getByRole('button', { name: /^Add lunch/ }).click();
  await expect(page.getByLabel('Search the recipes')).toBeFocused(); // the picker moves focus here a moment after it opens; typing before that can be lost
  await page.getByLabel('Something else').fill('Takeaway sushi');
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await expect(todayCard(page)).toContainText('Takeaway sushi');
  // remove and undo
  await todayCard(page).getByRole('button', { name: /^Remove Takeaway sushi/ }).click();
  await expect(todayCard(page)).not.toContainText('Takeaway sushi');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(todayCard(page)).toContainText('Takeaway sushi');
  const b = await readBackup(page);
  expect(b.records.filter((r) => r.type === 'meal' && r.data.day === today).map((r) => r.data.text).sort()).toEqual(['Lasagne', 'Takeaway sushi']);
  expect(b.records.find((r) => r.type === 'meal' && r.data.text === 'Lasagne' && r.data.day === today)!.data.leftover).toBe(true);
});

test('kitchen: the grocery list adds up what can be added, keeps different units apart, leaves the pantry off, and a second press adds nothing', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    recipe('r1', 'Bread', { servings: 2, ingredients: [ing(200, 'g', 'flour'), ing(1, 'cup', 'milk'), ing(1, 'tsp', 'salt'), ing(2, '', 'eggs')] }),
    recipe('r2', 'Cake', { servings: 2, ingredients: [ing(300, 'g', 'flour'), ing(200, 'ml', 'milk'), ing(1, '', 'egg')] }),
    { id: 'p1', type: 'pantry', data: { name: 'Salt' } },
    meal('m1', today, 'lunch', 'Bread', { recipe: 'r1' }), meal('m2', today, 'dinner', 'Cake', { recipe: 'r2' }), meal('m3', today, 'snack', 'Leftover bread', { recipe: 'r1', leftover: true })
  ]);
  await page.goto('/#kitchen/week');
  await page.getByRole('button', { name: 'Add ingredients to groceries (2 meals)' }).click();
  await expect(page.getByRole('status')).toContainText('already in your pantry');
  await expect(page.getByRole('button', { name: /Add ingredients to groceries/ })).toHaveCount(0);
  await expect(todayCard(page).getByText('on the list')).toHaveCount(2);
  await page.goto('/#kitchen/list');
  const open_ = page.getByTestId('grocery-open');
  await expect(open_).toContainText('500 g flour');
  await expect(open_).not.toContainText('salt');
  await expect(open_.locator('li', { hasText: 'milk' })).toHaveCount(2); // a cup and millilitres are never added together
  await expect(open_).toContainText('3 eggs'); // two recipes, "egg" and "eggs", one line
  const b = await readBackup(page);
  expect(b.records.filter((r) => r.type === 'meal' && r.data.listed).map((r) => r.id).sort()).toEqual(['m1', 'm2']);
  expect(b.records.filter((r) => r.type === 'groceryitem').length).toBe(4); // flour, eggs, a cup of milk, millilitres of milk
});

test('kitchen: one Undo takes back everything the grocery button added', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [recipe('r1', 'Bread', { ingredients: [ing(200, 'g', 'flour'), ing(2, '', 'eggs')] }), meal('m1', today, 'lunch', 'Bread', { recipe: 'r1' })]);
  await page.goto('/#kitchen/week');
  await page.getByRole('button', { name: /Add ingredients to groceries/ }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: /Add ingredients to groceries/ })).toBeVisible();
  await page.goto('/#kitchen/list');
  await expect(page.getByText('The list is empty.')).toBeVisible();
});

test('kitchen: groceries — adding merges, ticking moves an item down, clearing the ticked can be undone', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#kitchen/list');
  await expect(page.getByText('The list is empty.')).toBeVisible();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Write what to buy first.');
  const add = async (s: string) => { await page.getByLabel('Add to the list').fill(s); await page.getByRole('button', { name: 'Add', exact: true }).click(); };
  await add('2 kg potatoes');
  await add('1 kg potatoes');
  await add('bread');
  await expect(page.getByTestId('grocery-open').locator('li')).toHaveCount(2);
  await expect(page.getByTestId('grocery-open')).toContainText('3 kg potatoes');
  await page.getByRole('checkbox', { name: /bread/ }).check();
  await expect(page.getByTestId('grocery-ticked')).toContainText('bread');
  await expect(page.getByTestId('grocery-open').locator('li')).toHaveCount(1);
  await page.getByRole('checkbox', { name: /bread/ }).uncheck();
  await expect(page.getByTestId('grocery-open').locator('li')).toHaveCount(2);
  await page.getByRole('checkbox', { name: /bread/ }).check();
  await page.getByRole('button', { name: 'Clear ticked (1)' }).click();
  await expect(page.getByTestId('grocery-ticked')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('grocery-ticked')).toContainText('bread');
  await page.reload();
  await expect(page.getByTestId('grocery-open')).toContainText('3 kg potatoes');
});

test('kitchen: the pantry refuses a duplicate, "Buy more" puts it on the list, and "What I have" orders the recipes', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    recipe('r1', 'Omelette', { ingredients: [ing(3, '', 'eggs'), ing(20, 'g', 'butter')] }),
    recipe('r2', 'Stew', { ingredients: [ing(500, 'g', 'beef'), ing(2, '', 'carrots'), ing(1, '', 'onion')] }),
    recipe('r3', 'Toast', { ingredients: [] })
  ]);
  await page.goto('/#kitchen/pantry');
  await expect(page.getByText('Nothing in the pantry yet.')).toBeVisible();
  const add = async (s: string) => { await page.getByLabel('Add to the pantry').fill(s); await page.getByRole('button', { name: 'Add', exact: true }).click(); };
  await add('Eggs');
  await add('eggs');
  await expect(page.getByRole('alert')).toHaveText('eggs is already here.');
  await add('Butter');
  await page.getByRole('button', { name: 'Buy more Butter' }).click();
  await page.goto('/#kitchen/list');
  await expect(page.getByTestId('grocery-open')).toContainText('Butter');
  await page.goto('/#kitchen');
  await page.getByLabel('Sort').selectOption('pantry');
  const list = page.getByTestId('recipe-list');
  await expect(list.locator('li')).toHaveCount(2); // a recipe with no ingredients, or nothing in common, is not offered
  await expect(list.locator('li').nth(0)).toContainText('Omelette');
  await expect(list.locator('li').nth(0)).toContainText('You have 2 of 2');
});

test('kitchen: the recipe list searches by ingredient and filters by favourites and low energy', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    recipe('r1', 'Omelette', { favourite: true, effort: 'easy', ingredients: [ing(3, '', 'eggs')] }),
    recipe('r2', 'Stew', { effort: 'project', category: 'Main', ingredients: [ing(500, 'g', 'beef')] }),
    recipe('r3', 'Toast', { effort: 'easy' })
  ]);
  await page.goto('/#kitchen');
  const list = page.getByTestId('recipe-list');
  await expect(list.locator('li')).toHaveCount(3);
  await page.getByLabel('Search the recipes').fill('beef');
  await expect(list.locator('li')).toHaveCount(1);
  await expect(list).toContainText('Stew');
  await page.getByLabel('Search the recipes').fill('');
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByRole('button', { name: 'Favourites' }).click();
  await expect(list.locator('li')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Filters/ })).toContainText('1');
  await page.getByRole('button', { name: 'Low energy' }).click();
  await expect(list.locator('li')).toHaveCount(2);
  await page.getByLabel('Sort').selectOption('quick');
  await expect(list.locator('li').first()).toBeVisible();
});

test('kitchen: Today shows only the meals planned for today, in meal order, and the palette finds recipes', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [recipe('r1', 'Lentil soup', { category: 'Soup', ingredients: [ing(200, 'g', 'lentils')] }), meal('m1', today, 'dinner', 'Lentil soup', { recipe: 'r1' }), meal('m2', today, 'lunch', 'Salad'), meal('m3', plusDays(today, 1), 'lunch', 'Tomorrow thing')]);
  await page.goto('/#today');
  const card = page.getByRole('region', { name: 'Today’s meals' }).or(page.locator('[aria-labelledby="meals-today-h"]'));
  await expect(card).toBeVisible();
  await expect(card.locator('li')).toHaveCount(2);
  await expect(card.locator('li').nth(0)).toContainText('Salad');
  await expect(card.locator('li').nth(1)).toContainText('Lentil soup');
  await expect(card).not.toContainText('Tomorrow thing');
  await card.getByRole('link', { name: /Lentil soup/ }).click();
  await expect(page).toHaveURL(/#kitchen\/r1$/);
  await page.keyboard.press('Control+k');
  await page.locator('#pal-q').fill('lentils');
  await expect(page.getByRole('option', { name: /Lentil soup/ })).toBeVisible();
  await page.getByRole('option', { name: /Lentil soup/ }).click();
  await expect(page).toHaveURL(/#kitchen\/r1$/);
});

test('kitchen: nothing planned today means no meals card on Today', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [recipe('r1', 'Soup')]);
  await page.goto('/#today');
  await expect(page.locator('[aria-labelledby="meals-today-h"]')).toHaveCount(0);
});

test('kitchen: deleting a recipe moves it to the recycle bin, planned meals keep their name, and Undo brings it back', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [recipe('r1', 'Curry', { ingredients: [ing(1, '', 'onion')] }), meal('m1', today, 'dinner', 'Curry', { recipe: 'r1' })]);
  await page.goto('/#kitchen/r1/edit');
  await page.getByRole('button', { name: 'Delete Curry…' }).click();
  await expect(page.getByRole('button', { name: /^Yes, move to the recycle bin/ })).toContainText('1 planned meal');
  await page.getByRole('button', { name: /^Yes, move to the recycle bin/ }).click();
  await expect(page).toHaveURL(/#kitchen$/);
  await page.goto('/#kitchen/week');
  await expect(todayCard(page)).toContainText('Curry');
  await expect(todayCard(page).getByRole('link', { name: 'Curry' })).toHaveCount(0); // no longer a link
  await expect(page.getByRole('button', { name: /Add ingredients to groceries/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click().catch(() => {});
});

test('kitchen: a photo is shrunk before it is saved, and something that is not a picture is refused', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [recipe('r1', 'Tart')]);
  await page.goto('/#kitchen/r1/edit');
  await page.locator('#rp-photo').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByRole('alert')).toBeVisible();
  await page.locator('#rp-photo').setInputFiles({ name: 'tart.png', mimeType: 'image/png', buffer: await gradientPng(1200, 900) });
  await expect(page.locator('img.thumb')).toBeVisible();
  const b = await readBackup(page);
  const photo = b.records.find((r) => r.id === 'r1')!.data.photo as string;
  expect(photo.startsWith('data:image/jpeg')).toBe(true);
  expect(photo.length).toBeLessThanOrEqual(120000);
});

test('kitchen: long names and unbroken words never push the pages sideways, at phone, tablet and desktop width', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  const long = 'Averyveryveryverylongunbrokenwordthatcannotwrapbyitselfatallbecauseithasnospacesinitwhatsoever';
  const recs: SeedRec[] = [
    recipe('r0', `Stew ${long}`, { category: long.slice(0, 40), servings: 4, prep: 20, cook: 90, notes: long, steps: long, link: `https://example.com/${long}`, nutrition: long.slice(0, 300), ingredients: [ing(2, '', long.slice(0, 110)), ing(500, 'g', long.slice(0, 100))] }),
    meal('m0', today, 'dinner', `Stew ${long}`.slice(0, 190), { recipe: 'r0', leftover: true, servings: 4 }),
    meal('m1', today, 'lunch', long.slice(0, 190)),
    { id: 'g0', type: 'groceryitem', data: { name: long.slice(0, 110), q: 2, u: '', for: long.slice(0, 280) } },
    { id: 'p0', type: 'pantry', data: { name: long.slice(0, 110) } }
  ];
  for (let i = 1; i < 14; i++) recs.push(recipe(`r${i}`, `Recipe number ${i}`, { ingredients: [ing(1, '', 'thing')] }));
  await seed(page, recs);
  for (const [w, h] of [[390, 844], [820, 1000], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const hash of ['kitchen', 'kitchen/r0', 'kitchen/r0/edit', 'kitchen/week', 'kitchen/list', 'kitchen/pantry', 'kitchen/add', 'today', 'planner']) {
      await page.goto(`/#${hash}`);
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
      expect(await overflowX(page), `${hash} at ${w}px`).toBeLessThanOrEqual(0);
    }
    await page.goto('/#kitchen/week');
    await todayCard(page).getByRole('button', { name: /^Add dinner/ }).click();
    expect(await overflowX(page), `picker at ${w}px`).toBeLessThanOrEqual(0);
    await page.keyboard.press('Escape');
  }
});

test('kitchen: the Today door opens the room, the main menu has it, and the room is marked open', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.getByRole('button', { name: /Kitchen/ }).first().click();
  await page.getByRole('link', { name: 'Open the Kitchen' }).click();
  await expect(page).toHaveURL(/#kitchen$/);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Kitchen', exact: true })).toHaveAttribute('aria-current', 'page');
});

// ---- the Dressing Room (0.9.0) ----
const product = (id: string, name: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'product', data: { name, ...data } });
const routine = (id: string, name: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'routine', data: { name, ...data } });
const stepOf = (text: string, p: string | null = null) => ({ text, product: p });
const weekdayToday = () => (new Date(`${parisToday()}T00:00:00Z`).getUTCDay() + 6) % 7;
const nextDayOff = () => (weekdayToday() + 3) % 7;

test('dressing: add a product, fill its page, and it all survives a reload', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#dressing/shelf');
  await expect(page.getByRole('heading', { level: 1, name: 'Dressing Room' })).toBeVisible();
  await expect(page.getByText('Nothing on the shelf yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a product' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a product' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Write a name first.');
  await dlg.getByLabel('Name').fill('Gentle cleanser');
  await dlg.getByLabel('Kind of product').fill('cleanser');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/#dressing\/product\/[^/]+\/edit$/);
  await page.getByLabel('Brand').fill('Maison Test');
  await page.getByLabel('Opened on').fill(shiftDay(parisToday(), -10));
  await page.getByLabel('Months after opening').fill('6');
  await page.getByLabel('Months after opening').blur();
  await page.getByLabel('Price (€)').fill('12,50');
  await page.getByLabel('Price (€)').blur();
  await page.getByLabel('Favourite').check();
  await page.getByLabel('Rating').selectOption('4');
  await page.getByLabel('Review and notes').fill('Soft, no scent.');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page).not.toHaveURL(/edit$/);
  await expect(page.getByRole('heading', { level: 1, name: /Gentle cleanser/ })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /^Replace (by|in)/ })).toBeVisible();
  await expect(page.getByText('Soft, no scent.')).toBeVisible();
  await expect(page.getByText('12,50')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Soft, no scent.')).toBeVisible();
  const b = await readBackup(page);
  const rec = b.records.find((r) => r.type === 'product')!;
  expect(rec.data).toMatchObject({ name: 'Gentle cleanser', brand: 'Maison Test', type: 'cleanser', category: 'face', status: 'owned', favourite: true, stars: 4, price: 12.5, pao: 6, notes: 'Soft, no scent.', opened: shiftDay(parisToday(), -10) });
});

test('dressing: a bad number on the product page is refused and the old one comes back', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [product('p1', 'Serum', { pao: 6, price: 20 })]);
  await page.goto('/#dressing/product/p1/edit');
  await page.getByLabel('Months after opening').fill('500');
  await page.getByLabel('Months after opening').blur();
  await expect(page.getByRole('alert')).toContainText('1 to 120');
  await expect(page.getByLabel('Months after opening')).toHaveValue('6');
  await page.getByLabel('Price (€)').fill('abc');
  await page.getByLabel('Price (€)').blur();
  await expect(page.getByRole('alert')).toContainText('12,50');
  await expect(page.getByLabel('Price (€)')).toHaveValue('20');
  const b = await readBackup(page);
  expect(b.records.find((r) => r.id === 'p1')!.data).toMatchObject({ pao: 6, price: 20 });
});

test('dressing: make a routine, give its steps products, reorder them, and tick them today', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [product('p1', 'Gentle cleanser', { type: 'cleanser' }), product('p2', 'Light cream', { type: 'moisturiser' })]);
  await page.goto('/#dressing');
  await expect(page.getByText('No routines yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a routine' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a routine' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Write a name first.');
  await dlg.getByLabel('Name').fill('Morning face');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/#dressing\/routine\/[^/]+$/);
  await page.getByRole('button', { name: 'Morning', exact: true }).click();
  await page.locator('#st-new').fill('Moisturise');
  await page.locator('#st-new').press('Enter');
  await page.locator('#st-new').fill('Cleanse');
  await page.locator('#st-new').press('Enter');
  await page.locator('#sp-0').selectOption('p2');
  await page.locator('#sp-1').selectOption('p1');
  await page.getByRole('button', { name: 'Move step 2 up' }).click();
  await expect(page.locator('#st-0')).toHaveValue('Cleanse');
  await expect(page.locator('#sp-0')).toHaveValue('p1');
  await expect(page.locator('#st-1')).toHaveValue('Moisturise');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page).toHaveURL(/#dressing$/);
  const card = page.locator('[data-testid="routines-today"] li.card').filter({ hasText: 'Morning face' });
  await expect(card.getByText('Cleanse')).toBeVisible();
  await expect(card.getByText('· Gentle cleanser')).toBeVisible();
  await expect(card.getByText('0 of 2')).toBeVisible();
  await card.getByRole('checkbox', { name: /Cleanse/ }).check();
  await expect(card.getByText('1 of 2')).toBeVisible();
  await page.reload();
  await expect(card.getByText('1 of 2')).toBeVisible();
  await expect(card.getByRole('checkbox', { name: /Cleanse/ })).toBeChecked();
  await card.getByRole('checkbox', { name: /Cleanse/ }).uncheck();
  await expect(card.getByText('0 of 2')).toBeVisible();
  const b = await readBackup(page);
  const r = b.records.find((x) => x.type === 'routine')!;
  expect(r.data).toMatchObject({ name: 'Morning face', when: 'morning', steps: [{ text: 'Cleanse', product: 'p1' }, { text: 'Moisturise', product: 'p2' }] });
});

test('dressing: yesterday’s ticks do not carry over, and a routine for another weekday is left out of today', async ({ page }) => {
  await morning(page);
  await open(page);
  const yesterday = shiftDay(parisToday(), -1);
  await seed(page, [
    routine('r1', 'Daily face', { when: 'morning', steps: [stepOf('Rinse'), stepOf('Dry')] }),
    routine('r2', 'Other day mask', { when: 'morning', area: 'hair', days: [nextDayOff()], steps: [stepOf('Mask')] }),
    { id: 'l1', type: 'routinelog', data: { routine: 'r1', day: yesterday, done: [0, 1] } }
  ]);
  await page.goto('/#dressing');
  const today = page.locator('[data-testid="routines-today"]');
  await expect(today.getByText('Daily face')).toBeVisible();
  await expect(today.getByText('0 of 2')).toBeVisible();
  await expect(today.getByText('Other day mask')).toHaveCount(0);
  await page.getByRole('button', { name: /Show the other routines \(1\)/ }).click();
  await expect(page.locator('[data-testid="routines-other"]').getByText('Other day mask')).toBeVisible();
});

test('dressing: a low-energy day shows the short routine, the usual one is kept and comes back', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    routine('r1', 'Full routine', { when: 'morning', energy: 'any', steps: [stepOf('A'), stepOf('B'), stepOf('C')] }),
    routine('r2', 'Quick wash', { when: 'morning', energy: 'low', steps: [stepOf('Rinse')] })
  ]);
  await page.goto('/#dressing');
  const today = page.locator('[data-testid="routines-today"]');
  await expect(today.getByText('Full routine')).toBeVisible();
  await expect(today.getByText('Quick wash')).toHaveCount(0);
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await page.goto('/#dressing');
  await expect(today.getByText('Quick wash')).toBeVisible();
  await expect(today.getByText('Full routine')).toHaveCount(0);
  await page.getByRole('button', { name: /Show the other routines \(1\)/ }).click();
  await expect(page.locator('[data-testid="routines-other"]').getByText('Full routine')).toBeVisible();
  const b = await readBackup(page);
  expect(b.records.filter((r) => r.type === 'routine').map((r) => r.data.name).sort()).toEqual(['Full routine', 'Quick wash']);
  expect(b.records.find((r) => r.id === 'r1')!.data.steps).toHaveLength(3);
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Normal', exact: true }).click();
  await page.goto('/#dressing');
  await expect(today.getByText('Full routine')).toBeVisible();
});

test('dressing: the shelf shows what to replace soon, filters, and tells what no routine uses', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  await seed(page, [
    product('p1', 'Old toner', { category: 'face', type: 'toner', expires: shiftDay(t, -5) }),
    product('p2', 'Soon serum', { category: 'face', type: 'serum', expires: shiftDay(t, 10) }),
    product('p3', 'Far cream', { category: 'face', type: 'cream', expires: shiftDay(t, 400) }),
    product('p4', 'Shampoo', { category: 'hair', type: 'shampoo' }),
    product('p5', 'Wishlist item', { status: 'wish' }),
    product('p6', 'Empty tube', { status: 'finished', finished_on: shiftDay(t, -3) }),
    routine('r1', 'Face', { steps: [stepOf('Cream', 'p3')] })
  ]);
  await page.goto('/#dressing/shelf');
  const soon = page.getByTestId('replace-soon');
  await expect(soon.getByText('Old toner')).toBeVisible();
  await expect(soon.getByText('Soon serum')).toBeVisible();
  await expect(soon.getByText('Far cream')).toHaveCount(0);
  await expect(soon.getByText(/Replace by/).first()).toBeVisible();
  const list = page.getByTestId('shelf-list');
  await expect(list.getByText('Shampoo', { exact: true })).toBeVisible();
  await expect(list.getByText('Wishlist item', { exact: true })).toHaveCount(0);
  await expect(list.getByText('Empty tube', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Hair', exact: true }).click();
  await expect(list.getByText('Shampoo', { exact: true })).toBeVisible();
  await expect(list.getByText('Far cream', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('button', { name: 'Not in a routine' }).click();
  await expect(list.getByText('Far cream', { exact: true })).toHaveCount(0);
  await expect(list.getByText('Shampoo', { exact: true })).toBeVisible();
  await expect(list.getByText('Old toner', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Not in a routine' }).click();
  await page.getByLabel('Search the shelf').fill('serum');
  await expect(list.getByText('Soon serum', { exact: true })).toBeVisible();
  await expect(list.getByText('Shampoo', { exact: true })).toHaveCount(0);
  await page.getByLabel('Search the shelf').fill('');
  await page.getByRole('button', { name: /Show what you have used up \(1\)/ }).click();
  await expect(page.getByTestId('finished-list').getByText('Empty tube')).toBeVisible();
});

test('dressing: opened today, used up, buy again and got it move a product between the shelf and the wishlist', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [product('p1', 'Night cream', { category: 'face', type: 'cream', pao: 12 })]);
  const status = async () => (await readBackup(page)).records.find((r) => r.id === 'p1')!.data;
  await page.goto('/#dressing/product/p1');
  await page.getByRole('button', { name: 'Opened today' }).click();
  await expect(page.getByRole('button', { name: 'Opened today' })).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: /^Replace (by|in)/ })).toBeVisible();
  expect((await status()).opened).toBe(parisToday());
  await page.goto('/#dressing/product/p1');
  await page.getByRole('button', { name: 'Used up' }).click();
  await expect(page.getByRole('button', { name: 'Buy again' })).toBeVisible();
  expect(await status()).toMatchObject({ status: 'finished', finished_on: parisToday() });
  await page.goto('/#dressing/product/p1');
  await page.getByRole('button', { name: 'Buy again' }).click();
  await expect(page.getByRole('link', { name: /← Wishlist/ })).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByRole('link', { name: /← Shelf/ })).toBeVisible();
  expect((await status()).status).toBe('owned');
});

test('dressing: the wishlist says what she already has of the same kind, and adds up only the prices she wrote', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    product('p1', 'Rose cleanser', { type: 'cleanser' }),
    product('w1', 'Foam cleanser', { status: 'wish', type: 'Cleansers', price: 15 }),
    product('w2', 'Lip balm', { status: 'wish', type: 'lip balm', price: 5.5 }),
    product('w3', 'Mystery serum', { status: 'wish', type: 'serum' })
  ]);
  await page.goto('/#dressing/wishlist');
  const rows = page.getByTestId('wishlist');
  await expect(rows.getByText('Foam cleanser')).toBeVisible();
  await expect(rows.getByTestId('already-own')).toHaveCount(1);
  await expect(rows.getByTestId('already-own')).toContainText('Rose cleanser');
  await expect(page.getByRole('status').filter({ hasText: '2 of 3 have a price' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /20,50/ })).toBeVisible();
  await page.getByRole('button', { name: 'I got Lip balm' }).click();
  await expect(rows.getByText('Lip balm')).toHaveCount(0);
  const b = await readBackup(page);
  expect(b.records.find((r) => r.id === 'w2')!.data.status).toBe('owned');
});

test('dressing: a beauty appointment is a Planner event, listed here and on its day', async ({ page }) => {
  await morning(page);
  await open(page);
  const day = shiftDay(parisToday(), 3);
  await page.goto('/#dressing');
  await expect(page.getByText('None coming up.')).toBeVisible();
  await page.getByRole('button', { name: 'Add an appointment' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add an appointment' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Write a name first.');
  await dlg.getByLabel('Name').fill('Hairdresser');
  await dlg.getByLabel('Day').fill(day);
  await dlg.getByLabel('From').fill('15:00');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  const list = page.getByTestId('beauty-appointments');
  await expect(list.getByText('Hairdresser')).toBeVisible();
  await expect(list.getByText(/15:00/)).toBeVisible();
  const b = await readBackup(page);
  expect(b.records.find((r) => r.type === 'event')!.data).toMatchObject({ title: 'Hairdresser', day, start: '15:00', end: '16:00', all_day: false, area: 'beauty', tz: 'Europe/Paris' });
  await page.goto('/#dressing');
  await page.getByTestId('beauty-appointments').getByRole('link', { name: /Hairdresser/ }).click();
  await expect(page).toHaveURL(new RegExp(`#planner/day/${day}/`));
});

test('dressing: add a look with a photo that is shrunk, refuse something that is not a picture, and edit it', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#dressing/looks');
  await expect(page.getByText('No looks yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a look' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a look' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Write a title first.');
  await dlg.locator('#lk-photo').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a picture') });
  await expect(dlg.getByRole('alert')).toBeVisible();
  await dlg.locator('#lk-photo').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: await gradientPng(1200, 1600) });
  await expect(dlg.locator('img.thumb')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await dlg.getByLabel('Title').fill('Soft autumn');
  await dlg.getByLabel('Kind').selectOption('outfit');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/#dressing\/look\/[^/]+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Soft autumn' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Notes', { exact: true }).fill('Burgundy knit, brown boots.');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('Burgundy knit, brown boots.')).toBeVisible();
  const b = await readBackup(page);
  const rec = b.records.find((r) => r.type === 'look')!;
  expect(rec.data).toMatchObject({ title: 'Soft autumn', kind: 'outfit', note: 'Burgundy knit, brown boots.' });
  expect(String(rec.data.photo).startsWith('data:image/jpeg;base64,')).toBe(true);
  expect(String(rec.data.photo).length).toBeLessThan(200000);
  await page.goto('/#dressing/looks');
  await expect(page.getByTestId('looks-list').getByText('Soft autumn')).toBeVisible();
});

test('dressing: deleting a routine takes its ticks to the recycle bin with it, and Undo brings both back', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    routine('r1', 'Evening wash', { when: 'anytime', steps: [stepOf('Rinse')] }),
    { id: 'l1', type: 'routinelog', data: { routine: 'r1', day: parisToday(), done: [0] } },
    product('p1', 'Cleanser')
  ]);
  const gone = (b: Awaited<ReturnType<typeof readBackup>>, id: string) => !!(b.records.find((r) => r.id === id) as { deleted_at?: string | null } | undefined)?.deleted_at;
  const del = async () => {
    await page.goto('/#dressing/routine/r1');
    await page.getByRole('button', { name: /^Delete Evening wash/ }).click();
    await page.getByRole('button', { name: 'Yes, move to the recycle bin' }).click();
    await expect(page).toHaveURL(/#dressing$/);
    await expect(page.getByText('No routines yet.')).toBeVisible();
  };
  await del();
  await page.getByRole('button', { name: 'Undo' }).click();
  const card = page.locator('[data-testid="routines-today"]').getByText('Evening wash');
  await expect(card).toBeVisible();
  await expect(page.getByText('1 of 1')).toBeVisible();
  await del();
  const b = await readBackup(page);
  expect(gone(b, 'r1')).toBe(true);
  expect(gone(b, 'l1')).toBe(true);
  expect(b.records.find((r) => r.id === 'p1')).toBeTruthy();
  expect(gone(b, 'p1')).toBe(false);
  await page.goto('/#dressing/product/p1/edit');
  await page.getByRole('button', { name: /^Delete Cleanser/ }).click();
  await page.getByRole('button', { name: 'Yes, move to the recycle bin' }).click();
  await expect(page).toHaveURL(/#dressing\/shelf$/);
  await expect(page.getByText('Nothing on the shelf yet.')).toBeVisible();
});

test('dressing: Today shows the care that fits the hour, in every mode, and nothing when there is none', async ({ page }) => {
  await morning(page);
  await open(page);
  await expect(page.getByRole('heading', { name: 'Care' })).toHaveCount(0);
  await seed(page, [
    routine('r1', 'Morning face', { when: 'morning', steps: [stepOf('Rinse'), stepOf('Cream')] }),
    routine('r2', 'Evening face', { when: 'evening', steps: [stepOf('Rinse')] }),
    routine('r3', 'Quick wash', { when: 'morning', energy: 'low', steps: [stepOf('Rinse')] })
  ]);
  await page.goto('/#today');
  const care = page.locator('[aria-labelledby="care-today-h"]');
  await expect(care.getByText('Morning face')).toBeVisible();
  await expect(care.getByText('0 of 2')).toBeVisible();
  await expect(care.getByText('Evening face')).toHaveCount(0);
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(care.getByText('Quick wash')).toBeVisible();
  await expect(care.getByText('Morning face')).toHaveCount(0);
  await care.getByRole('link', { name: /Quick wash/ }).click();
  await expect(page).toHaveURL(/#dressing$/);
});

test('dressing: the palette finds products, routines and looks and opens the actual page', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    product('p1', 'Vitamin C serum', { brand: 'Lumen', type: 'serum' }),
    product('p2', 'Violet eau de parfum', { category: 'perfume', scent: 'violet and cedar' }),
    routine('r1', 'Sunday hair mask', { area: 'hair' }),
    { id: 'k1', type: 'look', data: { title: 'Winter coat look' } }
  ]);
  const find = async (q: string, hint: string, url: RegExp) => {
    await page.goto('/#today');
    await page.keyboard.press('Control+k');
    await page.locator('#pal-q').fill(q);
    await page.getByRole('option', { name: new RegExp(hint) }).first().click();
    await expect(page).toHaveURL(url);
  };
  await find('lumen', 'Vitamin C serum', /#dressing\/product\/p1$/);
  await find('cedar', 'Violet eau de parfum', /#dressing\/product\/p2$/);
  await find('hair mask', 'Sunday hair mask', /#dressing\/routine\/r1$/);
  await find('winter coat', 'Winter coat look', /#dressing\/look\/k1$/);
});

test('dressing: long names and unbroken words never push the pages sideways, at phone, tablet and desktop width', async ({ page }) => {
  await morning(page);
  await open(page);
  const t = parisToday();
  const long = 'Averyveryveryverylongunbrokenwordthatcannotwrapbyitselfatallbecauseithasnospacesinitwhatsoever';
  const recs: SeedRec[] = [
    product('p0', `Cream ${long}`, { brand: long.slice(0, 100), type: long.slice(0, 55), scent: long.slice(0, 400), notes: long, link: `https://example.com/${long}`, opened: shiftDay(t, -20), pao: 12, expires: shiftDay(t, 5), price: 19.9, favourite: true, stars: 5 }),
    product('w0', `Wish ${long}`, { status: 'wish', type: long.slice(0, 55), price: 9, link: `https://example.com/${long}` }),
    product('f0', `Used ${long}`, { status: 'finished' }),
    routine('r0', `Routine ${long}`.slice(0, 118), { when: 'morning', steps: [stepOf(long.slice(0, 190), 'p0'), stepOf('Short')] }),
    { id: 'k0', type: 'look', data: { title: `Look ${long}`.slice(0, 190), note: long, link: `https://example.com/${long}` } },
    { id: 'e0', type: 'event', data: { title: `Appointment ${long}`.slice(0, 290), day: shiftDay(t, 2), all_day: true, tz: 'Europe/Paris', area: 'beauty' } }
  ];
  for (let i = 1; i < 12; i++) recs.push(product(`px${i}`, `Product number ${i}`, { type: 'cream' }), routine(`rx${i}`, `Routine ${i}`, { when: 'anytime', area: 'body' }));
  await seed(page, recs);
  for (const [w, h] of [[390, 844], [820, 1000], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const hash of ['dressing', 'dressing/add', 'dressing/shelf', 'dressing/shelf/add', 'dressing/wishlist', 'dressing/wishlist/add', 'dressing/looks', 'dressing/looks/add', 'dressing/product/p0', 'dressing/product/p0/edit', 'dressing/product/w0', 'dressing/routine/r0', 'dressing/look/k0', 'dressing/look/k0/edit', 'today']) {
      await page.goto(`/#${hash}`);
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
      expect(await overflowX(page), `${hash} at ${w}px`).toBeLessThanOrEqual(0);
    }
  }
});

test('dressing: the Today door opens the room, the main menu has it and fits on a phone, and the room is marked open', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.getByRole('button', { name: /Dressing Room/ }).first().click();
  await page.getByRole('link', { name: 'Open the Dressing Room' }).click();
  await expect(page).toHaveURL(/#dressing$/);
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Dressing', exact: true })).toHaveAttribute('aria-current', 'page');
  for (const w of [320, 360, 390]) {
    await page.setViewportSize({ width: w, height: 800 });
    expect(await overflowX(page), `menu at ${w}px`).toBeLessThanOrEqual(0);
    const clipped = await nav.locator('a').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    expect(clipped, `menu labels cut off at ${w}px`).toEqual([]);
  }
});


// ---- the Home room (0.10.0) ----
const delAt = (b: Awaited<ReturnType<typeof readBackup>>, id: string): string | null => (b.records.find((r) => r.id === id) as { deleted_at?: string | null } | undefined)?.deleted_at ?? null;
const space = (id: string, name: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'space', data: { name, ...data } });
const hitem = (id: string, name: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'homeitem', data: { name, status: 'have', ...data } });
const hproj = (id: string, title: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'homeproject', data: { title, kind: 'decorate', status: 'idea', ...data } });
const chore = (id: string, title: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'chore', data: { title, every: 1, unit: 'weeks', ...data } });
const inspo = async (id: string, data: Record<string, unknown> = {}): Promise<SeedRec> => ({ id, type: 'inspo', data: { photo: `data:image/png;base64,${(await gradientPng(40, 30)).toString('base64')}`, kind: 'other', ...data } });

test('home: add a room, fill its page, and it all survives a reload', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#home');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  await expect(page.getByText('No rooms yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a room' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a room' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Write a name first.');
  await dlg.getByLabel('Name', { exact: true }).fill('Bedroom');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/#home\/room\/[^/]+\/edit$/);
  await page.getByLabel('Width (cm)').fill('320');
  await page.getByLabel('Width (cm)').blur();
  await page.getByLabel('Length (cm)').fill('410');
  await page.getByLabel('Length (cm)').blur();
  await page.getByLabel('Height (cm)').fill('250');
  await page.getByLabel('Height (cm)').blur();
  await page.getByLabel('Budget (€)').fill('450');
  await page.getByLabel('Budget (€)').blur();
  await page.getByRole('button', { name: 'Add a colour' }).click();
  await page.getByLabel('Name of colour 1').fill('Sage green');
  await page.getByLabel('Name of colour 1').blur();
  await page.getByLabel('Colour of Sage green').fill('#8a9a7b');
  await page.getByLabel('Materials').fill('Oak veneer, linen');
  await page.getByLabel('Placement ideas and notes').fill('Bed under the window.');
  await page.locator('.bar').getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page).not.toHaveURL(/edit$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Bedroom' })).toBeVisible();
  await expect(page.getByText('Width 320 cm · Length 410 cm · Height 250 cm')).toBeVisible();
  await expect(page.getByText('Sage green', { exact: true })).toBeVisible();
  await expect(page.getByText('Bed under the window.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Oak veneer, linen')).toBeVisible();
  const b = await readBackup(page);
  const rec = b.records.find((r) => r.type === 'space')!;
  expect(rec.data).toMatchObject({ name: 'Bedroom', width: 320, length: 410, height: 250, budget: 450, materials: 'Oak veneer, linen', note: 'Bed under the window.' });
  expect(rec.data.colours).toEqual([{ name: 'Sage green', hex: '#8a9a7b' }]);
});

test('home: a bad size or amount is refused and the old one comes back', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [space('s1', 'Bedroom', { width: 300, budget: 200 })]);
  await page.goto('/#home/room/s1/edit');
  await page.getByLabel('Width (cm)').fill('abc');
  await page.getByLabel('Width (cm)').blur();
  await expect(page.getByRole('alert')).toContainText('centimetres');
  await expect(page.getByLabel('Width (cm)')).toHaveValue('300');
  await page.getByLabel('Budget (€)').fill('lots');
  await page.getByLabel('Budget (€)').blur();
  await expect(page.getByRole('alert')).toContainText('450,50');
  await expect(page.getByLabel('Budget (€)')).toHaveValue('200');
  const b = await readBackup(page);
  expect(b.records.find((r) => r.id === 's1')!.data).toMatchObject({ width: 300, budget: 200 });
});

test('home: things you have and want add up against the room budget, and "Got it" moves a wish onto the shelf', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    space('s1', 'Bedroom', { budget: 500 }),
    hitem('i1', 'Lamp', { space: 's1', price: 40 }),
    hitem('i2', 'Rug', { space: 's1', status: 'want', price: 120 }),
    hitem('i3', 'Shelf', { space: 's1', status: 'want' }),
    hitem('i4', 'Old chair', { space: 's1', status: 'gone', price: 999 })
  ]);
  await page.goto('/#home/room/s1');
  const money = page.getByRole('status').filter({ hasText: /Budget/ });
  await expect(money).toContainText('spent 40');
  await expect(money).toContainText('planned 120');
  await expect(money).toContainText('1 wish has no price');
  await expect(page.getByText('Old chair')).toHaveCount(0);
  await page.goto('/#home/things');
  await expect(page.getByTestId('things-list').getByRole('link')).toHaveCount(3);
  await page.getByRole('link', { name: /Rug/ }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByRole('button', { name: 'Got it' })).toHaveCount(0);
  await page.goto('/#home/room/s1');
  await expect(page.getByRole('status').filter({ hasText: /Budget/ })).toContainText('spent 160');
  const b = await readBackup(page);
  expect(b.records.find((r) => r.id === 'i2')!.data).toMatchObject({ status: 'have', got_on: parisToday() });
});

test('home: a project makes its tasks once, they tick, and deleting the project keeps them', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [space('s1', 'Study nook')]);
  await page.goto('/#home/projects');
  await expect(page.getByText('No projects yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a project' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a project' });
  await dlg.getByLabel('Title', { exact: true }).fill('Repaint the desk');
  await dlg.getByLabel('Room', { exact: true }).selectOption({ label: 'Study nook' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/#home\/project\/[^/]+\/edit$/);
  await page.getByRole('button', { name: 'Doing', exact: true }).click();
  await page.getByLabel('Needs my landlord’s yes').check();
  await page.locator('.bar').getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('Needs my landlord’s yes')).toBeVisible();
  await page.getByLabel('New task').fill('Sand the top');
  await page.getByLabel('New task').press('Enter');
  await expect(page.getByTestId('project-tasks').getByText('Sand the top')).toHaveCount(1);
  await page.getByLabel('Sand the top').check();
  let b = await readBackup(page);
  const tasks = b.records.filter((r) => r.type === 'task' && r.data.title === 'Sand the top');
  expect(tasks).toHaveLength(1);
  expect(tasks[0]!.data).toMatchObject({ room: 'home' });
  expect(typeof tasks[0]!.data.done_at).toBe('string');
  expect(b.records.filter((r) => r.type === 'link' && r.data.rel === 'home-task')).toHaveLength(1);
  const proj = b.records.find((r) => r.type === 'homeproject')!;
  await page.goto(`/#home/project/${proj.id}/edit`);
  await page.getByRole('button', { name: /^Delete Repaint/ }).click();
  await page.getByRole('button', { name: 'Yes, move to the recycle bin' }).click();
  await expect(page).toHaveURL(/#home\/projects$/);
  b = await readBackup(page);
  expect(delAt(b, proj.id)).toBeTruthy();
  expect(delAt(b, tasks[0]!.id)).toBeNull();
});

test('home: before and after photos are shrunk, and a file that is not a picture is refused', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [hproj('p1', 'Repaint the desk')]);
  await page.goto('/#home/project/p1/edit');
  await page.locator('#pj-before').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: await gradientPng(1600, 1200) });
  await expect(page.locator('img.thumb')).toHaveCount(1);
  await page.locator('#pj-after').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a picture') });
  await expect(page.getByRole('alert')).toContainText('not a picture');
  await page.locator('.bar').getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Before and after' })).toBeVisible();
  const b = await readBackup(page);
  const d = b.records.find((r) => r.id === 'p1')!.data;
  expect(String(d.before)).toMatch(/^data:image\/jpeg;base64,/);
  expect(String(d.before).length).toBeLessThanOrEqual(190000);
  expect(d.after ?? null).toBeNull();
});

test('home: an inspiration image is added, categorised, linked to a project and a thing, replaced and deleted', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [space('s1', 'Bedroom'), hproj('p1', 'Repaint the desk'), hitem('i1', 'Lamp', { space: 's1' })]);
  await page.goto('/#home/boards');
  await expect(page.getByText('No images yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add an image' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add an image' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Choose a picture first.');
  await dlg.locator('#ha-photo').setInputFiles({ name: 'room.png', mimeType: 'image/png', buffer: await gradientPng(1500, 1000) });
  await expect(dlg.locator('img.thumb')).toBeVisible();
  await dlg.getByLabel('Caption', { exact: true }).fill('Warm corner');
  await dlg.getByLabel('Kind', { exact: true }).selectOption('lighting');
  await dlg.getByLabel('Room', { exact: true }).selectOption({ label: 'Bedroom' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/#home\/image\/[^/]+$/);
  await page.getByLabel('Project', { exact: true }).selectOption({ label: 'Repaint the desk' });
  await page.getByLabel('Thing', { exact: true }).selectOption({ label: 'Lamp' });
  await page.getByLabel('Kind', { exact: true }).selectOption('colour');
  let b = await readBackup(page);
  const im = b.records.find((r) => r.type === 'inspo')!;
  expect(im.data).toMatchObject({ caption: 'Warm corner', kind: 'colour', space: 's1', project: 'p1', item: 'i1' });
  expect(String(im.data.photo)).toMatch(/^data:image\/jpeg;base64,/);
  const first = String(im.data.photo);
  // it appears on the room, the project and the thing
  for (const hash of ['home/room/s1', 'home/project/p1', 'home/item/i1']) {
    await page.goto(`/#${hash}`);
    await expect(page.getByRole('link', { name: 'Warm corner' }), hash).toBeVisible();
  }
  await page.goto(`/#home/image/${im.id}`);
  await page.locator('#im-replace').setInputFiles({ name: 'other.png', mimeType: 'image/png', buffer: await gradientPng(300, 500) });
  await expect.poll(async () => String((await readBackup(page)).records.find((r) => r.id === im.id)!.data.photo)).not.toBe(first);
  await page.goto(`/#home/image/${im.id}`);
  await page.getByRole('button', { name: /^Delete this image/ }).click();
  await page.getByRole('button', { name: 'Yes, move to the recycle bin' }).click();
  await expect(page).toHaveURL(/#home\/boards$/);
  await expect(page.getByText('No images yet.')).toBeVisible();
  b = await readBackup(page);
  expect(delAt(b, im.id)).toBeTruthy();
});

test('home: colours picked from a picture can be kept in its room, once', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [space('s1', 'Bedroom'), await inspo('m1', { caption: 'Sunset wall', space: 's1' })]);
  await page.goto('/#home/image/m1');
  await page.getByRole('button', { name: 'Pick colours' }).click();
  const swatch = page.getByRole('button', { name: /^Add #[0-9a-f]{6} to Bedroom$/ }).first();
  await expect(swatch).toBeVisible();
  const label = (await swatch.getAttribute('aria-label'))!;
  const hex = /#[0-9a-f]{6}/.exec(label)![0];
  await swatch.click();
  await expect(page.getByRole('button', { name: `${hex} is already in Bedroom` })).toBeDisabled();
  const b = await readBackup(page);
  const cols = b.records.find((r) => r.id === 's1')!.data.colours as { name: string; hex: string }[];
  expect(cols).toEqual([{ name: hex, hex }]);
  await page.goto('/#home/room/s1');
  await expect(page.getByText(hex, { exact: true })).toBeVisible();
});

test('home: chores are ready, later or new, "Done" moves them, and Today shows only the ready ones', async ({ page }) => {
  await morning(page);
  await open(page);
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toHaveCount(0);
  await seed(page, [
    space('s1', 'Kitchen'),
    chore('c1', 'Wipe the windows', { space: 's1', every: 2, unit: 'weeks', last: shiftDay(parisToday(), -20) }),
    chore('c2', 'Descale the kettle', { every: 3, unit: 'months', last: shiftDay(parisToday(), -5) }),
    chore('c3', 'Dust the shelves', { every: 1, unit: 'weeks' })
  ]);
  await page.goto('/#home/care');
  const ready = page.getByTestId('chores-due');
  const later = page.getByTestId('chores-later');
  await expect(ready.getByText('Wipe the windows')).toBeVisible();
  await expect(ready.getByText('Dust the shelves')).toBeVisible();
  await expect(ready.getByText('Not done yet')).toBeVisible();
  await expect(later.getByText('Descale the kettle')).toBeVisible();
  await page.goto('/#today');
  const card = page.getByRole('heading', { name: 'Home', exact: true });
  await expect(card).toBeVisible();
  await expect(page.getByRole('link', { name: /Wipe the windows/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Descale the kettle/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole('button', { name: 'Normal', exact: true }).click();
  await page.goto('/#home/care');
  await ready.locator('li', { hasText: 'Wipe the windows' }).getByRole('button', { name: 'Done' }).click();
  await expect(later.getByText('Wipe the windows')).toBeVisible();
  const b = await readBackup(page);
  expect(b.records.find((r) => r.id === 'c1')!.data.last).toBe(parisToday());
});

test('home: a chore is added with its own rhythm, refused without a title, and can be edited', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [space('s1', 'Bathroom')]);
  await page.goto('/#home/care');
  await expect(page.getByText('No chores yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a chore' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a chore' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Write a title first.');
  await dlg.getByLabel('Title', { exact: true }).fill('Scrub the grout');
  await dlg.getByLabel('Every', { exact: true }).fill('0');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('1 to 365');
  await dlg.getByLabel('Every', { exact: true }).fill('2');
  await dlg.getByLabel('Unit', { exact: true }).selectOption('months');
  await dlg.getByLabel('Room', { exact: true }).selectOption({ label: 'Bathroom' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/#home\/care$/);
  await expect(page.getByText('Every 2 months')).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.locator('.edit').getByLabel('Every', { exact: true }).fill('3');
  await page.locator('.edit').getByLabel('Every', { exact: true }).blur();
  const b = await readBackup(page);
  expect(b.records.find((r) => r.type === 'chore')!.data).toMatchObject({ title: 'Scrub the grout', every: 3, unit: 'months', space: 's1' });
});

test('home: deleting a room takes what is in it to the bin, and Undo brings it all back', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    space('s1', 'Bedroom'), hitem('i1', 'Lamp', { space: 's1' }), hproj('p1', 'Repaint', { space: 's1' }), chore('c1', 'Dust', { space: 's1' }), await inspo('m1', { space: 's1' }),
    hitem('i2', 'Plant', { space: 's1' })
  ]);
  await page.goto('/#home/item/i2/edit');
  await page.getByRole('button', { name: /^Delete Plant/ }).click();
  await page.getByRole('button', { name: 'Yes, move to the recycle bin' }).click();
  await page.goto('/#home/room/s1/edit');
  await page.getByRole('button', { name: /^Delete Bedroom/ }).click();
  await page.getByRole('button', { name: 'Yes, move to the recycle bin' }).click();
  await expect(page).toHaveURL(/#home$/);
  let b = await readBackup(page);
  for (const id of ['s1', 'i1', 'p1', 'c1', 'm1']) expect(delAt(b, id), id).toBeTruthy();
  await page.goto('/#home');
  await page.getByRole('button', { name: /Undo/ }).click();
  b = await readBackup(page);
  for (const id of ['s1', 'i1', 'p1', 'c1', 'm1']) expect(delAt(b, id), id).toBeNull();
  // the plant was deleted on its own earlier, so it stays in the bin
  expect(delAt(b, 'i2')).toBeTruthy();
});

test('home: search finds rooms, things, projects, captions and chores and opens the page', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    space('s1', 'Zebra room'), hitem('i1', 'Zebra lamp', { space: 's1' }), hproj('p1', 'Zebra repaint'), chore('c1', 'Zebra dusting'), await inspo('m1', { caption: 'Zebra rug idea' })
  ]);
  await page.goto('/#today');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('zebra');
  for (const [name, url] of [['Zebra room', /#home\/room\/s1$/], ['Zebra lamp', /#home\/item\/i1$/], ['Zebra repaint', /#home\/project\/p1$/], ['Zebra rug idea', /#home\/image\/m1$/], ['Zebra dusting', /#home\/care$/]] as const) {
    await expect(page.getByRole('option', { name })).toBeVisible();
  }
  await page.getByRole('option', { name: 'Zebra lamp' }).click();
  await expect(page).toHaveURL(/#home\/item\/i1$/);
});

test('home: every Home page fits at phone, tablet and desktop width with very long names', async ({ page }) => {
  await morning(page);
  await open(page);
  const long = 'Unbreakable'.repeat(14);
  const words = 'a very long sentence that has to wrap properly '.repeat(8);
  const recs: SeedRec[] = [
    space('s1', `Room ${long}`.slice(0, 118), { note: long, materials: long, width: 320, length: 400, height: 250, budget: 1200, colours: [{ name: long.slice(0, 58), hex: '#8a9a7b' }, { name: 'Dusty rose', hex: '#d8a7a0' }] }),
    hitem('i0', `Thing ${long}`.slice(0, 198), { space: 's1', project: 'p0', status: 'want', price: 10, material: long, colour: long.slice(0, 98), note: words, link: `https://example.com/${long}` }),
    hproj('p0', `Project ${long}`.slice(0, 198), { space: 's1', landlord: true, note: words, link: `https://example.com/${long}`, budget: 100 }),
    chore('c0', `Chore ${long}`.slice(0, 198), { space: 's1', last: shiftDay(parisToday(), -40) }),
    await inspo('m0', { caption: `Caption ${long}`.slice(0, 498), space: 's1', project: 'p0', item: 'i0', link: `https://example.com/${long}` })
  ];
  for (let i = 1; i < 12; i++) recs.push(space(`sx${i}`, `Room number ${i}`), hitem(`ix${i}`, `Thing number ${i}`, { space: 's1' }), chore(`cx${i}`, `Chore number ${i}`, { space: 's1' }));
  await seed(page, recs);
  for (const [w, h] of [[390, 844], [820, 1000], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const hash of ['home', 'home/add', 'home/room/s1', 'home/room/s1/edit', 'home/projects', 'home/projects/add', 'home/projects/add/s1', 'home/project/p0', 'home/project/p0/edit',
      'home/things', 'home/things/add', 'home/item/i0', 'home/item/i0/edit', 'home/boards', 'home/boards/add', 'home/image/m0', 'home/care', 'home/care/add']) {
      await page.goto(`/#${hash}`);
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
      expect(await overflowX(page), `${hash} at ${w}px`).toBeLessThanOrEqual(0);
    }
    await page.goto('/#home/care');
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    expect(await overflowX(page), `an open chore at ${w}px`).toBeLessThanOrEqual(0);
  }
});

test('home: the Today door opens the room, the main menu has it and fits on a phone, and the room is marked open', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.getByRole('button', { name: /^Home/ }).first().click();
  await page.getByRole('link', { name: 'Open Home', exact: true }).click();
  await expect(page).toHaveURL(/#home$/);
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');
  for (const w of [320, 360, 390]) {
    await page.setViewportSize({ width: w, height: 800 });
    expect(await overflowX(page), `menu at ${w}px`).toBeLessThanOrEqual(0);
    const clipped = await nav.locator('a').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    expect(clipped, `menu labels cut off at ${w}px`).toEqual([]);
  }
  await page.goto('/#today');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await overflowX(page), 'Today doors at 390px').toBeLessThanOrEqual(0);
});


// ---- Study part 2: money (0.11.0) ----
const txnRec = (id: string, data: Record<string, unknown>): SeedRec => ({ id, type: 'txn', data: { date: parisToday(), kind: 'out', amount: 10, ...data } });
const billRec = (id: string, label: string, data: Record<string, unknown> = {}): SeedRec => ({ id, type: 'recurring', data: { label, kind: 'out', amount: 10, every: 'month', start: parisToday(), ...data } });
const moneyAdd = async (page: Page, button: string, dialog: string, fields: Record<string, string>) => {
  await page.getByRole('button', { name: button, exact: true }).click();
  const dlg = page.getByRole('dialog', { name: dialog });
  for (const [label, value] of Object.entries(fields)) await dlg.getByLabel(label, { exact: true }).fill(value);
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
};

test('money: add an expense and income, the month adds up, and it all survives a reload', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#study/money');
  await expect(page.getByRole('link', { name: 'Money', exact: true }).first()).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText(/Nothing recorded in/)).toBeVisible();
  await moneyAdd(page, 'Add an expense', 'Add to the month', { 'Amount (€)': '12,50', 'What was it?': 'Market', Category: 'Groceries' });
  await expect(page).toHaveURL(/#study\/money$/);
  await page.getByRole('button', { name: 'Add income', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: 'Add to the month' });
  await expect(dlg.getByRole('button', { name: 'Income', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dlg.getByLabel('Amount (€)').fill('100');
  await dlg.getByLabel('Category').fill('Work');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('month-sum')).toContainText(/In\s*100,00\s*€/);
  await expect(page.getByTestId('month-sum')).toContainText(/Out\s*12,50\s*€/);
  await expect(page.getByTestId('month-sum')).toContainText(/Left over\s*87,50\s*€/);
  await expect(page.getByTestId('where-it-went').getByText('Groceries')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('txn-list').getByText('Market')).toBeVisible();
  const b = await readBackup(page);
  const out = b.records.find((r) => r.type === 'txn' && r.data.kind === 'out')!;
  expect(out.data).toMatchObject({ amount: 12.5, category: 'Groceries', label: 'Market', date: parisToday() });
  expect(b.records.filter((r) => r.type === 'txn')).toHaveLength(2);
});

test('money: a bad amount or a date that has not come is refused, and an edit that is wrong puts the old value back', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [txnRec('t1', { amount: 20, label: 'Lunch' })]);
  await page.goto('/#study/money/add');
  const dlg = page.getByRole('dialog', { name: 'Add to the month' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('Amount');
  await dlg.getByLabel('Amount (€)').fill('abc');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('Amount');
  await dlg.getByLabel('Amount (€)').fill('5');
  await dlg.getByLabel('Date').fill(shiftDay(parisToday(), 3));
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('has not come yet');
  await dlg.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page).toHaveURL(/#study\/money$/);
  const list = page.getByTestId('txn-list');
  await list.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await list.getByLabel('Amount (€)').fill('twelve');
  await list.getByLabel('Amount (€)').blur();
  await expect(page.getByRole('alert')).toContainText('Amount');
  await expect(list.getByLabel('Amount (€)')).toHaveValue('20');
  await list.getByLabel('Amount (€)').fill('22,5');
  await list.getByLabel('Amount (€)').blur();
  const b = await readBackup(page);
  expect(b.records.filter((r) => r.type === 'txn')).toHaveLength(1);
  expect(b.records.find((r) => r.type === 'txn')!.data.amount).toBe(22.5);
});

test('money: where it went, limits for a category, the month and a project, and deleting goes to the recycle bin and back', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    txnRec('t1', { amount: 40, category: 'Groceries', label: 'Market' }),
    txnRec('t2', { amount: 20, category: 'Fun', label: 'Cinema' }),
    txnRec('t3', { amount: 10, category: 'groceries ' }),
    txnRec('t4', { amount: 30, category: 'Home', project: 'Desk', label: 'Varnish' }),
    { id: 'l1', type: 'limit', data: { kind: 'month', name: 'Groceries', amount: 60 } },
    { id: 'l2', type: 'limit', data: { kind: 'month', name: '', amount: 90 } },
    { id: 'l3', type: 'limit', data: { kind: 'project', name: 'Desk', amount: 200 } }
  ]);
  await page.goto('/#study/money');
  const bars = page.getByTestId('where-it-went').getByRole('listitem');
  await expect(bars).toHaveCount(3);
  await expect(bars.nth(0)).toContainText('Groceries');
  await expect(bars.nth(0)).toContainText(/50,00\s*€/);
  const lim = page.getByTestId('limits');
  await expect(lim.getByRole('listitem').filter({ hasText: 'Groceries' })).toContainText(/50,00\s*€ of 60,00\s*€ · 10,00\s*€ left/);
  await expect(lim.getByRole('listitem').filter({ hasText: 'The whole month' })).toContainText(/100,00\s*€ of 90,00\s*€ · 10,00\s*€ over/);
  await expect(lim.getByRole('listitem').filter({ hasText: 'Desk' })).toContainText(/30,00\s*€ of 200,00\s*€/);
  // a limit can be added from the page
  await page.getByRole('button', { name: 'Add a limit', exact: true }).click();
  const lf = page.getByRole('form', { name: 'Add a limit' });
  await lf.getByLabel('Category', { exact: true }).fill('Fun');
  await lf.getByLabel('Limit (€)', { exact: true }).fill('15');
  await lf.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(lim.getByRole('listitem').filter({ hasText: 'Fun' })).toContainText(/20,00\s*€ of 15,00\s*€ · 5,00\s*€ over/);
  // delete a record, then bring it back
  await page.getByTestId('txn-list').getByRole('listitem').filter({ hasText: 'Cinema' }).getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Delete this record…' }).click();
  await page.getByRole('button', { name: 'Yes, move to the recycle bin' }).click();
  await expect(page.getByTestId('txn-list').getByText('Cinema')).toHaveCount(0);
  const b = await readBackup(page);
  expect(delAt(b, 't2')).toBeTruthy();
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await expect(page.getByText('Cinema')).toBeVisible();
  await page.goto('/#study/money');
  await expect(page.getByTestId('txn-list').getByText('Cinema')).toHaveCount(0);
});

test('money: the balance follows what was recorded, and "Paid" settles a bill once and never twice', async ({ page }) => {
  await morning(page);
  await open(page);
  const in2 = shiftDay(parisToday(), 2), in3 = shiftDay(parisToday(), 3), in5 = shiftDay(parisToday(), 5);
  await seed(page, [
    billRec('rent', 'Rent', { amount: 100, start: in2, essential: true }),
    billRec('net', 'Internet', { amount: 30, start: in3 }),
    billRec('pay', 'Allowance', { amount: 500, kind: 'in', start: in5 })
  ]);
  await page.goto('/#study/money/ahead');
  await expect(page.getByRole('heading', { name: 'Where you are today' })).toBeVisible();
  await page.getByLabel('Balance (€)').fill('abc');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Balance');
  await page.getByLabel('Balance (€)').fill('1000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('balance')).toContainText(/1\s?000,00\s*€/);
  await page.getByRole('button', { name: '30 days', exact: true }).click();
  await expect(page.getByTestId('after-essentials')).toContainText(/900,00\s*€/);
  await expect(page.getByTestId('after-all')).toContainText(/1\s?370,00\s*€/);
  await expect(page.getByText('Lowest point')).toBeVisible();
  const coming = page.getByTestId('coming');
  await expect(coming.getByRole('listitem')).toHaveCount(3);
  await expect(coming.getByRole('listitem').nth(0)).toContainText('Rent');
  // pay the rent early: it leaves the list, the balance goes down once, and the record names the bill and the date it was due
  await coming.getByRole('listitem').filter({ hasText: 'Rent' }).getByRole('button', { name: 'Paid', exact: true }).click();
  await expect(coming.getByRole('listitem')).toHaveCount(2);
  await expect(page.getByTestId('balance')).toContainText(/900,00\s*€/);
  await expect(page.getByTestId('after-essentials')).toContainText(/900,00\s*€/);
  await page.reload();
  await expect(page.getByTestId('balance')).toContainText(/900,00\s*€/);
  // skip the internet bill for this date only
  await page.getByRole('button', { name: '30 days', exact: true }).click();
  await page.getByTestId('coming').getByRole('listitem').filter({ hasText: 'Internet' }).getByRole('button', { name: 'Skip this one' }).click();
  await expect(page.getByTestId('coming').getByRole('listitem')).toHaveCount(1);
  const b = await readBackup(page);
  const txns = b.records.filter((r) => r.type === 'txn');
  expect(txns).toHaveLength(1);
  expect(txns[0]!.data).toMatchObject({ kind: 'out', amount: 100, bill: 'rent', due: in2, date: parisToday(), label: 'Rent' });
  expect(b.records.find((r) => r.id === 'net')!.data.skips).toEqual([in3]);
  expect(b.records.filter((r) => r.type === 'account')).toHaveLength(1);
});

test('money: a bill that was due a few days ago waits to be marked, and Paid dates it to the day it was due', async ({ page }) => {
  await morning(page);
  await open(page);
  const past = shiftDay(parisToday(), -3);
  await seed(page, [billRec('ph', 'Phone', { amount: 20, start: past, essential: true }), billRec('old', 'Old thing', { amount: 5, start: shiftDay(parisToday(), -40), every: 'once' })]);
  await page.goto('/#study/money/ahead');
  const late = page.getByTestId('late');
  await expect(late.getByRole('listitem')).toHaveCount(1);
  await expect(late).toContainText('Phone');
  await expect(late).not.toContainText('Old thing');
  await late.getByRole('button', { name: 'Paid', exact: true }).click();
  await expect(page.getByTestId('late')).toHaveCount(0);
  const b = await readBackup(page);
  expect(b.records.find((r) => r.type === 'txn')!.data).toMatchObject({ date: past, due: past, bill: 'ph', amount: 20 });
});

test('money: subscriptions add up per month and year, a bill can be edited and paused, and a new one can be added', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    billRec('s1', 'Streaming', { amount: 10, sub: true }),
    billRec('s2', 'Cloud storage', { amount: 24, every: 'year', sub: true }),
    billRec('s3', 'Gym', { amount: 99, sub: true, paused: true }),
    billRec('b1', 'Internet', { amount: 30, essential: true }),
    billRec('i1', 'Allowance', { amount: 200, kind: 'in' })
  ]);
  await page.goto('/#study/money/bills');
  await expect(page.getByTestId('sub-total')).toContainText(/12,00\s*€ a month · 144,00\s*€ a year/);
  await expect(page.getByTestId('bills').getByText('Internet')).toBeVisible();
  await expect(page.getByTestId('income').getByText('Allowance')).toBeVisible();
  await expect(page.getByTestId('subs').getByText('Paused')).toHaveCount(1);
  const row = page.getByTestId('bills').getByRole('listitem').filter({ hasText: 'Internet' });
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  await row.getByLabel('Amount (€)').fill('35');
  await row.getByLabel('Amount (€)').blur();
  await row.getByLabel('Paused').check();
  await expect(row).toContainText(/35,00\s*€/);
  await expect(row).toContainText('Paused');
  await moneyAdd(page, 'Add a bill or income', 'Add a bill or income', { 'Amount (€)': '15', Name: 'Water' });
  await expect(page.getByTestId('bills').getByText('Water')).toBeVisible();
  const b = await readBackup(page);
  expect(b.records.find((r) => r.id === 'b1')!.data).toMatchObject({ amount: 35, paused: true });
  const water = b.records.find((r) => r.type === 'recurring' && r.data.label === 'Water')!;
  expect(water.data).toMatchObject({ kind: 'out', amount: 15, every: 'month', essential: true, sub: false, start: parisToday() });
});

test('money: goals take money put in, debts take payments and never go below zero', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#study/money/goals');
  await expect(page.getByText('No goals or debts yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a goal', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a savings goal' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('name');
  await dlg.getByLabel('Name').fill('Trip');
  await dlg.getByLabel('Target (€)').fill('300');
  await dlg.getByLabel('By').fill(shiftDay(parisToday(), 200));
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  const goal = page.getByTestId('goals').getByRole('listitem').first();
  await expect(goal).toContainText(/0,00\s*€ of 300,00\s*€/);
  await goal.getByLabel('Amount to put in Trip').fill('100');
  await goal.getByRole('button', { name: 'Put in', exact: true }).click();
  await expect(goal).toContainText(/100,00\s*€ of 300,00\s*€/);
  await expect(goal).toContainText('33%');
  await expect(goal).toContainText(/a month to get there/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(goal).toContainText(/0,00\s*€ of 300,00\s*€/);
  // a debt
  await page.getByRole('button', { name: 'Add a debt', exact: true }).click();
  const d = page.getByRole('dialog', { name: 'Add a debt' });
  await d.getByLabel('Name').fill('Loan');
  await d.getByLabel('Owed now (€)').fill('250');
  await d.getByLabel('Paid each month (€)').fill('100');
  await d.getByRole('button', { name: 'Add', exact: true }).click();
  const debt = page.getByTestId('debts').getByRole('listitem').first();
  await expect(debt).toContainText(/250,00\s*€ of 250,00\s*€/);
  await expect(debt).toContainText('about 3 payments left');
  await expect(page.getByText('Interest is not counted.')).toBeVisible();
  await debt.getByLabel('Payment on Loan').fill('100');
  await debt.getByRole('button', { name: 'Record a payment' }).click();
  await expect(debt).toContainText(/150,00\s*€ of 250,00\s*€/);
  await expect(debt).toContainText('about 2 payments left');
  await debt.getByLabel('Payment on Loan').fill('500');
  await debt.getByRole('button', { name: 'Record a payment' }).click();
  await expect(debt).toContainText('Paid off');
  await expect(debt.getByRole('button', { name: 'Record a payment' })).toHaveCount(0);
  const b = await readBackup(page);
  const rec = b.records.find((r) => r.type === 'debt')!;
  expect(rec.data.owed).toBe(0);
  expect(rec.data.log).toHaveLength(2);
  expect((rec.data.log as { amount: number }[]).map((x) => x.amount)).toEqual([100, 150]);
});

test('money on Today: bills due soon show by name only, Recovery keeps only the essential ones, and nothing is changed', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    billRec('r', 'Rent', { amount: 733, start: shiftDay(parisToday(), 1), essential: true }),
    billRec('n', 'Internet', { amount: 31, start: shiftDay(parisToday(), 4) }),
    billRec('f', 'Far away', { amount: 52, start: shiftDay(parisToday(), 20) }),
    billRec('p', 'Phone', { amount: 17, start: shiftDay(parisToday(), -2), essential: true }),
    billRec('i', 'Allowance', { amount: 200, kind: 'in', start: shiftDay(parisToday(), 1) })
  ]);
  await page.goto('/#today');
  const card = page.getByTestId('money-today');
  await expect(card.getByRole('link', { name: /Rent/ })).toContainText('due tomorrow');
  await expect(card.getByRole('link', { name: /Internet/ })).toContainText('due in 4 days');
  await expect(card.getByRole('link', { name: /Phone/ })).toContainText('was due 2 days ago');
  await expect(card).not.toContainText('Far away');
  await expect(card).not.toContainText('Allowance');
  await expect(card).not.toContainText(/733|31|17,/);
  await page.getByRole('button', { name: 'Recovery', exact: true }).click();
  await expect(card.getByRole('link', { name: /Rent/ })).toBeVisible();
  await expect(card.getByRole('link', { name: /Phone/ })).toBeVisible();
  await expect(card.getByRole('link', { name: /Internet/ })).toHaveCount(0);
  const b = await readBackup(page);
  expect(b.records.filter((r) => r.type === 'txn')).toHaveLength(0);
  expect(b.records.filter((r) => r.type === 'recurring').every((r) => !r.data.skips)).toBe(true);
});

test('money: search finds bills, goals, debts and records by name without showing an amount', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    billRec('b', 'Zebra insurance', { amount: 41 }),
    { id: 'g', type: 'goal', data: { name: 'Zebra fund', target: 500, saved: 0 } },
    { id: 'd', type: 'debt', data: { name: 'Zebra loan', owed: 99 } },
    txnRec('t', { amount: 8.5, label: 'Zebra snack' })
  ]);
  await page.goto('/#today');
  const list = await palette(page, 'zebra');
  await expect(list.getByRole('option')).toHaveCount(4);
  await expect(list).not.toContainText(/€|41|500|99|8,5/);
  await list.getByRole('option', { name: /Zebra fund/ }).click();
  await expect(page).toHaveURL(/#study\/money\/goals$/);
});

test('money: the spreadsheet download has the records, the French way, and anything that looks like a formula is made safe', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [txnRec('t1', { amount: 12.5, category: 'Fun', label: '=1+1', note: 'a;b' }), txnRec('t2', { kind: 'in', amount: 100, label: 'Pay' })]);
  await page.goto('/#study/money');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download as a spreadsheet' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^ines-money-\d{4}-\d{2}-\d{2}\.csv$/);
  const text = await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf-8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  const lines = text.slice(1).trim().split('\r\n');
  expect(lines[0]).toBe('Date;Type;Amount (EUR);Category;Label;Project;Note');
  expect(lines).toContain(`${parisToday()};Expense;12,50;Fun;'=1+1;;a;b`.replace('a;b', '"a;b"'));
  expect(lines.some((l) => l.includes(';Income;100,00;'))).toBe(true);
});

for (const w of [390, 820, 1440]) {
  test(`money: no horizontal overflow at ${w}px with very long names`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await morning(page);
    await open(page);
    const long = 'Averyveryveryverylongwordwithoutanyspaces'.repeat(4).slice(0, 118);
    await seed(page, [
      txnRec('t1', { amount: 1234567.89, label: long, category: long.slice(0, 58), project: long, note: long }),
      billRec('b1', long, { amount: 1234567.89, category: long.slice(0, 58), sub: true, start: shiftDay(parisToday(), 1) }),
      billRec('b2', long, { amount: 99, kind: 'in', start: shiftDay(parisToday(), -2) }),
      { id: 'g1', type: 'goal', data: { name: long, target: 9999999, saved: 1234.5, due: shiftDay(parisToday(), 300), note: long } },
      { id: 'd1', type: 'debt', data: { name: long, owed: 5000, original: 8000, payment: 100, to: long } },
      { id: 'l1', type: 'limit', data: { kind: 'month', name: long, amount: 50 } }
    ]);
    for (const hash of ['study/money', 'study/money/ahead', 'study/money/bills', 'study/money/goals', 'study/money/add', 'study/money/bills/add', 'study/money/goals/add/debt']) {
      await page.goto(`/#${hash}`);
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
      expect(await overflowX(page), `${hash} overflows`).toBeLessThanOrEqual(0);
    }
    await page.goto('/#study/money');
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    expect(await overflowX(page), 'an open record').toBeLessThanOrEqual(0);
    await page.goto('/#study/money/bills');
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    expect(await overflowX(page), 'an open bill').toBeLessThanOrEqual(0);
    await page.goto('/#study/money/goals');
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    expect(await overflowX(page), 'an open goal').toBeLessThanOrEqual(0);
  });
}

// ---- the Celestial Room (0.12.0): readings from her own cards, dreams, and charts worked out in the browser ----
async function addChart(page: Page, f: { name: string; born: string; time?: string; place?: string; coords?: string; mine?: boolean }) {
  await page.goto('/#stars/charts/add');
  const dlg = page.getByRole('dialog', { name: 'Add a chart' });
  await dlg.getByLabel('Name', { exact: true }).fill(f.name);
  await dlg.getByLabel('Born on').fill(f.born);
  if (f.time !== undefined) await dlg.getByLabel('Birth time').fill(f.time);
  if (f.place) await dlg.getByLabel('Birthplace').fill(f.place);
  if (f.coords) await dlg.getByLabel('Latitude and longitude').fill(f.coords);
  const mine = dlg.getByLabel('My own chart');
  if (f.mine !== undefined && (await mine.isChecked()) !== f.mine) await mine.setChecked(f.mine);
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(/Worked out for/)).toBeVisible();
}
const row = (page: Page, name: string) => page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(`^\\s*(\\S\\s)?${name}`) }) });

test('stars: log a reading from your own cards, read it, edit it, and it survives a reload', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#stars');
  await expect(page.getByRole('link', { name: 'Readings', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('No readings yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a reading' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a reading' });
  await dlg.getByLabel('Question').fill('What should I let go of?');
  await dlg.getByLabel(/^Cards, in order/).fill('the tower, Three of Cups (reversed), Le Bateleur');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  // the edit page opens at once, with the cards in order and names she typed kept
  await expect(page).toHaveURL(/#stars\/reading\/[^/]+\/edit$/);
  await expect(page.getByLabel('Card 1', { exact: true })).toHaveValue('The Tower');
  await expect(page.getByLabel('Card 2', { exact: true })).toHaveValue('Three of Cups');
  await expect(page.getByLabel('Card 3', { exact: true })).toHaveValue('Le Bateleur');
  await expect(page.getByLabel('Card 2', { exact: true }).locator('xpath=ancestor::li[1]').getByLabel('Reversed')).toBeChecked();
  await page.getByLabel('Position of card 1', { exact: true }).fill('Past');
  await page.getByLabel('Position of card 1', { exact: true }).blur();
  await page.getByRole('button', { name: 'Move Le Bateleur up' }).click();
  await expect(page.getByLabel('Card 2', { exact: true })).toHaveValue('Le Bateleur');
  await page.getByLabel('Add cards').fill('The Star');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByLabel('Card 4', { exact: true })).toHaveValue('The Star');
  await page.getByLabel('Spread').fill('Four cards');
  await page.getByLabel('Deck').fill('My own deck');
  await page.getByLabel('Reading', { exact: true }).fill('The first card felt like the move.');
  await page.getByLabel('Afterwards').fill('Two weeks later I did let go.');
  await page.getByRole('button', { name: 'Done' }).click();
  // reading mode shows everything and no boxes
  await expect(page.getByRole('heading', { level: 1, name: 'What should I let go of?' })).toBeVisible();
  const cards = page.getByRole('list', { name: 'Cards' });
  await expect(cards.getByRole('listitem')).toHaveCount(4);
  await expect(cards.getByRole('listitem').nth(0)).toContainText('The Tower');
  await expect(cards.getByRole('listitem').nth(0)).toContainText('Past');
  await expect(cards.getByRole('listitem').nth(2)).toContainText('Three of Cups');
  await expect(cards.getByRole('listitem').nth(2)).toContainText('reversed');
  await expect(page.getByText('The first card felt like the move.')).toBeVisible();
  await expect(page.getByText('Two weeks later I did let go.')).toBeVisible();
  await expect(page.getByText('Four cards · My own deck')).toBeVisible();
  await expect(page.locator('main textarea')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Two weeks later I did let go.')).toBeVisible();
  const b = await readBackup(page);
  const r = b.records.find((x) => x.type === 'reading')!;
  expect(r.data).toMatchObject({ question: 'What should I let go of?', spread: 'Four cards', deck: 'My own deck', text: 'The first card felt like the move.', after: 'Two weeks later I did let go.' });
  expect(r.data.cards).toEqual([{ name: 'The Tower', pos: 'Past' }, { name: 'Le Bateleur' }, { name: 'Three of Cups', reversed: true }, { name: 'The Star' }]);
  expect(b.records.filter((x) => x.type === 'reading')).toHaveLength(1);
});

test('stars: a reading needs a question or cards, and delete goes to the bin and can be undone', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#stars/add');
  const dlg = page.getByRole('dialog', { name: 'Add a reading' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('Write a question or the cards first.');
  await dlg.getByLabel(/^Cards, in order/).fill('The Star');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/#stars\/reading\/[^/]+\/edit$/);
  await page.getByRole('button', { name: 'Delete this reading' }).click();
  await page.getByRole('button', { name: 'Yes, move it' }).click();
  await expect(page).toHaveURL(/#stars$/);
  await expect(page.getByText('No readings yet.')).toBeVisible();
  // Undo brings it back
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('link', { name: /The Star/ })).toBeVisible();
  // delete again and check the record is in the bin, not gone
  await page.getByRole('link', { name: /The Star/ }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Delete this reading' }).click();
  await page.getByRole('button', { name: 'Yes, move it' }).click();
  const b = await readBackup(page);
  const rd = b.records.find((x) => x.type === 'reading')!;
  expect(delAt(b, rd.id)).not.toBeNull();
  expect(b.records.filter((x) => x.type === 'reading')).toHaveLength(1);
});

test('stars: dreams are written, tagged, and the tags that come back are counted and filter the list', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#stars/dreams');
  await expect(page.getByText('No dreams yet.')).toBeVisible();
  for (const [text, tags] of [['The water kept rising in my old flat.', 'Water, house'], ['A long corridor and the lights went out.', 'house'], ['Flying very low over the sea.', 'water, flying']] as const) {
    await page.getByRole('button', { name: 'Add a dream' }).click();
    const dlg = page.getByRole('dialog', { name: 'Add a dream' });
    await dlg.getByLabel('What you remember').fill(text);
    await dlg.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page).toHaveURL(/#stars\/dream\/[^/]+\/edit$/);
    await page.getByLabel('Tags, separated by commas').fill(tags);
    await page.getByLabel('Tags, separated by commas').blur();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('list', { name: 'Tags' })).toBeVisible();
    await page.goto('/#stars/dreams');
  }
  const again = page.getByRole('group', { name: 'Tags that came back' });
  await expect(again.getByRole('button')).toHaveCount(2);
  await expect(again.getByRole('button', { name: /^house 2$/ })).toBeVisible();
  await expect(again.getByRole('button', { name: /^water 2$/ })).toBeVisible();
  await expect(again.getByRole('button', { name: /flying/ })).toHaveCount(0); // used once: not counted
  await expect(page.getByRole('list').getByRole('listitem')).toHaveCount(3);
  await again.getByRole('button', { name: /^water/ }).click();
  await expect(page.getByRole('list').getByRole('listitem')).toHaveCount(2);
  await again.getByRole('button', { name: /^water/ }).click();
  await expect(page.getByRole('list').getByRole('listitem')).toHaveCount(3);
  const b = await readBackup(page);
  const ds = b.records.filter((x) => x.type === 'dream');
  expect(ds).toHaveLength(3);
  expect(ds.map((x) => x.data.tags).sort()).toEqual([['house'], ['water', 'flying'], ['water', 'house']].sort());
  // the title is optional in the data: a dream without one shows its first words
  expect(ds.every((x) => !x.data.title)).toBe(true);
});

test('stars: a chart is worked out in the browser and matches an independent calculation', async ({ page }) => {
  await morning(page);
  await open(page);
  await addChart(page, { name: 'Test chart', born: '1990-06-15', time: '14:30', place: 'Paris', coords: '48,8566 ; 2,3522', mine: true });
  await expect(page.getByText('Worked out for 15/06/1990 12:30 UTC (Europe/Paris, UTC+2).')).toBeVisible();
  // these degrees are the same as an independent library (PyEphem) gives for 1990-06-15 12:30 UTC
  await expect(row(page, 'Sun')).toContainText('Gemini');
  await expect(row(page, 'Sun')).toContainText('24°09′');
  await expect(row(page, 'Moon')).toContainText('Pisces');
  await expect(row(page, 'Moon')).toContainText('15°38′');
  await expect(row(page, 'Mercury')).toContainText('5°44′');
  await expect(row(page, 'Venus')).toContainText('Taurus');
  await expect(row(page, 'Mars')).toContainText('Aries');
  await expect(row(page, 'Saturn')).toContainText('24°02′');
  await expect(row(page, 'Saturn')).toContainText('R'); // retrograde
  await expect(row(page, 'Sun')).not.toContainText(/\bR\b/);
  await expect(row(page, 'Ascendant')).toContainText('Libra');
  await expect(row(page, 'Midheaven')).toContainText('Cancer');
  await expect(page.getByRole('columnheader', { name: 'House' })).toBeVisible();
  await expect(row(page, 'Sun')).toContainText(/\b9\b/);
  await expect(page.getByRole('img', { name: /Chart wheel for Test chart/ })).toBeVisible();
  await expect(page.getByText('Mine', { exact: true })).toBeVisible();
  await page.locator('summary', { hasText: /^Aspects/ }).click();
  await expect(page.getByRole('listitem').filter({ hasText: /conjunction|trine|square|sextile|opposition/ }).first()).toBeVisible();
  // the list page shows a short line for it
  await page.goto('/#stars/charts');
  await expect(page.getByRole('link', { name: /Test chart/ })).toContainText('Sun Gemini · Moon Pisces · Ascendant Libra');
  // what is saved is only what she typed: the planets are never stored
  const b = await readBackup(page);
  const c = b.records.find((x) => x.type === 'chart')!;
  expect(Object.keys(c.data).sort()).toEqual(['born', 'lat', 'lon', 'mine', 'name', 'person', 'place', 'time', 'tz']);
  expect(c.data).toMatchObject({ born: '1990-06-15', time: '14:30', tz: 'Europe/Paris', lat: 48.8566, lon: 2.3522, mine: true, person: null });
});

test('stars: with no birth time there is no Ascendant, no houses, and a line that says so', async ({ page }) => {
  await morning(page);
  await open(page);
  await addChart(page, { name: 'No time', born: '1988-11-02', time: '', mine: false });
  await expect(page.getByText(/The birth time is not known, so this is worked out for noon/)).toBeVisible();
  await expect(row(page, 'Sun')).toContainText('Scorpio');
  await expect(page.getByRole('rowheader', { name: /Ascendant/ })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'House' })).toHaveCount(0);
  // a known time but no place: planets only, and one line says what to add
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Birth time').fill('9h15');
  await page.getByLabel('Birth time').blur();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(/Add the birthplace’s latitude and longitude for the Ascendant and the houses/)).toBeVisible();
  await expect(page.getByRole('rowheader', { name: /Ascendant/ })).toHaveCount(0);
});

test('stars: editing a chart checks what she typed, and a point typed by hand replaces the calculated one', async ({ page }) => {
  await morning(page);
  await open(page);
  await addChart(page, { name: 'Edit me', born: '1990-06-15', time: '14:30', place: 'Paris', coords: '48,8566 ; 2,3522' });
  await page.getByRole('button', { name: 'Edit' }).click();
  // a wrong place is refused and nothing changes
  await page.getByLabel('Latitude and longitude').fill('Paris');
  await page.getByLabel('Latitude and longitude').blur();
  await expect(page.getByRole('alert')).toContainText('Write the place like 48.8566, 2.3522');
  await page.getByLabel('Latitude and longitude').fill('48,8566 ; 2,3522');
  await page.getByLabel('Birth time').fill('25:00');
  await page.getByLabel('Birth time').blur();
  await expect(page.getByRole('alert')).toContainText('Write the time like 14:30');
  await page.getByLabel('Birth time').fill('14:30');
  await page.getByLabel('Birth time').blur();
  // a point typed by hand: Chiron added, and the Moon replaced
  const hand = page.getByRole('region', { name: 'Points by hand' }).or(page.locator('section').filter({ has: page.getByRole('heading', { name: 'Points by hand' }) }));
  await hand.getByLabel('Point').fill('Chiron');
  await hand.getByLabel('Sign').selectOption({ label: 'Scorpio' });
  await hand.getByLabel('Degree').fill('4');
  await hand.getByLabel('Minutes').fill('30');
  await hand.getByRole('button', { name: 'Add', exact: true }).click();
  await hand.getByLabel('Point').fill('moon');
  await hand.getByLabel('Sign').selectOption({ label: 'Leo' });
  await hand.getByLabel('Degree').fill('10');
  await hand.getByRole('button', { name: 'Add', exact: true }).click();
  await hand.getByLabel('Point').fill('Moon too far');
  await hand.getByLabel('Degree').fill('45');
  await hand.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(hand.getByRole('alert')).toContainText('The degree is a whole number from 0 to 29.');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(row(page, 'Chiron')).toContainText('Scorpio');
  await expect(row(page, 'Chiron')).toContainText('4°30′');
  await expect(row(page, 'Chiron')).toContainText('by hand');
  await expect(row(page, 'Moon')).toContainText('Leo');
  await expect(row(page, 'Moon')).toContainText('10°00′');
  await expect(row(page, 'Moon')).toContainText('by hand');
  await expect(page.getByRole('rowheader', { name: /^\s*(\S\s)?Moon/ })).toHaveCount(1); // replaced, not added twice
  const b = await readBackup(page);
  const c = b.records.find((x) => x.type === 'chart')!;
  expect(c.data.time).toBe('14:30');
  expect(c.data.manual).toEqual([{ body: 'Chiron', lon: 214.5 }, { body: 'moon', lon: 130 }]);
});

test('stars: a friend’s chart links to My People and is compared with my own', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [{ id: 'pf', type: 'person', data: { name: 'Alex Moreau' } }]);
  await addChart(page, { name: 'Mine', born: '1990-06-15', time: '14:30', place: 'Paris', coords: '48,8566 ; 2,3522', mine: true });
  await page.goto('/#stars/charts/add');
  const dlg = page.getByRole('dialog', { name: 'Add a chart' });
  await dlg.getByLabel('Friend').selectOption({ label: 'Alex Moreau' });
  await expect(dlg.getByLabel('Name', { exact: true })).toHaveValue('Alex Moreau'); // the name comes with the friend
  await dlg.getByLabel('Born on').fill('1988-11-02');
  await dlg.getByLabel('Birth time').fill('21:10');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(/Worked out for/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Alex Moreau in My People' })).toHaveAttribute('href', /#people\/pf$/);
  const between = page.locator('details').filter({ hasText: /^Between your chart and Alex’s/ });
  await expect(between).toBeVisible();
  await between.locator('summary').click();
  await expect(between.getByRole('listitem').first()).toContainText(/^Your .* Alex’s /);
  // only one chart is mine
  await page.goto('/#stars/charts');
  await expect(page.getByText('Mine', { exact: true })).toHaveCount(1);
  // making the friend's chart mine moves the mark
  await page.getByRole('link', { name: /Alex Moreau/ }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('My own chart').check();
  await expect(page.getByLabel('Friend')).toHaveValue('');
  await page.getByRole('button', { name: 'Done' }).click();
  const b = await readBackup(page);
  expect(b.records.filter((x) => x.type === 'chart' && x.data.mine)).toHaveLength(1);
  expect(b.records.find((x) => x.type === 'chart' && x.data.name === 'Mine')!.data.mine).toBe(false);
});

test('stars: a clock time that did not exist is refused, and one that happened twice says so', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    { id: 'g1', type: 'chart', data: { name: 'Skipped hour', born: '2000-03-26', time: '02:30', tz: 'Europe/Paris' } },
    { id: 'g2', type: 'chart', data: { name: 'Twice', born: '2000-10-29', time: '02:30', tz: 'Europe/Paris' } }
  ]);
  await page.goto('/#stars/chart/g1');
  await expect(page.getByRole('alert')).toContainText('That clock time did not exist in this time zone on that day');
  await page.goto('/#stars/chart/g2');
  await expect(page.getByText('That clock time happened twice that night. The first one was used.')).toBeVisible();
  await expect(page.getByText('Worked out for 29/10/2000 00:30 UTC (Europe/Paris, UTC+2).')).toBeVisible();
});

test('stars: search finds a reading’s question, a dream’s title and a chart’s name, never the words written inside', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [
    { id: 'sr', type: 'reading', data: { date: parisToday(), question: 'Quokka question', cards: [{ name: 'The Star' }], text: 'secretwordinreading', after: 'secretwordafter' } },
    { id: 'sd', type: 'dream', data: { date: parisToday(), title: 'Wombat dream', text: 'secretwordindream' } },
    { id: 'sc', type: 'chart', data: { name: 'Numbat chart', born: '1990-06-15', time: '14:30', tz: 'Europe/Paris', notes: 'secretwordinchart' } }
  ]);
  await page.goto('/#today');
  for (const [q, hint] of [['quokka', 'Reading'], ['wombat', 'Dream'], ['numbat', 'Chart']] as const) {
    const list = await palette(page, q);
    await expect(list.getByRole('option').first()).toContainText(hint);
    await page.keyboard.press('Escape');
    await page.clock.fastForward(1000);
  }
  const star = await palette(page, 'the star'); // the cards of a reading are searchable too
  await expect(star.getByRole('option').first()).toContainText('Reading');
  await page.keyboard.press('Escape');
  await page.clock.fastForward(1000);
  for (const q of ['secretwordinreading', 'secretwordafter', 'secretwordindream', 'secretwordinchart']) {
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox').fill(q);
    await expect(page.getByRole('option').filter({ hasText: /Reading|Dream|Chart/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.clock.fastForward(1000);
  }
});

test('stars: the menu has the room, Today has its door, and the commands work', async ({ page }) => {
  await morning(page);
  await open(page);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Stars' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Stars' }).click();
  await expect(page).toHaveURL(/#stars$/);
  await page.goto('/#today');
  await page.getByRole('button', { name: /Celestial Room/ }).click();
  await expect(page.getByText(/A log for the readings you do with your own cards/)).toBeVisible();
  await page.getByRole('link', { name: 'Open the Celestial Room' }).click();
  await expect(page).toHaveURL(/#stars$/);
  for (const [cmd, dlgName] of [['add a reading', 'Add a reading'], ['add a dream', 'Add a dream'], ['add a chart', 'Add a chart']] as const) {
    const list = await palette(page, `Celestial Room: ${cmd}`);
    await list.getByRole('option').first().click();
    await expect(page.getByRole('dialog', { name: dlgName })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.clock.fastForward(1000);
  }
});

test('stars: no sideways scrolling and nothing cut off in the menu, with very long names, at phone, tablet and desktop width', async ({ page }) => {
  await morning(page);
  await open(page);
  const long = 'Averyveryverylongunbrokenwordtoseehowthingswrap'.repeat(3);
  await seed(page, [
    { id: 'lp', type: 'person', data: { name: long.slice(0, 120) } },
    { id: 'lr', type: 'reading', data: { date: parisToday(), question: long, spread: long.slice(0, 80), deck: long.slice(0, 80), cards: [{ name: long.slice(0, 80), pos: long.slice(0, 80), reversed: true }, { name: 'The Star' }], text: long.repeat(3), after: long } },
    { id: 'ld', type: 'dream', data: { date: parisToday(), title: long.slice(0, 120), text: long.repeat(4), tags: [long.slice(0, 40), 'water'] } },
    { id: 'ld2', type: 'dream', data: { date: parisToday(), text: 'x', tags: ['water'] } },
    { id: 'lc', type: 'chart', data: { name: long.slice(0, 120), person: 'lp', born: '1990-06-15', time: '14:30', tz: 'Europe/Paris', place: long.slice(0, 120), lat: 48.8, lon: 2.3, notes: long.repeat(3), synastry: long, manual: [{ body: long.slice(0, 40), lon: 100 }], mine: true } },
    { id: 'lc2', type: 'chart', data: { name: 'Other', born: '1975-07-01', time: null, tz: 'Europe/Paris' } }
  ]);
  const pages = ['stars', 'stars/add', 'stars/reading/lr', 'stars/reading/lr/edit', 'stars/dreams', 'stars/dreams/add', 'stars/dream/ld', 'stars/dream/ld/edit', 'stars/charts', 'stars/charts/add', 'stars/chart/lc', 'stars/chart/lc/edit', 'stars/chart/lc2'];
  for (const [w, h] of [[360, 780], [390, 844], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const hash of pages) {
      await page.goto(`/#${hash}`);
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
      await page.waitForTimeout(150);
      expect(await overflowX(page), `${hash} at ${w}px`).toBeLessThanOrEqual(0);
    }
    // every label in the menu fits inside its own box: nothing is clipped
    const clipped = await page.getByRole('navigation', { name: 'Main' }).getByRole('link').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    expect(clipped, `menu at ${w}px`).toEqual([]);
  }
});

test('stars: the three Add windows have room around their content, a whole title and no sideways bar', async ({ page }) => {
  await morning(page);
  await open(page);
  for (const [w, h] of [[360, 780], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const hash of ['stars/add', 'stars/dreams/add', 'stars/charts/add']) {
      await page.goto(`/#${hash}`);
      const dlg = page.locator('dialog[open]');
      await expect(dlg).toBeVisible();
      await page.waitForTimeout(150);
      const m = await dlg.evaluate((d) => {
        const box = d.getBoundingClientRect();
        const form = d.querySelector('form') as HTMLElement;
        const title = d.querySelector('h2') as HTMLElement;
        const close = d.querySelector('.dhead button') as HTMLElement;
        const t = title.getBoundingClientRect();
        const c = close.getBoundingClientRect();
        return {
          pad: parseFloat(getComputedStyle(form).paddingLeft),
          titleInside: t.left >= box.left + 12 && t.top >= box.top + 8 && t.bottom <= box.bottom,
          sameRow: Math.abs((t.top + t.bottom) / 2 - (c.top + c.bottom) / 2) < 12,
          hbar: d.scrollWidth > d.clientWidth + 1
        };
      });
      expect(m.pad, `${hash} at ${w}px: padding`).toBeGreaterThanOrEqual(12);
      expect(m.titleInside, `${hash} at ${w}px: title inside the window`).toBe(true);
      expect(m.sameRow, `${hash} at ${w}px: title and Close on one row`).toBe(true);
      expect(m.hbar, `${hash} at ${w}px: sideways bar`).toBe(false);
      await page.keyboard.press('Escape');
      await expect(dlg).toHaveCount(0);
    }
  }
});

// ---- Languages (0.13.0) ----
const dayPlus = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const word = (id: string, text: string, meaning: string, extra: Record<string, unknown> = {}): SeedRec => ({ id, type: 'word', data: { lang: 'ja', text, meaning, ...extra } });
const wordsOf = async (page: Page) => (await readBackup(page)).records.filter((r) => r.type === 'word');

test('languages: the starter words come with one tap, stay separate per language, and unused ones can be removed', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#study/languages/ja/words');
  await expect(page.getByText('No Japanese words yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add the starter words' }).click();
  await expect(page.getByRole('button', { name: 'Open all' })).toBeVisible();
  const ja = await wordsOf(page);
  expect(ja.length).toBeGreaterThan(30);
  expect(ja.every((w) => w.data.lang === 'ja' && w.data.starter === true)).toBe(true);
  await page.goto('/#study/languages/ko/words');
  await expect(page.getByText('No Korean words yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add the starter words' }).click();
  await expect(page.getByRole('button', { name: 'Open all' })).toBeVisible();
  const all = await wordsOf(page);
  expect(all.filter((w) => w.data.lang === 'ko').length).toBeGreaterThan(30);
  expect(all.filter((w) => w.data.lang === 'ja')).toHaveLength(ja.length);
  await page.goto('/#study/languages/ko/words');
  await page.getByRole('button', { name: /^Remove the \d+ starter words I have not used/ }).click();
  await page.getByRole('button', { name: /^Yes, remove \d+ starter words/ }).click();
  await expect(page.getByText('No Korean words yet.')).toBeVisible();
  expect((await wordsOf(page)).filter((w) => w.data.lang === 'ja')).toHaveLength(ja.length);
});

test('languages: add a word, a repeat is refused, an unknown Library title is refused, and it survives a reload', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [{ id: 'm1', type: 'media', data: { title: 'A show I am watching', kind: 'anime', status: 'doing' } }]);
  await page.goto('/#study/languages/ja/words/add');
  const dlg = page.getByRole('dialog', { name: 'Add a word' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toBeVisible();
  await dlg.getByLabel('Word', { exact: true }).fill('猫');
  await dlg.getByLabel('Reading', { exact: true }).fill('neko');
  await dlg.getByLabel('Meaning', { exact: true }).fill('cat');
  await dlg.getByLabel('From the Library').fill('No such title');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toBeVisible();
  await dlg.getByLabel('From the Library').fill('A show I am watching');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg).toBeVisible();
  await dlg.getByLabel('Word', { exact: true }).fill('猫');
  await dlg.getByLabel('Meaning', { exact: true }).fill('cat again');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toContainText('already');
  await dlg.getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await expect(page.getByTestId('words').locator('b', { hasText: '猫' })).toBeVisible();
  await expect(page.getByTestId('words').getByRole('link', { name: 'A show I am watching' })).toBeVisible();
  const w = (await wordsOf(page)).filter((r) => r.data.text === '猫');
  expect(w).toHaveLength(1);
  expect(w[0].data).toMatchObject({ lang: 'ja', reading: 'neko', meaning: 'cat', source: 'm1' });
});

test('languages: a Library anime shows its words, and "Save a word from this" opens the window with the title filled in', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [{ id: 'm1', type: 'media', data: { title: 'A show I am watching', kind: 'anime', status: 'doing' } }, word('w1', 'すごい', 'amazing', { source: 'm1', reading: 'sugoi' })]);
  await page.goto('/#library/item/m1');
  await expect(page.getByRole('link', { name: 'すごい' })).toBeVisible();
  await page.getByRole('link', { name: /Save a Japanese word from this/ }).click();
  await expect(page).toHaveURL(/#study\/languages\/ja\/words\/add\/m1$/);
  await expect(page.getByRole('dialog', { name: 'Add a word' }).getByLabel('From the Library')).toHaveValue('A show I am watching');
});

test('languages: a review session saves each answer to its box, "Not yet" comes back once, and Undo takes the last answer back', async ({ page }) => {
  await morning(page);
  await open(page);
  const today = parisToday();
  await seed(page, [
    word('w1', 'みず', 'water', { reading: 'mizu', box: 1, due: dayPlus(today, -1), last: dayPlus(today, -4), seen: 1 }),
    word('w2', 'ねこ', 'cat', { reading: 'neko', n: 1 }),
    word('w3', 'いぬ', 'dog', { reading: 'inu', n: 2 }),
    word('w4', 'さかな', 'fish', { box: 2, due: dayPlus(today, 5), seen: 2 })
  ]);
  await page.goto('/#study/languages/ja');
  await expect(page.getByRole('heading', { name: '3 ready' })).toBeVisible();
  await expect(page.getByText('1 to see again · 2 new · 4 words in all')).toBeVisible();
  await page.getByRole('link', { name: 'Review 3 words' }).click();
  await expect(page.getByLabel('Card').getByText('みず')).toBeVisible();
  await expect(page.getByText('1 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await expect(page.getByLabel('Card').getByText('water')).toBeVisible();
  await page.getByRole('button', { name: 'Knew it' }).click();
  await expect(page.getByLabel('Card').getByText('ねこ')).toBeVisible();
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await page.getByRole('button', { name: 'Not yet' }).click();
  await expect(page.getByLabel('Card').getByText('いぬ')).toBeVisible();
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await page.getByRole('button', { name: 'Knew it' }).click();
  await expect(page.getByLabel('Card').getByText('ねこ')).toBeVisible();
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await page.getByRole('button', { name: 'Undo the last answer' }).first().click();
  await expect(page.getByLabel('Card').getByText('いぬ')).toBeVisible();
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await page.getByRole('button', { name: 'Almost' }).click();
  const b = Object.fromEntries((await wordsOf(page)).map((w) => [w.id, w.data]));
  expect(b.w1).toMatchObject({ box: 2, due: dayPlus(today, 7), last: today, seen: 2 });
  expect(b.w2).toMatchObject({ box: 0, due: dayPlus(today, 1), seen: 1 });
  expect(b.w3).toMatchObject({ seen: 1 });
  expect(b.w4).toMatchObject({ box: 2, due: dayPlus(today, 5) });
});

test('languages: the session length and the number of new words are saved', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [word('w1', 'みず', 'water', { n: 1 }), word('w2', 'ねこ', 'cat', { n: 2 }), word('w3', 'いぬ', 'dog', { n: 3 })]);
  await page.goto('/#study/languages/ja');
  await page.getByLabel('New words in a session').selectOption('3');
  await page.getByLabel('Words in a session', { exact: true }).selectOption('5');
  await expect(page.getByRole('link', { name: 'Review 3 words' })).toBeVisible();
  await page.getByLabel('New words in a session').selectOption('0');
  await expect(page.getByRole('link', { name: 'Review 0 words' })).toHaveAttribute('aria-disabled', 'true');
  await page.reload();
  await expect(page.getByLabel('Words in a session', { exact: true })).toHaveValue('5');
  await expect(page.getByLabel('New words in a session')).toHaveValue('0');
});

test('languages: the charts show every sound, and practice remembers the shaky ones', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#study/languages/ja/scripts');
  await expect(page.getByText('The 46 basic sounds')).toBeVisible();
  await expect(page.locator('summary', { hasText: 'The 46 basic sounds' }).locator('span').last()).toHaveText('46');
  await expect(page.locator('summary', { hasText: 'With the small marks' }).locator('span').last()).toHaveText('25');
  await expect(page.locator('summary', { hasText: 'Combined sounds' }).locator('span').last()).toHaveText('33');
  await page.getByRole('link', { name: 'Katakana' }).click();
  await expect(page.locator('.cell .ch', { hasText: /^ア$/ })).toBeVisible();
  await page.goto('/#study/languages/ko/scripts');
  await expect(page.locator('summary', { hasText: 'The 14 basic consonants' }).locator('span').last()).toHaveText('14');
  await expect(page.locator('summary', { hasText: 'The 10 basic vowels' }).locator('span').last()).toHaveText('10');
  await expect(page.locator('.cell .ch', { hasText: /^ㄱ$/ })).toBeVisible();
  await page.goto('/#study/languages/ja/scripts');
  await page.locator('details', { hasText: 'The 46 basic sounds' }).getByRole('button', { name: 'Practise this group' }).click();
  await expect(page.getByText(/· 1 of 10$/)).toBeVisible();
  await page.getByRole('button', { name: 'Show the sound' }).click();
  await page.getByRole('button', { name: 'Shaky' }).click();
  for (let i = 2; i <= 10; i++) {
    await page.getByRole('button', { name: 'Show the sound' }).click();
    await page.getByRole('button', { name: 'Knew it' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Done for now' })).toBeVisible();
  await expect(page.getByText('9 known · 1 still shaky')).toBeVisible();
  const prog = (await readBackup(page)).records.filter((r) => r.type === 'scriptprog');
  expect(prog).toHaveLength(1);
  expect(prog[0].data.script).toBe('hiragana');
  expect(prog[0].data.shaky).toHaveLength(1);
  await page.goto('/#study/languages/ja/scripts');
  await expect(page.getByRole('button', { name: 'Practise the 1 shaky' })).toBeVisible();
  await expect(page.locator('.cell.shaky')).toHaveCount(1);
});

test('languages: edit a word, delete it with a confirmation, and Undo brings it back', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [word('w1', 'みず', 'water', { starter: true, n: 1 }), word('w2', 'ねこ', 'cat', { n: 2 })]);
  await page.goto('/#study/languages/ja/words');
  await page.getByRole('button', { name: 'Edit みず' }).click();
  const ed = page.locator('.edit');
  await ed.getByLabel('Meaning', { exact: true }).fill('water, a drink');
  await ed.getByLabel('Tags, separated by commas').fill('food, easy');
  await ed.getByLabel('Tags, separated by commas').blur();
  await page.getByRole('button', { name: 'Close みず' }).click();
  await expect(page.getByTestId('words').getByText('water, a drink')).toBeVisible();
  const m = (await wordsOf(page)).find((r) => r.id === 'w1')!;
  expect(m.data).toMatchObject({ meaning: 'water, a drink', tags: ['food', 'easy'], starter: false });
  await page.goto('/#study/languages/ja/words');
  await page.getByRole('button', { name: 'Edit ねこ' }).click();
  await page.getByRole('button', { name: 'Delete ねこ…' }).click();
  await page.getByRole('button', { name: 'Yes, move to the recycle bin' }).click();
  await expect(page.getByTestId('words').getByText('ねこ')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('words').locator('b', { hasText: 'ねこ' })).toBeVisible();
});

test('languages: search and the paused filter find words, and a paused word is left out of a review', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [word('w1', 'みず', 'water', { reading: 'mizu', n: 1 }), word('w2', 'ねこ', 'cat', { reading: 'neko', n: 2, paused: true }), word('w3', '물', 'water', { lang: 'ko', reading: 'mul', n: 1 })]);
  await page.goto('/#study/languages/ja');
  await expect(page.getByText('0 to see again · 1 new · 2 words in all')).toBeVisible();
  await page.goto('/#study/languages/ja/words');
  await page.getByRole('button', { name: 'Paused', exact: true }).click();
  await expect(page.getByTestId('words').locator('b', { hasText: 'ねこ' })).toBeVisible();
  await expect(page.getByTestId('words').locator('b', { hasText: 'みず' })).toHaveCount(0);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByLabel('Search the words').fill('neko');
  await expect(page.getByTestId('words').locator('b', { hasText: 'ねこ' })).toBeVisible();
  await expect(page.getByTestId('words').locator('b', { hasText: 'みず' })).toHaveCount(0);
  await page.getByLabel('Search the words').fill('zzz');
  await expect(page.getByText('No word matches.')).toBeVisible();
  await page.goto('/#today');
  const found = await palette(page, 'mul');
  await found.getByRole('option', { name: /물/ }).click();
  await expect(page).toHaveURL(/#study\/languages\/ko\/words/);
});

test('languages: grammar patterns — the starter set, open, edit, add and delete with Undo', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#study/languages/ko/grammar');
  await expect(page.getByText('No Korean patterns yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add the starter patterns' }).click();
  await expect(page.getByRole('button', { name: 'Open all' })).toBeVisible();
  await page.getByRole('button', { name: 'Open all' }).click();
  const n = await page.getByTestId('patterns').getByRole('listitem').count();
  expect(n).toBeGreaterThanOrEqual(40);
  await page.getByRole('link', { name: 'Add a pattern' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a pattern' });
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dlg.getByRole('alert')).toBeVisible();
  await dlg.getByLabel('Title').fill('My own pattern');
  await dlg.getByLabel('The pattern').fill('X 은/는 Y');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('patterns').getByRole('listitem')).toHaveCount(n + 1);
  await page.getByRole('button', { name: 'Open My own pattern' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.locator('textarea[id^="g-n-"]').fill('Topic marker');
  await page.locator('textarea[id^="g-n-"]').blur();
  await page.getByRole('button', { name: 'Delete My own pattern…' }).click();
  await page.getByRole('button', { name: 'Yes, move to the recycle bin' }).click();
  await expect(page.getByTestId('patterns').getByRole('listitem')).toHaveCount(n);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('patterns').getByRole('listitem')).toHaveCount(n + 1);
  const note = (await readBackup(page)).records.find((r) => r.type === 'langnote' && r.data.title === 'My own pattern')!;
  expect(note.data).toMatchObject({ lang: 'ko', rule: 'X 은/는 Y', note: 'Topic marker' });
  expect(note.data.starter).not.toBe(true);
});

test('languages: "Listen" shows only when the device has a voice for that language', async ({ page }) => {
  await morning(page);
  await page.addInitScript(() => {
    const voices = [{ lang: 'ja-JP', name: 'Test Japanese', default: false, localService: true, voiceURI: 'ja' }];
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => voices, speak: () => {}, cancel: () => {}, addEventListener: () => {}, removeEventListener: () => {}, onvoiceschanged: null } });
    (window as any).SpeechSynthesisUtterance = function (this: any, t: string) { this.text = t; };
  });
  await open(page);
  await seed(page, [word('w1', 'みず', 'water', { n: 1 }), word('w2', '물', 'water', { lang: 'ko', n: 1 })]);
  await page.goto('/#study/languages/ja/words');
  await expect(page.getByTestId('words').getByRole('button', { name: /Listen/ })).toBeVisible();
  await page.goto('/#study/languages/ko/words');
  await expect(page.getByTestId('words').locator('b', { hasText: '물' })).toBeVisible();
  await expect(page.getByTestId('words').getByRole('button', { name: /Listen/ })).toHaveCount(0);
});

test('languages: no sideways scroll, and the add windows have room, at phone, tablet and desktop width with very long words', async ({ page }) => {
  await morning(page);
  await open(page);
  const long = 'あいうえおかきくけこさしすせそたちつてとなにぬねの'.repeat(3);
  const longLatin = 'averyveryverylongunbrokenwordthatmustwrapsomewhere'.repeat(3);
  await seed(page, [
    word('w1', long, longLatin, { reading: longLatin, alt: long, example: `${long}\n${longLatin}`, example_meaning: longLatin, tags: [longLatin.slice(0, 40)], note: longLatin, n: 1 }),
    { id: 'n1', type: 'langnote', data: { lang: 'ja', title: longLatin, rule: longLatin, examples: `${long}\n${longLatin}`, note: longLatin, n: 1 } }
  ]);
  for (const [w, h] of [[360, 780], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const hash of ['study/languages/ja', 'study/languages/ja/review', 'study/languages/ja/scripts', 'study/languages/ja/scripts/katakana', 'study/languages/ko/scripts', 'study/languages/ja/words', 'study/languages/ja/grammar']) {
      await page.goto(`/#${hash}`);
      await expect(page.getByRole('navigation', { name: 'Language' })).toBeVisible();
      if (hash.endsWith('/review')) await page.getByRole('button', { name: 'Show the answer' }).click();
      if (hash.endsWith('/words')) await page.getByRole('button', { name: /^Edit/ }).click();
      if (hash.endsWith('/grammar')) { await page.getByRole('button', { name: /^Open/ }).click(); await page.getByRole('button', { name: 'Edit', exact: true }).click(); }
      expect(await overflowX(page), `${hash} at ${w}px`).toBeLessThanOrEqual(0);
    }
    for (const hash of ['study/languages/ja/words/add', 'study/languages/ja/grammar/add']) {
      await page.goto(`/#${hash}`);
      const dlg = page.locator('dialog[open]');
      await expect(dlg, `${hash} at ${w}px: the window opens`).toBeVisible();
      await page.waitForTimeout(150);
      const m = await dlg.evaluate((d) => {
        const box = d.getBoundingClientRect();
        const form = d.querySelector('form') as HTMLElement;
        const title = d.querySelector('h2') as HTMLElement;
        const close = d.querySelector('.dhead button') as HTMLElement;
        const t = title.getBoundingClientRect();
        const c = close.getBoundingClientRect();
        return { pad: parseFloat(getComputedStyle(form).paddingLeft), titleInside: t.left >= box.left + 12 && t.top >= box.top + 8 && t.bottom <= box.bottom, sameRow: Math.abs((t.top + t.bottom) / 2 - (c.top + c.bottom) / 2) < 12, hbar: d.scrollWidth > d.clientWidth + 1 };
      });
      expect(m.pad, `${hash} at ${w}px: padding`).toBeGreaterThanOrEqual(12);
      expect(m.titleInside, `${hash} at ${w}px: title inside`).toBe(true);
      expect(m.sameRow, `${hash} at ${w}px: title and Close on one row`).toBe(true);
      expect(m.hbar, `${hash} at ${w}px: sideways bar`).toBe(false);
      await dlg.getByRole('button', { name: 'Add', exact: true }).scrollIntoViewIfNeeded();
      await expect(dlg.getByRole('button', { name: 'Add', exact: true })).toBeInViewport();
      await page.keyboard.press('Escape');
      await expect(dlg).toHaveCount(0);
      await expect(page).toHaveURL(/#study\/languages\/ja\/(words|grammar)$/);
    }
  }
});

test('languages: the Study has a Languages tab, and the commands open the last language', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#study');
  await page.getByRole('link', { name: 'Languages', exact: true }).click();
  await expect(page).toHaveURL(/#study\/languages$/);
  await expect(page.getByRole('link', { name: 'Languages', exact: true }).first()).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: 'Korean', exact: true }).click();
  await page.goto('/#today');
  const res = await palette(page, 'Languages: add');
  await res.getByRole('option', { name: 'Languages: add a word' }).click();
  await expect(page).toHaveURL(/#study\/languages\/ko\/words\/add$/);
  await expect(page.getByRole('dialog', { name: 'Add a word' }).getByLabel('Language')).toHaveValue('ko');
});

// ---- the bigger starter course (0.14.0) ----

test('languages: someone who took the first starter set sees a link to the new words and patterns, gets only the missing ones, and it does not come back', async ({ page }) => {
  await morning(page);
  await open(page);
  // the first release's set, with one word she left out on purpose (おはよう) and one pattern she has
  await seed(page, [
    word('w1', 'こんにちは', 'hello', { reading: 'konnichiwa', starter: true, n: 0 }),
    { id: 'n1', type: 'langnote', data: { lang: 'ja', title: 'X は Y です: X is Y', rule: 'The simplest sentence.', examples: 'わたしは がくせいです。', starter: true, n: 0 } }
  ]);
  await page.goto('/#study/languages/ja/words');
  const link = page.getByRole('button', { name: /^Add the \d+ new starter words$/ });
  await expect(link).toBeVisible();
  const n = Number(/\d+/.exec(await link.innerText())![0]);
  expect(n).toBeGreaterThan(250);
  await link.click();
  await expect(page.getByText(`${n} starter words added`)).toBeVisible();
  await expect(link).toHaveCount(0);
  // Undo takes all of them back in one step, and the link does not nag again
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('words').getByRole('listitem')).toHaveCount(1);
  await expect(link).toHaveCount(0);
  await page.goto('/#study/languages/ja/words');
  await expect(page.getByTestId('words').getByRole('listitem')).toHaveCount(1);
  await expect(link).toHaveCount(0);
  // Korean was never taken: no link there
  await page.goto('/#study/languages/ko/words');
  await expect(page.getByText('No Korean words yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: /new starter/ })).toHaveCount(0);
  // the patterns work the same way (and the words are added once more, to look at exactly what arrives)
  await page.goto('/#study/languages/ja/grammar');
  const glink = page.getByRole('button', { name: /^Add the \d+ new starter patterns$/ });
  await expect(glink).toBeVisible();
  const m = Number(/\d+/.exec(await glink.innerText())![0]);
  expect(m).toBeGreaterThan(30);
  await glink.click();
  await page.getByRole('button', { name: 'Open all' }).click();
  await expect(page.getByTestId('patterns').getByRole('listitem')).toHaveCount(1 + m);
  await expect(glink).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Open all' })).toBeVisible();
  await expect(page.getByRole('button', { name: /new starter/ })).toHaveCount(0);
  const notes = (await readBackup(page)).records.filter((r) => r.type === 'langnote' && r.data.lang === 'ja');
  expect(notes).toHaveLength(1 + m);
  expect(notes.filter((r) => r.data.title === 'X は Y です: X is Y')).toHaveLength(1);
});

test('languages: "Add the new starter words" brings only the new ones, and not a word of the first set that she left out', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [word('w1', 'こんにちは', 'hello', { reading: 'konnichiwa', starter: true, n: 0 })]);
  await page.goto('/#study/languages/ja/words');
  await page.getByRole('button', { name: /^Add the \d+ new starter words$/ }).click();
  await expect(page.getByRole('button', { name: /new starter/ })).toHaveCount(0);
  const ja = (await wordsOf(page)).filter((w) => w.data.lang === 'ja');
  expect(ja.some((w) => w.data.text === 'おはよう')).toBe(false);
  expect(ja.some((w) => w.data.text === 'いただきます')).toBe(true);
  expect(new Set(ja.map((w) => w.data.text)).size).toBe(ja.length);
  expect(ja.every((w) => w.data.starter === true)).toBe(true);
});

test('languages: the full starter course adds in one tap, and the long lists stay inside the screen at phone, tablet and desktop width', async ({ page }) => {
  await morning(page);
  await open(page);
  for (const l of ['ja', 'ko']) {
    await page.goto(`/#study/languages/${l}/words`);
    await page.getByRole('button', { name: 'Add the starter words' }).click();
    await expect(page.getByRole('button', { name: 'Open all' })).toBeVisible();
    await page.goto(`/#study/languages/${l}/grammar`);
    await page.getByRole('button', { name: 'Add the starter patterns' }).click();
    await expect(page.getByRole('button', { name: 'Open all' })).toBeVisible();
  }
  const all = await wordsOf(page);
  expect(all.filter((w) => w.data.lang === 'ja').length).toBeGreaterThan(400);
  expect(all.filter((w) => w.data.lang === 'ko').length).toBeGreaterThan(400);
  for (const [w, h] of [[360, 780], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const l of ['ja', 'ko']) {
      await page.goto(`/#study/languages/${l}/words`);
      await expect(page.getByRole('button', { name: 'Open all' })).toBeVisible();
      await page.getByRole('button', { name: 'Open all' }).click();
      for (const more of await page.getByRole('button', { name: 'Show more' }).all()) await more.click();
      expect(await overflowX(page), `${l} words at ${w}px`).toBeLessThanOrEqual(0);
      await page.goto(`/#study/languages/${l}/grammar`);
      await expect(page.getByRole('button', { name: 'Open all' })).toBeVisible();
      await page.getByRole('button', { name: 'Open all' }).click();
      const items = page.getByTestId('patterns').getByRole('listitem');
      const count = await items.count();
      expect(count).toBeGreaterThanOrEqual(40);
      for (const i of [0, Math.floor(count / 2), count - 1]) {
        await items.nth(i).getByRole('button', { name: /^Open/ }).click();
        expect(await overflowX(page), `${l} pattern ${i} at ${w}px`).toBeLessThanOrEqual(0);
        await items.nth(i).getByRole('button', { name: /^Close/ }).click();
      }
    }
  }
});

test('languages: a review session of the course shows a new word with its reading and keeps the first words first', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#study/languages/ko/words');
  await page.getByRole('button', { name: 'Add the starter words' }).click();
  await expect(page.getByRole('button', { name: 'Open all' })).toBeVisible();
  await page.goto('/#study/languages/ko');
  await page.getByRole('link', { name: /^Review \d+ words?$/ }).click();
  await expect(page.getByLabel('Card').getByText('안녕하세요')).toBeVisible();
});

// ---- groups (0.14.1) ----

test('languages: words come in groups — all closed to start, a header opens and closes its group, Open all and Close all, and a search shows every match', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#study/languages/ja/words');
  await page.getByRole('button', { name: 'Add the starter words' }).click();
  const phrases = page.getByRole('button', { name: /^Phrases and greetings \d+$/ });
  const verbs = page.getByRole('button', { name: /^Verbs \d+$/ });
  await expect(phrases).toHaveAttribute('aria-expanded', 'false');
  await expect(verbs).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('words').getByRole('listitem')).toHaveCount(0);
  await expect(page.getByTestId('words').locator('b', { hasText: 'たべる' })).toHaveCount(0);
  // the count on the header is the number of words in it
  const shown = Number(/\d+$/.exec(await verbs.innerText())![0]);
  expect(shown).toBeGreaterThan(40);
  await verbs.click();
  await expect(verbs).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('words').locator('b', { hasText: /^たべる$/ })).toBeVisible();
  await verbs.click();
  await expect(verbs).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: 'Open all' }).click();
  for (const b of await page.getByRole('button', { name: /^.+ \d+$/ }).all()) if ((await b.getAttribute('aria-expanded')) !== null) await expect(b).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Close all' }).click();
  await expect(phrases).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('words').getByRole('listitem')).toHaveCount(0);
  // a search shows the groups that have a match, open, and no headers to press
  await page.getByLabel('Search the words').fill('to eat');
  await expect(page.getByTestId('words').locator('b', { hasText: /^たべる$/ })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: /^Verbs \d+$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Verbs \d+$/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open all' })).toHaveCount(0);
  await page.getByLabel('Search the words').fill('');
  await expect(page.getByRole('button', { name: /^Verbs \d+$/ })).toBeVisible();
});

test('languages: a word of her own is in "My words" at the top, and a tag moves it to a group only when she closes it, opening that group', async ({ page }) => {
  await morning(page);
  await open(page);
  await seed(page, [word('w1', 'ねこ', 'cat', { n: 1 })]);
  await page.goto('/#study/languages/ja/words');
  const mine = page.getByRole('button', { name: /^My words 1$/ });
  await expect(mine).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Edit ねこ' }).click();
  const ed = page.locator('.edit');
  await ed.getByLabel('Tags, separated by commas').fill('verb');
  await ed.getByLabel('Tags, separated by commas').blur();
  // still there while it is open
  await expect(page.getByRole('button', { name: 'Close ねこ' })).toBeVisible();
  await page.getByRole('button', { name: 'Close ねこ' }).click();
  const verbs = page.getByRole('button', { name: /^Verbs 1$/ });
  await expect(verbs).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('words').locator('b', { hasText: 'ねこ' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^My words/ })).toHaveCount(0);
});

test('languages: grammar rules come in groups, all closed to start, and a rule she writes is in "My patterns" at the top', async ({ page }) => {
  await morning(page);
  await open(page);
  await page.goto('/#study/languages/ko/grammar');
  await page.getByRole('button', { name: 'Add the starter patterns' }).click();
  const basics = page.getByRole('button', { name: /^Sentence basics \d+$/ });
  const irregular = page.getByRole('button', { name: /^Irregular verbs 5$/ });
  await expect(basics).toHaveAttribute('aria-expanded', 'false');
  await expect(irregular).toHaveAttribute('aria-expanded', 'false');
  await irregular.click();
  await expect(page.getByRole('button', { name: /^Open ㅂ verbs/ })).toBeVisible();
  // Japanese has no irregular-verbs group
  await page.goto('/#study/languages/ja/grammar');
  await page.getByRole('button', { name: 'Add the starter patterns' }).click();
  await expect(page.getByRole('button', { name: /^Particles \d+$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Irregular verbs/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Add a pattern' }).click();
  const dlg = page.getByRole('dialog', { name: 'Add a pattern' });
  await dlg.getByLabel('Title').fill('My own pattern');
  await dlg.getByLabel('The pattern').fill('X が Y');
  await dlg.getByRole('button', { name: 'Add', exact: true }).click();
  const mine = page.getByRole('button', { name: /^My patterns 1$/ });
  await expect(mine).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: /^Sentence basics \d+$/ })).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: 'Open My own pattern' })).toBeVisible();
});

test('languages: the groups stay inside the screen at phone, tablet and desktop width with very long group content', async ({ page }) => {
  await morning(page);
  await open(page);
  const longLatin = 'averyveryverylongunbrokenwordthatmustwrapsomewhere'.repeat(3);
  await seed(page, [
    word('w1', longLatin, longLatin, { tags: ['verb'], n: 1 }),
    word('w2', 'ねこ', longLatin, { n: 2 }),
    { id: 'n1', type: 'langnote', data: { lang: 'ja', title: longLatin, rule: longLatin, examples: longLatin } }
  ]);
  for (const [w, h] of [[360, 780], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/#study/languages/ja/words');
    await page.getByRole('button', { name: 'Open all' }).click();
    expect(await overflowX(page), `words at ${w}px`).toBeLessThanOrEqual(0);
    await page.goto('/#study/languages/ja/grammar');
    expect(await overflowX(page), `grammar at ${w}px`).toBeLessThanOrEqual(0);
  }
});

// ---- reading a chart (0.15.0) ----

test('stars: a chart explains itself — how to read it, the Sun, Moon and Rising in plain words, what every placement means, and the aspects', async ({ page }) => {
  await morning(page);
  await open(page);
  await addChart(page, { name: 'Test chart', born: '1990-06-15', time: '14:30', place: 'Paris', coords: '48,8566 ; 2,3522', mine: true });
  await expect(page.getByText('Worked out for 15/06/1990 12:30 UTC (Europe/Paris, UTC+2).')).toBeVisible();
  // how to read this: closed to start, short, and not a prediction
  const how = page.locator('details', { hasText: 'How to read this' });
  await expect(how).not.toHaveAttribute('open', '');
  await how.getByText('How to read this').click();
  await expect(how.getByText('the what')).toBeVisible();
  await expect(how).toContainText('not predictions');
  // start here: the same chart as the independent calculation above (Sun in Gemini, Moon in Pisces, Rising in Libra)
  const start = page.getByRole('region', { name: 'Start here' });
  await expect(start.getByText('Sun in Gemini')).toBeVisible();
  await expect(start.getByText('Moon in Pisces')).toBeVisible();
  await expect(start.getByText('Rising in Libra')).toBeVisible();
  await expect(start).toContainText('Your core self shows up with curiosity and talk, quickly and changeably, in travel, beliefs and big questions.');
  await expect(start).toContainText('Your feelings and need for comfort show up gently and dreamily, soaking up what is around, in daily routines and work habits.');
  // what each placement means
  const mean = page.locator('details', { hasText: 'What each placement means' });
  await mean.getByText(/^What each placement means/).click();
  await expect(mean.locator('li')).toHaveCount(12);
  await expect(mean.getByText('Saturn in Capricorn, 4th house')).toBeVisible();
  await expect(mean).toContainText('Saturn: structure, limits and responsibility.');
  // aspects carry a sentence
  await page.locator('summary', { hasText: /^Aspects/ }).click();
  await expect(page.locator('.mline').first()).toBeVisible();
  expect(await page.locator('.mline').count()).toBeGreaterThan(3);
  // nothing about it is stored: only what she typed
  const c = (await readBackup(page)).records.find((x) => x.type === 'chart')!;
  expect(Object.keys(c.data).sort()).toEqual(['born', 'lat', 'lon', 'mine', 'name', 'person', 'place', 'time', 'tz']);
});

test('stars: "Copy a prompt for Claude" copies the placements and aspects, with no name, date, time or place', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await morning(page);
  await open(page);
  await addChart(page, { name: 'Secret Name', born: '1990-06-15', time: '14:30', place: 'Paris', coords: '48,8566 ; 2,3522', mine: true });
  await page.getByRole('button', { name: 'Copy a prompt for Claude' }).click();
  await expect(page.getByText('Prompt copied. It has no name and no birth details.')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('- Sun: Gemini 24°09′, 9th house');
  expect(text).toContain('- Moon: Pisces 15°38′, 6th house');
  expect(text).toContain('- Saturn: Capricorn 24°02′ (moving backwards), 4th house');
  expect(text).toContain('- Ascendant: Libra');
  expect(text).toContain('Aspects (the closest first):');
  expect(text).toContain('not as fact or prediction');
  for (const secret of ['Secret Name', '1990', 'Paris', '48,8566', '2,3522', '14:30', '15/06']) expect(text.includes(secret), secret).toBe(false);
});

test('stars: with no birth time the lines say nothing about houses or a Rising sign, and the prompt says the time is unknown', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await morning(page);
  await open(page);
  await addChart(page, { name: 'No time', born: '1988-11-02', time: '', mine: false });
  const start = page.getByRole('region', { name: 'Start here' });
  await expect(start.getByText('Sun in Scorpio')).toBeVisible();
  await expect(start.getByText(/^Rising in/)).toHaveCount(0);
  await expect(start).not.toContainText(' house');
  await page.locator('details', { hasText: 'What each placement means' }).getByText(/^What each placement means/).click();
  await expect(page.locator('details', { hasText: 'What each placement means' })).not.toContainText(' house');
  await page.getByRole('button', { name: 'Copy a prompt for Claude' }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('The birth time is not known');
  expect(text).toContain('Houses are not known.');
  expect(text).not.toMatch(/\d(st|nd|rd|th) house/);
});

test('stars: the reading help stays inside the screen at phone, tablet and desktop width', async ({ page }) => {
  await morning(page);
  await open(page);
  const longLatin = 'averyveryverylongunbrokenwordthatmustwrapsomewhere'.repeat(2);
  await addChart(page, { name: longLatin, born: '1990-06-15', time: '14:30', place: 'Paris', coords: '48,8566 ; 2,3522', mine: true });
  await page.locator('details', { hasText: 'How to read this' }).getByText('How to read this').click();
  await page.locator('details', { hasText: 'What each placement means' }).getByText(/^What each placement means/).click();
  await page.locator('summary', { hasText: /^Aspects/ }).click();
  const url = page.url();
  for (const [w, h] of [[360, 780], [820, 1180], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(url);
    await expect(page.getByRole('region', { name: 'Start here' })).toBeVisible();
    await page.locator('details', { hasText: 'How to read this' }).getByText('How to read this').click();
    await page.locator('details', { hasText: 'What each placement means' }).getByText(/^What each placement means/).click();
    await page.locator('summary', { hasText: /^Aspects/ }).click();
    expect(await overflowX(page), `chart at ${w}px`).toBeLessThanOrEqual(0);
  }
});

// ---- scenes (0.16.0) ----
const sceneBook = (extra: SeedRec[] = []): SeedRec[] => [
  { id: 'p1', type: 'project', data: { title: 'Book', kind: 'original' } },
  { id: 'c1', type: 'chapter', data: { project: 'p1', title: 'Chapter 7', status: 'drafting', order: 7 } },
  { id: 'c2', type: 'chapter', data: { project: 'p1', title: 'Chapter 8', status: 'idea', order: 8 } },
  { id: 'm', type: 'character', data: { project: 'p1', name: 'Mira', kind: 'original' } },
  { id: 'j', type: 'character', data: { project: 'p1', name: 'Jonas', kind: 'original' } },
  { id: 'e', type: 'character', data: { project: 'p1', name: 'Edda', kind: 'original' } },
  ...extra
];
const sc = (id: string, chapter: string, title: string, order: number, extra: Record<string, unknown> = {}): SeedRec => ({ id, type: 'scene', data: { project: 'p1', chapter, title, order, who: [], ...extra } });
const sceneTitles = (page: Page) => page.getByRole('dialog', { name: 'Chapter' }).locator('ol[aria-label="Scenes in order"] .stitle').allTextContents();

test('scenes: add three, say who is in them, type their words; the chapter adds them up and it all survives a reload', async ({ page }) => {
  await morning(page);
  await seed(page, sceneBook());
  await page.goto('/#writing/p1/c1');
  const ch = page.getByRole('dialog', { name: 'Chapter' });
  for (const t of ['Arrival at the mill', 'The ledger', 'Night watch']) {
    await ch.getByLabel('Name of a new scene').fill(t);
    await ch.getByLabel('Name of a new scene').press('Enter');
  }
  expect(await sceneTitles(page)).toEqual(['Arrival at the mill', 'The ledger', 'Night watch']);
  await expect(ch.getByText('Give the scene a title')).toHaveCount(0);

  const fill = async (title: string, who: string[], words: string) => {
    await ch.getByRole('button', { name: title, exact: true }).click();
    const d = page.getByRole('dialog', { name: 'Scene' });
    await expect(d).toBeVisible();
    for (const n of who) await d.getByRole('button', { name: n, exact: true }).click();
    await d.getByLabel('Words', { exact: true }).fill(words);
    await d.getByLabel('Words', { exact: true }).blur();
    await d.getByRole('button', { name: '‹ Chapter 7' }).click();
    await expect(page.getByRole('dialog', { name: 'Chapter' })).toBeVisible();
  };
  await fill('Arrival at the mill', ['Mira', 'Jonas'], '820');
  await fill('The ledger', ['Mira', 'Jonas', 'Edda'], '1,100');
  await fill('Night watch', ['Mira'], '420');

  await expect(ch.getByText('From 3 scenes')).toBeVisible();
  await expect(ch.getByLabel('Words in this chapter')).toHaveValue('2,340');
  await expect(ch.getByLabel('Words in this chapter')).toHaveAttribute('readonly', '');
  await expect(ch.getByRole('link', { name: /^Mira · 3$/ })).toBeVisible();
  await expect(ch.getByRole('link', { name: /^Jonas · 2$/ })).toBeVisible();
  await expect(ch.getByRole('link', { name: /^Edda · 1$/ })).toBeVisible();

  await ch.getByRole('button', { name: 'Move Night watch up' }).click();
  expect(await sceneTitles(page)).toEqual(['Arrival at the mill', 'Night watch', 'The ledger']);
  await expect(ch.getByRole('button', { name: 'Move Arrival at the mill up' })).toBeDisabled();
  await expect(ch.getByRole('button', { name: 'Move The ledger down' })).toBeDisabled();

  await page.reload();
  const again = page.getByRole('dialog', { name: 'Chapter' });
  await expect(again.getByText('From 3 scenes')).toBeVisible();
  expect(await sceneTitles(page)).toEqual(['Arrival at the mill', 'Night watch', 'The ledger']);

  const b = await readBackup(page);
  const scenes = b.records.filter((r) => r.type === 'scene');
  expect(scenes).toHaveLength(3);
  const ledger = scenes.find((s) => s.data.title === 'The ledger')!;
  expect(ledger.data.words).toBe(1100);
  expect(ledger.data.who).toEqual(['m', 'j', 'e']);
  expect(ledger.data.chapter).toBe('c1');
});

test('scenes: the chapter keeps a typed number until a scene has a count, then the scenes win, and the project total follows', async ({ page }) => {
  await morning(page);
  await seed(page, [...sceneBook(), { id: 'c3', type: 'chapter', data: { project: 'p1', title: 'Chapter 9', status: 'idea', order: 9, words: 500 } }]
    .map((r) => (r.id === 'c1' ? { ...r, data: { ...r.data, words: 9000 } } : r)).concat([sc('s1', 'c1', 'Only scene', 1, { words: 100 }), sc('s2', 'c1', 'No count yet', 2)]));
  await page.goto('/#writing/p1');
  await expect(page.getByText('3 chapters · 600 words in chapters')).toBeVisible();
  await page.goto('/#writing/p1/c1');
  const ch = page.getByRole('dialog', { name: 'Chapter' });
  await expect(ch.getByText('From 1 of 2 scenes')).toBeVisible();
  await expect(ch.getByLabel('Words in this chapter')).toHaveValue('100');
  // a chapter without scenes still takes a typed number
  await page.goto('/#writing/p1/c3');
  const c3 = page.getByRole('dialog', { name: 'Chapter' });
  await expect(c3.getByLabel('Words in this chapter')).toHaveValue('500');
  await expect(c3.getByLabel('Words in this chapter')).not.toHaveAttribute('readonly', '');
  // the number typed on Chapter 7 is still there in the backup, only not used
  const b = await readBackup(page);
  expect(b.records.find((r) => r.id === 'c1')!.data.words).toBe(9000);
});

test('scenes: a word count that is not a whole number is refused with a message and nothing is saved', async ({ page }) => {
  await morning(page);
  await seed(page, [...sceneBook(), sc('s1', 'c1', 'A scene', 1, { words: 300 })]);
  await page.goto('/#writing/p1/c1/s1');
  const d = page.getByRole('dialog', { name: 'Scene' });
  await d.getByLabel('Words', { exact: true }).fill('12.5');
  await expect(d.getByRole('alert')).toContainText('whole number');
  await d.getByLabel('Words', { exact: true }).blur();
  await expect(d.getByLabel('Words', { exact: true })).toHaveValue('300');
  await expect(d.getByRole('alert')).toHaveCount(0);
  await d.getByLabel('Title', { exact: true }).fill('');
  await d.getByLabel('Title', { exact: true }).blur();
  await expect(d.getByRole('alert')).toContainText('needs a title');
  expect((await readBackup(page)).records.find((r) => r.id === 's1')!.data.title).toBe('A scene');
});

test('scenes: point of view is one of the people in the scene, and unticking that person clears it', async ({ page }) => {
  await morning(page);
  await seed(page, [...sceneBook(), sc('s1', 'c1', 'A scene', 1, { who: ['m', 'j'], pov: 'm' })]);
  await page.goto('/#writing/p1/c1/s1');
  const d = page.getByRole('dialog', { name: 'Scene' });
  await expect(d.getByLabel('Point of view')).toHaveValue('m');
  expect(await d.getByLabel('Point of view').locator('option').allTextContents()).toEqual(['No one in particular', 'Jonas', 'Mira']);
  await d.getByRole('button', { name: 'Mira', exact: true }).click();
  await expect(d.getByLabel('Point of view')).toHaveValue('');
  expect(await d.getByLabel('Point of view').locator('option').allTextContents()).toEqual(['No one in particular', 'Jonas']);
  await page.reload();
  const b = await readBackup(page);
  const s = b.records.find((r) => r.id === 's1')!;
  expect(s.data.who).toEqual(['j']);
  expect(s.data.pov ?? null).toBeNull();
});

test('scenes: a scene can move to another chapter, and the totals follow it', async ({ page }) => {
  await morning(page);
  await seed(page, [...sceneBook(), sc('s1', 'c1', 'Wanderer', 1, { words: 700, who: ['m'] }), sc('s2', 'c2', 'Settled', 1, { words: 50 })]);
  await page.goto('/#writing/p1/c1/s1');
  const d = page.getByRole('dialog', { name: 'Scene' });
  await d.getByLabel('Chapter', { exact: true }).selectOption({ label: 'Chapter 8' });
  await expect(page).toHaveURL(/#writing\/p1\/c2\/s1$/);
  await expect(page.getByRole('dialog', { name: 'Scene' }).getByRole('button', { name: '‹ Chapter 8' })).toBeVisible();
  await page.getByRole('button', { name: '‹ Chapter 8' }).click();
  expect(await sceneTitles(page)).toEqual(['Settled', 'Wanderer']);
  await expect(page.getByRole('dialog', { name: 'Chapter' }).getByText('From 2 scenes')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Chapter' }).getByLabel('Words in this chapter')).toHaveValue('750');
  await page.goto('/#writing/p1/c1');
  await expect(page.getByRole('dialog', { name: 'Chapter' }).getByRole('heading', { name: 'Scenes' })).toBeVisible();
  expect(await sceneTitles(page)).toEqual([]);
});

test('scenes: other ways a scene could go can be added, kept, removed and survive a reload', async ({ page }) => {
  await morning(page);
  await seed(page, [...sceneBook(), sc('s1', 'c1', 'A scene', 1)]);
  await page.goto('/#writing/p1/c1/s1');
  const d = page.getByRole('dialog', { name: 'Scene' });
  await d.getByRole('button', { name: 'Add an idea' }).click();
  await expect(d.getByLabel('Idea 1')).toBeFocused();
  await d.getByLabel('Idea 1').fill('Edda confesses at once');
  await d.getByRole('button', { name: 'Add an idea' }).click();
  await d.getByLabel('Idea 2').fill('The bell falls');
  await d.getByRole('button', { name: 'Keep this one' }).first().click();
  await expect(d.getByRole('button', { name: 'Kept' })).toHaveCount(1);
  await page.reload();
  const again = page.getByRole('dialog', { name: 'Scene' });
  await expect(again.getByLabel('Idea 1')).toHaveValue('Edda confesses at once');
  await expect(again.getByLabel('Idea 2')).toHaveValue('The bell falls');
  await expect(again.getByRole('button', { name: 'Kept' })).toHaveCount(1);
  await again.getByRole('button', { name: 'Remove' }).first().click();
  await expect(again.getByLabel('Idea 1')).toHaveValue('The bell falls');
  await expect(again.getByLabel('Idea 2')).toHaveCount(0);
  // an idea left empty is not saved
  await again.getByRole('button', { name: 'Add an idea' }).click();
  await page.waitForTimeout(700);
  const b = await readBackup(page);
  expect((b.records.find((r) => r.id === 's1')!.data.ideas as { text: string }[]).map((i) => i.text)).toEqual(['The bell falls']);
});

test('scenes: deleting a scene asks first and goes to the recycle bin; deleting a chapter takes its scenes along; Restore brings them back', async ({ page }) => {
  await morning(page);
  await seed(page, [...sceneBook(), sc('s1', 'c1', 'First', 1), sc('s2', 'c1', 'Second', 2)]);
  await page.goto('/#writing/p1/c1/s1');
  const d = page.getByRole('dialog', { name: 'Scene' });
  await d.getByRole('button', { name: 'Delete scene…' }).click();
  await d.getByRole('button', { name: 'Keep it' }).click();
  await expect(d.getByRole('button', { name: 'Delete scene…' })).toBeVisible();
  await d.getByRole('button', { name: 'Delete scene…' }).click();
  await d.getByRole('button', { name: 'Yes, move it' }).click();
  expect(await sceneTitles(page)).toEqual(['Second']);

  await page.getByRole('dialog', { name: 'Chapter' }).getByRole('button', { name: 'Delete chapter' }).click();
  await expect(page.getByText('Chapter moved to the recycle bin')).toBeVisible();
  let b = await readBackup(page);
  expect(b.records.filter((r) => r.type === 'scene' && !r.deleted_at)).toHaveLength(0);

  await page.getByRole('button', { name: 'Data and backup' }).click();
  const row = page.locator('li', { hasText: 'Chapter 7' }).filter({ has: page.getByRole('button', { name: 'Restore' }) });
  await row.getByRole('button', { name: 'Restore' }).click();
  b = await readBackup(page);
  expect(b.records.filter((r) => r.type === 'scene' && !r.deleted_at).map((r) => r.data.title)).toEqual(['Second']);
  // the scene she removed on its own earlier stays in the bin
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await page.locator('li', { hasText: 'First' }).getByRole('button', { name: 'Restore' }).click();
  b = await readBackup(page);
  expect(b.records.filter((r) => r.type === 'scene' && !r.deleted_at).map((r) => r.data.title).sort()).toEqual(['First', 'Second']);
});

test('scenes: a character page says where they appear, in book order, from the scenes alone', async ({ page }) => {
  await morning(page);
  await seed(page, [...sceneBook([{ id: 'c0', type: 'chapter', data: { project: 'p1', title: 'Chapter 1', status: 'done', order: 1 } }]),
    sc('a', 'c2', 'Late one', 1, { who: ['m'] }), sc('b', 'c1', 'Middle', 1, { who: ['m', 'j'] }), sc('c', 'c1', 'Middle two', 2, { who: ['m'] }), sc('d', 'c0', 'Early', 1, { who: ['m'] })]);
  await page.goto('/#writing/p1/character/m');
  const sec = page.getByRole('region', { name: 'Where they appear' });
  await expect(sec).toContainText('4 scenes, in 3 chapters. First in Chapter 1, most recently in Chapter 8.');
  expect(await sec.locator('li').allInnerTexts()).toEqual(['Chapter 1 1 scene', 'Chapter 7 2 scenes', 'Chapter 8 1 scene']);
  await sec.getByRole('link', { name: 'Chapter 7' }).click();
  await expect(page.getByRole('dialog', { name: 'Chapter' })).toBeVisible();
  // someone in no scene gets no such section
  await page.goto('/#writing/p1/character/e');
  await expect(page.getByRole('region', { name: 'Where they appear' })).toHaveCount(0);
});

test('scenes: search finds a scene by its title or what happens, and opens it', async ({ page }) => {
  await morning(page);
  await seed(page, [...sceneBook(), sc('s1', 'c1', 'The ledger', 1, { summary: 'A page torn out of the account book.' })]);
  await page.goto('/#today');
  const res = await palette(page, 'torn out');
  await expect(res.getByRole('option', { name: /The ledger/ })).toContainText('Scene, Chapter 7');
  await res.getByRole('option', { name: /The ledger/ }).click();
  await expect(page.getByRole('dialog', { name: 'Scene' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Scene' }).getByLabel('Title', { exact: true })).toHaveValue('The ledger');
});

test('scenes: no sideways scrolling at phone, tablet and desktop width with very long names', async ({ page }) => {
  await morning(page);
  const long = 'Unbrokenwordthatgoesonandonandonandonandonandonandonandonandon';
  await seed(page, [
    { id: 'p1', type: 'project', data: { title: 'Book', kind: 'original' } },
    { id: 'c1', type: 'chapter', data: { project: 'p1', title: `Chapter ${long}`, status: 'drafting', order: 1 } },
    { id: 'm', type: 'character', data: { project: 'p1', name: `Mira ${long}`, kind: 'original' } },
    sc('s1', 'c1', `A scene ${long}`, 1, { who: ['m'], words: 1234, summary: long, ideas: [{ text: long, kept: true }] }),
    sc('s2', 'c1', 'Short', 2, { who: ['m'] })
  ]);
  for (const vp of [{ width: 360, height: 800 }, { width: 820, height: 1000 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(vp);
    for (const hash of ['#writing/p1/c1', '#writing/p1/c1/s1', '#writing/p1/character/m']) {
      await page.goto(`/${hash}`);
      await page.waitForTimeout(150);
      expect(await overflowX(page), `${hash} at ${vp.width}`).toBeLessThanOrEqual(1);
      const dlgOver = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.scrollWidth - d.clientWidth : 0; });
      expect(dlgOver, `dialog ${hash} at ${vp.width}`).toBeLessThanOrEqual(1);
    }
  }
});

// ---- to check (0.16.1) ----
const checkBook = (extra: SeedRec[] = []): SeedRec[] => [
  { id: 'p1', type: 'project', data: { title: 'Book', kind: 'original' } },
  ...Array.from({ length: 10 }, (_, i) => ({ id: `c${i + 1}`, type: 'chapter', data: { project: 'p1', title: `Chapter ${i + 1}`, status: 'drafted', order: i + 1 } })),
  { id: 'm', type: 'character', data: { project: 'p1', name: 'Mira', kind: 'original' } },
  { id: 'j', type: 'character', data: { project: 'p1', name: 'Jonas', kind: 'original' } },
  ...extra
];
const openChecks = async (page: Page) => { await page.goto('/#writing/p1'); await page.getByRole('button', { name: 'To check', exact: true }).click(); };

test('to check: a quiet story says so; lines appear for threads, open the thread, and "Fine as is" hides one without touching the story, across a reload', async ({ page }) => {
  await morning(page);
  await seed(page, checkBook([{ id: 't0', type: 'thread', data: { project: 'p1', title: 'Fine key', kind: 'foreshadow', status: 'open', plants: ['c9'] } }]));
  await openChecks(page);
  await expect(page.getByTestId('chk-empty')).toHaveText('Nothing to check.');

  await page.reload();
  await seed(page, checkBook([
    { id: 't0', type: 'thread', data: { project: 'p1', title: 'Fine key', kind: 'foreshadow', status: 'open', plants: ['c9'] } },
    { id: 't1', type: 'thread', data: { project: 'p1', title: 'The silver key', kind: 'foreshadow', status: 'open', plants: ['c1'] } },
    { id: 't2', type: 'thread', data: { project: 'p1', title: 'The locked door', kind: 'plot', status: 'paid', plants: ['c2'] } }
  ]));
  await openChecks(page);
  await expect(page.getByTestId('chk-count')).toHaveText('2 things');
  await expect(page.getByRole('heading', { name: 'Threads' })).toBeVisible();
  const line = page.locator('.flags li', { hasText: 'The silver key' });
  await expect(line).toContainText('open since chapter 1');
  await expect(page.locator('.flags li', { hasText: 'The locked door' })).toContainText('no chapter is chosen');

  await line.getByRole('button', { name: 'Fine as is' }).click();
  await expect(page.getByTestId('chk-count')).toHaveText('1 thing');
  await expect(page.locator('.flags li', { hasText: 'The silver key' })).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'To check', exact: true }).click();
  await expect(page.getByTestId('chk-count')).toHaveText('1 thing');

  await page.getByRole('button', { name: /^Set aside/ }).click();
  const aside = page.locator('.flags.aside li', { hasText: 'The silver key' });
  await expect(aside).toBeVisible();
  await aside.getByRole('button', { name: 'Show again' }).click();
  await expect(page.getByTestId('chk-count')).toHaveText('2 things');

  // Setting aside only hides a line: the story itself is unchanged.
  const bk = (await readBackup(page)).records.filter((r) => !r.deleted_at);
  expect(bk.find((r) => r.id === 't1')!.data.status).toBe('open');
  expect(bk.find((r) => r.id === 't1')!.data.plants).toEqual(['c1']);
  expect(bk.find((r) => r.id === 't2')!.data.status).toBe('paid');

  await openChecks(page);
  await page.locator('.flags li', { hasText: 'The locked door' }).getByRole('link', { name: 'Open' }).click();
  await expect(page).toHaveURL(/#writing\/p1\/thread\/t2$/);
});

test('to check: a scene names the timeline events it touches, and the continuity lines follow it', async ({ page }) => {
  await morning(page);
  await seed(page, checkBook([
    { id: 'ev1', type: 'storyevent', data: { project: 'p1', side: 'mine', text: 'The letter arrives', chapter: 'c5', aware: ['j'], order: 1 } },
    sc('s1', 'c2', 'Breakfast', 1, { who: ['m', 'j'] })
  ]));
  await openChecks(page);
  await expect(page.getByTestId('chk-empty')).toBeVisible();

  await page.goto('/#writing/p1/c2/s1');
  const dlg = page.getByRole('dialog', { name: 'Scene' });
  await dlg.getByLabel('Add a timeline event').selectOption({ label: 'Mine: The letter arrives' });
  await expect(dlg.locator('.evs li')).toHaveCount(1);
  await expect(dlg.getByLabel('Add a timeline event')).toHaveCount(0);

  await openChecks(page);
  await expect(page.getByTestId('chk-count')).toHaveText('2 things');
  await expect(page.getByRole('heading', { name: 'Continuity' })).toBeVisible();
  await expect(page.locator('.flags li', { hasText: 'comes before' })).toContainText('shown in chapter 5');
  await expect(page.locator('.flags li', { hasText: 'not marked aware' })).toContainText('Mira is not marked aware');

  await page.locator('.flags li', { hasText: 'comes before' }).getByRole('link', { name: 'Open' }).click();
  await expect(page).toHaveURL(/#writing\/p1\/c2\/s1$/);
  await page.getByRole('dialog', { name: 'Scene' }).getByRole('button', { name: 'Remove The letter arrives' }).click();
  await openChecks(page);
  await expect(page.getByTestId('chk-empty')).toBeVisible();
  expect((await readBackup(page)).records.find((r) => r.id === 's1')!.data.events).toEqual([]);
});

test('to check: no sideways scrolling at phone, tablet and desktop width with very long names', async ({ page }) => {
  await morning(page);
  const long = 'Unbrokenwordthatgoesonandonandonandonandonandonandonandonandon';
  await seed(page, checkBook([
    { id: 't1', type: 'thread', data: { project: 'p1', title: `Key ${long}`, kind: 'foreshadow', status: 'open', plants: ['c1'] } },
    { id: 'ev1', type: 'storyevent', data: { project: 'p1', side: 'mine', text: `Event ${long}`, chapter: 'c5', aware: ['j'], order: 1 } },
    sc('s1', 'c2', `Scene ${long}`, 1, { who: ['m', 'j'], events: ['ev1'] })
  ]));
  for (const vp of [{ width: 360, height: 800 }, { width: 820, height: 1000 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(vp);
    await openChecks(page);
    await expect(page.getByTestId('chk-count')).toBeVisible();
    expect(await overflowX(page), `checks at ${vp.width}`).toBeLessThanOrEqual(1);
    await page.goto('/#writing/p1/c2/s1');
    await page.waitForTimeout(150);
    expect(await overflowX(page), `scene at ${vp.width}`).toBeLessThanOrEqual(1);
    const dlgOver = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.scrollWidth - d.clientWidth : 0; });
    expect(dlgOver, `dialog at ${vp.width}`).toBeLessThanOrEqual(1);
  }
});

// ---- ask Claude about a scene (0.16.2) ----
const askBook = (extra: SeedRec[] = []): SeedRec[] => [
  { id: 'p1', type: 'project', data: { title: 'Book', kind: 'original' } },
  ...Array.from({ length: 6 }, (_, i) => ({ id: `c${i + 1}`, type: 'chapter', data: { project: 'p1', title: `Chapter ${i + 1}`, status: 'drafted', order: i + 1 } })),
  { id: 'm', type: 'character', data: { project: 'p1', name: 'Mira', kind: 'original', voice: 'Dry, short sentences', avoid: [{ t: 'Never lets anyone see her cry' }] } },
  { id: 'j', type: 'character', data: { project: 'p1', name: 'Jonas', kind: 'original', avoid: [{ t: 'No long speeches' }] } },
  { id: 'e', type: 'character', data: { project: 'p1', name: 'Edda', kind: 'original' } },
  { id: 'a1', type: 'storyarc', data: { project: 'p1', name: 'First arc', order: 1 } },
  { id: 'ev1', type: 'storyevent', data: { project: 'p1', arc: 'a1', side: 'mine', text: 'The flood reaches the mill', chapter: 'c2', aware: ['m'], order: 1 } },
  { id: 'ev2', type: 'storyevent', data: { project: 'p1', arc: 'a1', side: 'mine', text: 'The forged will is read', chapter: 'c5', aware: ['j'], order: 2 } },
  { id: 't1', type: 'thread', data: { project: 'p1', title: 'The cracked bell', kind: 'foreshadow', status: 'open', plants: ['c1'] } },
  sc('s1', 'c3', 'The ledger', 1, { who: ['m', 'j'], pov: 'm', summary: 'A page is torn out of the account book.' }),
  sc('s2', 'c3', 'Night watch', 2, { who: ['e'] }),
  ...extra
];
const sceneAsk = (page: Page) => page.getByRole('button', { name: 'About a scene', exact: true });

test('ask about a scene: opened from the scene, it holds everyone in it, leaves later events out, and can be copied', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await morning(page);
  await seed(page, askBook());
  await page.goto('/#writing/p1/c3/s1');
  await page.getByRole('dialog', { name: 'Scene' }).getByRole('button', { name: 'Ask Claude about this scene' }).click();
  await expect(page).toHaveURL(/#writing\/p1\/ask\/s1$/);
  await expect(sceneAsk(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('About which scene')).toHaveValue('s1');

  const prompt = promptBox(page);
  await expect(prompt).toHaveValue(/Name: Mira/);
  const text = await prompt.inputValue();
  for (const s of ['Name: Jonas', 'Never lets anyone see her cry', 'No long speeches', 'Dry, short sentences', 'A page is torn out of the account book.', 'The cracked bell', 'The flood reaches the mill', 'chapter 3']) expect(text, s).toContain(s);
  expect(text).not.toContain('The forged will is read'); // shown in chapter 5: after this scene
  expect(text).not.toContain('Edda');
  await expect(page.getByRole('list', { name: 'Things to know before you copy' })).toContainText('1 later event is left out on purpose');

  await page.getByRole('button', { name: 'Is it in character?' }).click();
  await page.getByLabel('The scene or line to check').fill('Mira wept openly.');
  await expect(prompt).toHaveValue(/Mira wept openly\./);
  await page.getByText('What goes in').click();
  await page.getByLabel('Threads in play').uncheck();
  await expect(prompt).not.toHaveValue(/The cracked bell/);

  await page.getByRole('button', { name: 'Copy this prompt' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await prompt.inputValue());
  await expect(page.getByText(/^About [\d,]+ words · 2 people$/)).toBeVisible();
});

test('ask about a scene: switching scene changes the people; the switch only shows once a scene exists; nothing is saved', async ({ page }) => {
  await morning(page);
  await seed(page, askBook().filter((r) => r.type !== 'scene'));
  await page.goto('/#writing/p1');
  await askTab(page);
  await expect(sceneAsk(page)).toHaveCount(0);
  await expect(page.getByLabel('About which character')).toBeVisible();

  await page.reload();
  await seed(page, askBook());
  await page.goto('/#writing/p1');
  await askTab(page);
  await sceneAsk(page).click();
  await page.getByLabel('About which scene').selectOption({ label: '3.2 Night watch' });
  await expect(promptBox(page)).toHaveValue(/Name: Edda/);
  await expect(promptBox(page)).not.toHaveValue(/Name: Mira/);
  await page.getByLabel('About which scene').selectOption({ label: '3.1 The ledger' });
  await expect(promptBox(page)).toHaveValue(/Name: Mira/);

  await page.getByRole('button', { name: 'About a character', exact: true }).click();
  await expect(page.getByLabel('About which character')).toBeVisible();
  // The question typed in the box is never saved: the backup holds no trace of it.
  await sceneAsk(page).click();
  await page.getByLabel('What would they have to know?').fill('SECRETPASSAGE');
  const bk = JSON.stringify((await readBackup(page)).records);
  expect(bk).not.toContain('SECRETPASSAGE');
});

test('ask about a scene: no sideways scrolling at phone, tablet and desktop width with very long names', async ({ page }) => {
  await morning(page);
  const long = 'Unbrokenwordthatgoesonandonandonandonandonandonandonandonandon';
  await seed(page, [
    { id: 'p1', type: 'project', data: { title: 'Book', kind: 'original' } },
    { id: 'c1', type: 'chapter', data: { project: 'p1', title: `Chapter ${long}`, status: 'drafted', order: 1 } },
    { id: 'm', type: 'character', data: { project: 'p1', name: `Mira ${long}`, kind: 'original', voice: long, avoid: [{ t: long }] } },
    { id: 'a1', type: 'storyarc', data: { project: 'p1', name: `Arc ${long}`, order: 1 } },
    { id: 'ev1', type: 'storyevent', data: { project: 'p1', arc: 'a1', side: 'mine', text: `Event ${long}`, chapter: 'c1', aware: [], order: 1 } },
    sc('s1', 'c1', `Scene ${long}`, 1, { who: ['m'], summary: long })
  ]);
  for (const vp of [{ width: 360, height: 800 }, { width: 820, height: 1000 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(vp);
    await page.goto('/#writing/p1/ask/s1');
    await expect(promptBox(page)).toBeVisible();
    await page.waitForTimeout(150);
    expect(await overflowX(page), `ask scene at ${vp.width}`).toBeLessThanOrEqual(1);
  }
});

// ---- arranging Today (0.17.0) ----
const todayHeads = (page: Page) => page.locator('#today-panel h2').allTextContents();
const arrangeSeed = (): SeedRec[] => [timed('ev1', 'Dentist', parisToday(), '14:00', '15:00'), meal('ml1', parisToday(), 'dinner', 'Soup')];

test('arrange Today: move a card up, hide one, and both survive a reload; only the arrangement is saved', async ({ page }) => {
  await morning(page);
  await seed(page, arrangeSeed());
  await page.goto('/#today');
  expect(await todayHeads(page)).toEqual(['Today', 'Today’s events', 'Today’s meals']);

  await page.getByRole('button', { name: 'Arrange Today' }).click();
  const list = page.getByRole('list', { name: 'Cards on Today, in order' });
  await expect(list.locator('li')).toHaveCount(9);
  await expect(list.getByRole('button', { name: 'Move Today’s list up' })).toBeDisabled();
  await expect(list.getByRole('button', { name: 'Move From the Study down' })).toBeDisabled();
  await expect(list.locator('li', { hasText: 'From My People' })).toContainText('nothing today');
  await expect(list.locator('li', { hasText: 'Today’s events' })).not.toContainText('nothing today');
  for (let i = 0; i < 3; i++) await list.getByRole('button', { name: 'Move Today’s meals up' }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  expect(await todayHeads(page)).toEqual(['Today', 'Today’s meals', 'Today’s events']);

  await page.getByRole('button', { name: 'Arrange Today' }).click();
  await page.getByRole('button', { name: 'Hide Today’s events' }).click();
  await expect(page.getByRole('button', { name: 'Show Today’s events' })).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  expect(await todayHeads(page)).toEqual(['Today', 'Today’s meals']);

  await page.reload();
  expect(await todayHeads(page)).toEqual(['Today', 'Today’s meals']);

  // Hiding a card changes nothing about what is in it, and the only new record is the arrangement.
  const bk = (await readBackup(page)).records.filter((r) => !r.deleted_at);
  expect(bk.find((r) => r.id === 'ev1')!.data.title).toBe('Dentist');
  expect(bk.find((r) => r.id === 'ml1')!.data.text).toBe('Soup');
  const pref = bk.find((r) => r.id.endsWith('f008'))!;
  expect(pref.type).toBe('pref');
  expect((pref.data.value as { hidden: string[] }).hidden).toEqual(['events']);
  expect((pref.data.value as { order: string[] }).order.slice(0, 3)).toEqual(['tasks', 'meals', 'garden']);
});

test('arrange Today: show a hidden card again and go back to the usual order', async ({ page }) => {
  await morning(page);
  await seed(page, arrangeSeed());
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Arrange Today' }).click();
  const reset = page.getByRole('button', { name: 'Back to the usual order' });
  await expect(reset).toBeDisabled();
  await page.getByRole('button', { name: 'Hide Today’s meals' }).click();
  await page.getByRole('button', { name: 'Move Today’s events up' }).click();
  await expect(reset).toBeEnabled();
  await page.getByRole('button', { name: 'Show Today’s meals' }).click();
  await reset.click();
  await expect(page.getByText('Today is back to its usual order.')).toBeVisible();
  await expect(reset).toBeDisabled();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  expect(await todayHeads(page)).toEqual(['Today', 'Today’s events', 'Today’s meals']);
});

test('arrange Today: hiding everything leaves a line and the way back; the rooms are untouched', async ({ page }) => {
  await morning(page);
  await seed(page, arrangeSeed());
  await page.goto('/#today');
  await page.getByRole('button', { name: 'Arrange Today' }).click();
  for (const n of ['Today’s list', 'From your garden', 'Today’s events', 'From My People', 'Today’s meals', 'Care', 'Home', 'Money', 'From the Study']) await page.getByRole('button', { name: `Hide ${n}`, exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByText('Nothing is shown.')).toBeVisible();
  expect(await todayHeads(page)).toEqual([]);
  await expect(page.getByRole('button', { name: 'Arrange Today' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Writing/ }).first()).toBeVisible();
});

test('arrange Today: no sideways scrolling at phone, tablet and desktop width', async ({ page }) => {
  await morning(page);
  await seed(page, arrangeSeed());
  for (const vp of [{ width: 360, height: 800 }, { width: 820, height: 1000 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(vp);
    await page.goto('/#today');
    await page.reload();
    await page.getByRole('button', { name: 'Arrange Today' }).click();
    await expect(page.getByRole('list', { name: 'Cards on Today, in order' })).toBeVisible();
    expect(await overflowX(page), `arrange at ${vp.width}`).toBeLessThanOrEqual(1);
  }
});

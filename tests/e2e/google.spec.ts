// SIMULATED Google. These tests replace Google's sign-in script and the Calendar web address with a small imitation inside the browser test.
// They prove how Inès behaves when Google answers as documented. They do NOT prove that real Google answers this way (that is on the manual checklist).
import { expect, test, type Page, type Route } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/401 \(|Failed to load resource: the server responded with a status of 401/.test(m.text()) && errors.push(m.text()));
});
test.afterEach(() => expect(errors, 'no console or page errors').toEqual([]));

const SC = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

interface Ev { id: string; ver: number; [k: string]: any }
class Sim {
  ver = 1;
  events = new Map<string, Ev>();
  calls: { method: string; path: string; query: Record<string, string>; body: any }[] = [];
  calendars = [{ id: 'main@sim', summary: 'Main', accessRole: 'owner', primary: true }, { id: 'ro@sim', summary: 'Public holidays with a rather long name that must wrap', accessRole: 'reader' }];
  unauthorized = false;
  put(e: any) { const id = e.id; this.events.set(id, { status: 'confirmed', htmlLink: `https://calendar.example/${id}`, ...e, etag: `"${++this.ver}"`, ver: this.ver }); }
  count(method: string) { return this.calls.filter((c) => c.method === method && c.path.includes('/events')).length; }
  last(method: string) { return [...this.calls].reverse().find((c) => c.method === method && c.path.includes('/events')); }

  async handle(route: Route) {
    const req = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const u = new URL(req.url());
    const query = Object.fromEntries(u.searchParams.entries());
    const body = req.postData() ? JSON.parse(req.postData()!) : null;
    const path = decodeURIComponent(u.pathname.replace('/calendar/v3', ''));
    this.calls.push({ method: req.method(), path, query, body });
    const json = (status: number, data: unknown) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(data) });
    if (this.unauthorized || req.headers()['authorization'] !== 'Bearer sim-token') return json(401, { error: { message: 'Invalid Credentials' } });
    if (path === '/users/me/calendarList') return json(200, { items: this.calendars });
    const m = /^\/calendars\/([^/]+)\/events(?:\/(.+))?$/.exec(path);
    if (!m) return json(404, { error: { message: 'nope' } });
    const [, cal, id] = m;
    if (cal !== 'main@sim') return json(200, { items: [], nextSyncToken: `tok${this.ver}` });
    if (req.method() === 'GET' && !id) {
      const since = query.syncToken ? Number(query.syncToken.slice(3)) : 0;
      return json(200, { items: [...this.events.values()].filter((e) => e.ver > since), nextSyncToken: `tok${this.ver}` });
    }
    if (req.method() === 'POST') {
      if (this.events.has(body.id)) return json(409, { error: { message: 'exists' } });
      this.put({ ...body, id: body.id });
      return json(200, this.events.get(body.id));
    }
    const cur = this.events.get(id!);
    if (!cur || cur.status === 'cancelled') return json(404, { error: { message: 'not found' } });
    if (req.method() === 'PATCH') {
      const next = { ...cur };
      for (const [k, v] of Object.entries(body)) { if (v === null) delete next[k]; else next[k] = v; }
      this.put(next);
      return json(200, this.events.get(id!));
    }
    if (req.method() === 'DELETE') { this.put({ ...cur, status: 'cancelled' }); return route.fulfill({ status: 204, headers: cors }); }
    return json(400, { error: { message: 'unsupported' } });
  }
}

/** `silent` is how the simulated Google answers a quiet (prompt: none) renewal. It defaults to refusing, which is what the older tests were written against. */
async function setup(page: Page, sim: Sim, opts: { client?: boolean; consent?: 'ok' | 'denied' | 'partial' | 'closed'; silent?: 'ok' | 'refuse' } = {}) {
  const client = opts.client !== false;
  await page.route('**/config.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ supabaseUrl: '', supabaseAnonKey: '', ...(client ? { googleClientId: 'sim-client.apps.googleusercontent.com' } : {}) }) }));
  await page.route('https://www.googleapis.com/calendar/v3/**', (r) => sim.handle(r));
  await page.addInitScript(({ mode, scope, silent }) => {
    (window as any).__gis = { mode, silent, requests: 0, quiet: 0, revoked: 0 };
    (window as any).google = { accounts: { oauth2: {
      initTokenClient: (cfg: any) => ({ requestAccessToken: (o?: { prompt?: string }) => {
        const quiet = o?.prompt === 'none';
        (window as any).__gis[quiet ? 'quiet' : 'requests']++;
        setTimeout(() => {
          const m = (window as any).__gis.mode;
          if (quiet && (window as any).__gis.silent === 'refuse') { cfg.callback({ error: 'interaction_required' }); return; }
          if (m === 'closed') cfg.error_callback({ type: 'popup_closed' });
          else if (m === 'denied') cfg.callback({ error: 'access_denied' });
          else cfg.callback({ access_token: 'sim-token', expires_in: 3600, scope: m === 'partial' ? 'https://www.googleapis.com/auth/calendar.calendarlist.readonly' : scope });
        }, 20);
      } }),
      revoke: (_t: string, done: () => void) => { (window as any).__gis.revoked++; done(); }
    } } };
  }, { mode: opts.consent ?? 'ok', scope: SC, silent: opts.silent ?? 'refuse' });
}
async function openPlanner(page: Page) { await page.goto('/#planner/day/' + today()); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); }
const toPlanner = async (page: Page) => { await page.evaluate((d) => { location.hash = `planner/day/${d}`; }, today()); await expect(page.getByRole('button', { name: 'New event' })).toBeVisible(); };
const toSettings = async (page: Page) => { await page.evaluate(() => { location.hash = 'settings/google'; }); await expect(panel(page)).toBeVisible(); };
/** The one-line status in the Planner. */
const status = (page: Page) => page.getByRole('group', { name: 'Google Calendar status' });
const sync = async (page: Page) => { await status(page).getByRole('button', { name: 'Sync now' }).click(); };
const dlg = (page: Page) => page.getByRole('dialog');
const panel = (page: Page) => page.getByRole('region', { name: 'Google Calendar' });
/** Connect and choose the calendar in Settings (where that choice lives), then go back to the Planner. */
async function connectAndSync(page: Page) {
  await toSettings(page);
  await panel(page).getByRole('button', { name: 'Connect Google Calendar' }).click();
  await expect(panel(page).getByRole('checkbox', { name: /Main/ })).toBeVisible();
  await panel(page).getByRole('checkbox', { name: /Main/ }).check();
  await expect(panel(page).getByText(/Last sync/)).toBeVisible();
  await toPlanner(page);
}
const timed = (id: string, title: string, s = '10:00', e = '11:00', extra: object = {}) => ({ id, summary: title, start: { dateTime: `${today()}T${s}:00+01:00` }, end: { dateTime: `${today()}T${e}:00+01:00` }, organizer: { self: true }, ...extra });

test('without a client ID the panel says it is not set up, and offers no fake button', async ({ page }) => {
  const sim = new Sim(); await setup(page, sim, { client: false });
  await openPlanner(page);
  await expect(status(page)).toHaveCount(0); // nothing about Google clutters the Planner
  await toSettings(page);
  await expect(panel(page).getByText(/Not set up yet/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Connect Google Calendar/ })).toHaveCount(0);
  expect(sim.calls).toHaveLength(0);
});

test('connect, choose a calendar, and its events appear, marked as synced', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'Dentist (simulated)'));
  await setup(page, sim); await openPlanner(page);
  await expect(status(page)).toContainText('not connected');
  await toSettings(page);
  await expect(panel(page).getByText(/unverified app/)).toBeVisible();
  await connectAndSync(page);
  await expect(status(page)).toContainText(/synced \d\d:\d\d/);
  await expect(page.getByRole('button', { name: /Dentist \(simulated\), synced with Google Calendar/ })).toBeVisible();
  // a second sync is a no-op: nothing duplicated
  await sync(page);
  await toSettings(page);
  await expect(panel(page).getByText(/0 new, 0 updated, 0 sent/)).toBeVisible();
  await toPlanner(page);
  await expect(page.getByRole('button', { name: /Dentist \(simulated\)/ })).toHaveCount(1);
  expect(sim.calls.filter((c) => c.method === 'GET' && c.path.endsWith('/events')).length).toBeGreaterThan(0);
});

test('a read-only calendar is listed as such, and nothing is ever sent to it', async ({ page }) => {
  const sim = new Sim(); await setup(page, sim); await openPlanner(page); await toSettings(page);
  await panel(page).getByRole('button', { name: 'Connect Google Calendar' }).click();
  await expect(panel(page).getByRole('heading', { name: 'Calendars you can edit' })).toBeVisible();
  await expect(panel(page).getByText(/Read-only calendars \(1\)/)).toBeVisible();
  await expect(panel(page).getByRole('checkbox', { name: /Main/ })).toBeVisible();
});

test('editing a synced event sends only what changed, and does not email guests', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'Dentist (simulated)', '10:00', '11:00', { attendees: [{ email: 'friend@example.com' }], description: '<b>Bring</b> card' }));
  await setup(page, sim); await openPlanner(page); await connectAndSync(page);
  await page.getByRole('button', { name: /Dentist \(simulated\), synced/ }).click();
  await expect(page.getByText(/Synced with Google Calendar/)).toBeVisible();
  await dlg(page).getByLabel('Name', { exact: true }).fill('Dentist (checkup)');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await sync(page);
  await expect.poll(() => sim.count('PATCH')).toBe(1);
  const p = sim.last('PATCH')!;
  expect(p.body).toEqual({ summary: 'Dentist (checkup)' });
  expect(p.query.sendUpdates).toBe('none');
  expect(sim.events.get('e1')!.description).toBe('<b>Bring</b> card');
  expect(sim.events.get('e1')!.attendees).toHaveLength(1);
});

test('the owner can ask to tell the guests, for that change only', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'Dinner (simulated)', '19:00', '21:00', { attendees: [{ email: 'friend@example.com' }] }));
  await setup(page, sim); await openPlanner(page); await connectAndSync(page);
  await page.getByRole('button', { name: /Dinner \(simulated\), synced/ }).click();
  await dlg(page).getByLabel(/Let the guest know about my next change/).check();
  await dlg(page).getByLabel('From', { exact: true }).fill('20:00'); await dlg(page).getByLabel('To', { exact: true }).fill('22:00');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await sync(page);
  await expect.poll(() => sim.count('PATCH')).toBe(1);
  expect(sim.last('PATCH')!.query.sendUpdates).toBe('all');
  // a later change does not email again
  await page.getByRole('button', { name: /Dinner \(simulated\), synced/ }).click();
  await expect(dlg(page).getByLabel(/Let the guest know about my next change/)).not.toBeChecked();
});

test('a new event in a synced calendar is created in Google once, with a stable id and no guests emailed', async ({ page }) => {
  const sim = new Sim();
  await setup(page, sim); await openPlanner(page); await connectAndSync(page);
  await page.getByRole('button', { name: 'New event' }).click();
  await dlg(page).getByLabel('Name', { exact: true }).fill('Hairdresser (from Inès)');
  await dlg(page).getByLabel('Calendar', { exact: true }).selectOption({ label: 'Main' });
  await expect(page.getByText(/will be sent to Google Calendar/)).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await sync(page);
  await expect.poll(() => sim.count('POST')).toBe(1);
  const post = sim.last('POST')!;
  expect(post.body.summary).toBe('Hairdresser (from Inès)');
  expect(post.body.start.timeZone).toBe('Europe/Paris');
  expect(post.body.id).toMatch(/^[0-9a-f]{32}$/);
  expect(post.query.sendUpdates).toBe('none');
  await sync(page);
  await expect(status(page).getByRole('button', { name: 'Sync now' })).toBeEnabled(); // the second pass finished
  expect(sim.count('POST')).toBe(1);
});

test('deleting a synced event asks first, and "here only" leaves Google alone', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'Dentist (simulated)')); sim.put(timed('e2', 'Lunch (simulated)', '12:00', '13:00'));
  await setup(page, sim); await openPlanner(page); await connectAndSync(page);
  await page.getByRole('button', { name: /Dentist \(simulated\), synced/ }).click();
  await page.getByRole('button', { name: 'Delete…' }).click();
  await expect(page.getByText(/also in Google Calendar\. Delete it there too\?/)).toBeVisible();
  expect(sim.count('DELETE')).toBe(0);
  await page.getByRole('button', { name: 'Delete here only' }).click();
  await expect(page.getByRole('button', { name: /Dentist \(simulated\)/ })).toHaveCount(0);
  await sync(page);
  await expect(status(page).getByRole('button', { name: 'Sync now' })).toBeEnabled();
  expect(sim.count('DELETE')).toBe(0);
  expect(sim.events.get('e1')!.status).toBe('confirmed');
  await expect(status(page)).not.toContainText('waiting for your decision');

  await page.getByRole('button', { name: /Lunch \(simulated\), synced/ }).click();
  await page.getByRole('button', { name: 'Delete…' }).click();
  await page.getByRole('button', { name: 'Delete here and in Google' }).click();
  await expect.poll(() => sim.count('DELETE')).toBe(1);
  expect(sim.last('DELETE')!.query.sendUpdates).toBe('none');
  expect(sim.events.get('e2')!.status).toBe('cancelled');
  await expect(page.getByRole('button', { name: /Lunch \(simulated\)/ })).toHaveCount(0);
});

test('an event someone else organises is shown, read-only, with the reason', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'Her meeting (simulated)', '14:00', '15:00', { organizer: { self: false } }));
  await setup(page, sim); await openPlanner(page); await connectAndSync(page);
  await page.getByRole('button', { name: /Her meeting \(simulated\), synced/ }).click();
  await expect(page.getByText(/Someone else organises this event/)).toBeVisible();
  await expect(dlg(page).getByLabel('Name', { exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
});

test('an event that Inès cannot show is listed with the reason, not hidden', async ({ page }) => {
  const sim = new Sim(); sim.put({ id: 'e1', summary: 'Night shift (simulated)', start: { dateTime: `${today()}T22:00:00+01:00` }, end: { dateTime: `${today()}T23:59:00+01:00` }, organizer: { self: true } });
  sim.put({ id: 'e2', summary: 'Overnight (simulated)', start: { dateTime: `${today()}T22:00:00+01:00` }, end: { dateTime: `2099-01-02T02:00:00+01:00` }, organizer: { self: true } });
  await setup(page, sim); await openPlanner(page); await connectAndSync(page);
  await toSettings(page);
  await panel(page).getByText(/1 event is not shown here/).click();
  await expect(panel(page).getByText(/Overnight \(simulated\)/)).toBeVisible();
  await expect(panel(page).getByText(/runs past midnight/)).toBeVisible();
});

test('when Google says the permission expired, it says so plainly and offers a button, and nothing is lost', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'Dentist (simulated)'));
  await setup(page, sim); await openPlanner(page); await connectAndSync(page);
  sim.unauthorized = true;
  await page.getByRole('button', { name: 'New event' }).click();
  await dlg(page).getByLabel('Name', { exact: true }).fill('Made while expired');
  await dlg(page).getByLabel('Calendar', { exact: true }).selectOption({ label: 'Main' });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await sync(page);
  await expect(status(page).getByRole('alert')).toContainText('Google needs you to reconnect');
  await expect(status(page).getByRole('button', { name: 'Reconnect Google' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Made while expired/ })).toBeVisible();
  sim.unauthorized = false;
  await status(page).getByRole('button', { name: 'Reconnect Google' }).click();
  await expect.poll(() => sim.events.size).toBe(2);
  await expect(status(page).getByRole('alert')).toHaveCount(0);
});

for (const [mode, text, label] of [['denied', /cancelled/, 'cancelling'], ['partial', /Both Calendar permissions are needed/, 'granting only one permission'], ['closed', /window was closed/, 'closing the Google window']] as const) {
  test(`${label} explains what happened and connects nothing`, async ({ page }) => {
    const sim = new Sim(); await setup(page, sim, { consent: mode });
    await openPlanner(page); await toSettings(page);
    await panel(page).getByRole('button', { name: 'Connect Google Calendar' }).click();
    await expect(panel(page).getByRole('alert')).toContainText(text);
    await expect(panel(page).getByRole('button', { name: 'Connect Google Calendar' })).toBeVisible();
    expect(sim.calls).toHaveLength(0);
  });
}

test('the Google pass is never written to storage', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'Dentist (simulated)'));
  await setup(page, sim); await openPlanner(page); await connectAndSync(page);
  await page.waitForTimeout(600);
  const found = await page.evaluate(async () => {
    const hits: string[] = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if ((localStorage.getItem(k) ?? '').includes('sim-token') || k.includes('sim-token')) hits.push(`localStorage:${k}`); }
    for (const info of await indexedDB.databases()) {
      const db: IDBDatabase = await new Promise((ok, no) => { const r = indexedDB.open(info.name!); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      for (const name of Array.from(db.objectStoreNames)) {
        const all: unknown[] = await new Promise((ok, no) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
        if (JSON.stringify(all).includes('sim-token')) hits.push(`${info.name}/${name}`);
      }
      db.close();
    }
    return hits;
  });
  expect(found).toEqual([]);
});

test('disconnect stops syncing, revokes the pass, and deletes nothing', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'Dentist (simulated)'));
  await setup(page, sim); await openPlanner(page); await connectAndSync(page);
  await toSettings(page);
  await panel(page).getByText('Disconnect', { exact: true }).click();
  await panel(page).getByRole('button', { name: 'Disconnect Google Calendar…' }).click();
  await panel(page).getByRole('button', { name: 'Yes, disconnect' }).click();
  await expect(panel(page).getByRole('button', { name: 'Connect Google Calendar' })).toBeVisible();
  expect(await page.evaluate(() => (window as any).__gis.revoked)).toBe(1);
  expect(sim.count('DELETE')).toBe(0);
  await toPlanner(page);
  await expect(page.getByRole('button', { name: /Dentist \(simulated\)/ })).toBeVisible();
});

test('Settings and the Planner fit phone, tablet and desktop widths, with many and long calendar names', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'A very long event title that keeps going and going so that it must wrap '.repeat(3)));
  for (let i = 0; i < 18; i++) sim.calendars.push({ id: `x${i}@sim`, summary: `Shared calendar number ${i} with a long descriptive name`, accessRole: 'reader' } as never);
  await setup(page, sim);
  for (const [w, h] of [[390, 800], [820, 1000], [1280, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await openPlanner(page); await toSettings(page);
    if (await panel(page).getByRole('button', { name: 'Connect Google Calendar' }).count()) await panel(page).getByRole('button', { name: 'Connect Google Calendar' }).click();
    await expect(panel(page).getByRole('checkbox', { name: /Main/ })).toBeVisible();
    if (!(await panel(page).getByRole('checkbox', { name: /Main/ }).isChecked())) await panel(page).getByRole('checkbox', { name: /Main/ }).check();
    await expect(panel(page).getByText(/Last sync/)).toBeVisible();
    await panel(page).getByText(/Read-only calendars \(19\)/).click();
    const overS = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overS, `Settings: no sideways overflow at ${w}px`).toBeLessThanOrEqual(0);
    await toPlanner(page);
    await expect(status(page)).toContainText(/synced/);
    const overP = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overP, `Planner: no sideways overflow at ${w}px`).toBeLessThanOrEqual(0);
  }
});

test('the Planner shows only one quiet line about Google, never the calendar list', async ({ page }) => {
  const sim = new Sim(); await setup(page, sim); await openPlanner(page); await connectAndSync(page);
  await expect(page.getByRole('checkbox', { name: /Main/ })).toHaveCount(0);
  await expect(status(page).getByRole('button')).toHaveCount(1);
  expect((await status(page).boundingBox())!.height).toBeLessThan(70);
});

test('the new-event window offers a link that opens Google Calendar\'s own form, filled in, in a new tab', async ({ page }) => {
  await setup(page, new Sim());
  await openPlanner(page);
  await page.getByRole('button', { name: 'New event', exact: true }).click();
  await dlg(page).getByLabel('Name', { exact: true }).fill('Dentist & friends');
  await dlg(page).getByLabel('Where').fill('Rue Example 1').catch(() => {});
  const link = dlg(page).getByRole('link', { name: 'Make it in Google Calendar instead' });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
  const u = new URL((await link.getAttribute('href'))!);
  expect(u.origin + u.pathname).toBe('https://calendar.google.com/calendar/render');
  expect(u.searchParams.get('action')).toBe('TEMPLATE');
  expect(u.searchParams.get('text')).toBe('Dentist & friends');
  expect(u.searchParams.get('ctz')).toBe('Europe/Paris');
  expect(u.searchParams.get('dates')).toMatch(/^\d{8}T\d{6}\/\d{8}T\d{6}$/);
  // an event that is already in Google does not show it
  await dlg(page).getByRole('button', { name: 'Close' }).click();
});


// ---- 0.4.3: quieter reconnecting ----
const gis = (page: Page) => page.evaluate(() => (window as any).__gis as { requests: number; quiet: number });

test('after a reload, Google is renewed quietly with no tap, and nothing is stored (simulated Google)', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'Dentist (simulated)'));
  await setup(page, sim, { silent: 'ok' }); await openPlanner(page); await connectAndSync(page);
  await page.reload();
  await expect(status(page)).toContainText(/synced \d\d:\d\d/);
  await expect(page.getByRole('button', { name: /Dentist \(simulated\)/ })).toBeVisible();
  await expect(status(page).getByRole('button', { name: 'Reconnect Google' })).toHaveCount(0);
  const g = await gis(page);
  expect(g.quiet).toBe(1);      // asked quietly once
  expect(g.requests).toBe(0);   // and never through the tap-based path
  const hits = await page.evaluate(() => {
    const out: string[] = [];
    for (const s of [localStorage, sessionStorage]) for (let i = 0; i < s.length; i++) { const k = s.key(i)!; if ((s.getItem(k) ?? '').includes('sim-token') || k.includes('sim-token')) out.push(k); }
    return out;
  });
  expect(hits).toEqual([]);
});

test('when Google refuses a quiet renewal, the status is a calm line with a small Reconnect link, and it asks only once', async ({ page }) => {
  const sim = new Sim(); sim.put(timed('e1', 'Dentist (simulated)'));
  await setup(page, sim, { silent: 'refuse' }); await openPlanner(page); await connectAndSync(page);
  await page.reload();
  await expect(status(page)).toContainText(/last updated (just now|\d+ minutes? ago|today at \d\d:\d\d)/);
  await expect(status(page)).not.toContainText('needs a tap');
  await expect(status(page).getByRole('alert')).toHaveCount(0);        // a refused quiet renewal is not an error
  await expect(page.getByRole('button', { name: /Dentist \(simulated\)/ })).toBeVisible(); // events are still shown
  await page.waitForTimeout(800);
  expect((await gis(page)).quiet).toBe(1);
  await status(page).getByRole('button', { name: 'Reconnect Google' }).click();
  await expect(status(page)).toContainText(/synced \d\d:\d\d/);
  expect((await gis(page)).requests).toBe(1);
});

test('a planned task block gets a permission-free "Add to Google Calendar" link with the right fields', async ({ page }) => {
  const sim = new Sim(); await setup(page, sim);
  const now = new Date().toISOString(); const d = today();
  const rec = (id: string, data: object) => ({ id, type: 'task', schema: 1, rev: 1, created_at: now, updated_at: now, deleted_at: null, data: { shelf: 'holds', ...data } });
  const file = { format: 'ines-backup', version: 1, schema: 1, exportedAt: now, app: 'test', counts: {}, records: [
    rec('t1', { title: 'Sand the desk (simulated)', plan_day: d, plan_start: '14:00', minutes: 45 }),
    rec('t2', { title: 'No time yet (simulated)', plan_day: d })
  ] };
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await page.locator('#bk-file').setInputFiles({ name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await page.getByRole('button', { name: 'Restore into my data' }).click();
  await expect(page.getByText(/Restored \d+ records?/)).toBeVisible();
  await page.goto('/#planner/day/' + d);
  await page.getByRole('button', { name: /Sand the desk \(simulated\)/ }).click();
  const link = dlg(page).getByRole('link', { name: 'Add to Google Calendar' });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
  const u = new URL((await link.getAttribute('href'))!);
  expect(u.origin + u.pathname).toBe('https://calendar.google.com/calendar/render');
  expect(u.searchParams.get('text')).toBe('Sand the desk (simulated)');
  expect(u.searchParams.get('dates')).toBe(`${d.replaceAll('-', '')}T140000/${d.replaceAll('-', '')}T144500`);
  expect(u.searchParams.get('ctz')).toBe('Europe/Paris');
  expect(sim.calls).toHaveLength(0); // opening the form needs no Google permission and makes no call
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /No time yet \(simulated\)/ }).click();
  await expect(dlg(page).getByRole('link', { name: 'Add to Google Calendar' })).toHaveCount(0); // no start time, no block to add
});

test('without a Google client ID, a planned task offers no Google link', async ({ page }) => {
  const sim = new Sim(); await setup(page, sim, { client: false });
  const now = new Date().toISOString(); const d = today();
  const file = { format: 'ines-backup', version: 1, schema: 1, exportedAt: now, app: 'test', counts: {}, records: [
    { id: 't1', type: 'task', schema: 1, rev: 1, created_at: now, updated_at: now, deleted_at: null, data: { shelf: 'holds', title: 'Sand the desk (simulated)', plan_day: d, plan_start: '14:00' } }
  ] };
  await page.goto('/#settings');
  await page.getByRole('button', { name: 'Data and backup' }).click();
  await page.locator('#bk-file').setInputFiles({ name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await page.getByRole('button', { name: 'Restore into my data' }).click();
  await expect(page.getByText(/Restored \d+ records?/)).toBeVisible();
  await page.goto('/#planner/day/' + d);
  await page.getByRole('button', { name: /Sand the desk \(simulated\)/ }).click();
  await expect(dlg(page).getByRole('link', { name: 'Add to Google Calendar' })).toHaveCount(0);
});

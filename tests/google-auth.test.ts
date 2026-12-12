// SIMULATED: these tests replace Google's sign-in script with a stand-in. They check Inès's own handling of a quiet renewal
// (what it asks for, what it does when Google refuses, that it never hangs), not what real Google or real Safari will do.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleAuth } from '../src/lib/google/auth';
import { GOOGLE_SCOPES } from '../src/lib/google/map';

type Cfg = { callback: (r: Record<string, unknown>) => void; error_callback: (e: { type?: string }) => void };
let cfg: Cfg;
let asked: (Record<string, unknown> | undefined)[];
let answer: (c: Cfg) => void;

beforeEach(() => {
  asked = [];
  answer = (c) => c.callback({ access_token: 'sim-token', expires_in: 3600, scope: GOOGLE_SCOPES.join(' ') });
  (globalThis as any).window = globalThis;
  (globalThis as any).google = { accounts: { oauth2: {
    initTokenClient: (c: Cfg) => { cfg = c; return { requestAccessToken: (o?: Record<string, unknown>) => { asked.push(o); answer(c); } }; },
    revoke: (_t: string, done: () => void) => done()
  } } };
});
afterEach(() => { vi.useRealTimers(); delete (globalThis as any).google; delete (globalThis as any).window; });

const ready = async () => { const a = new GoogleAuth('sim-client'); await a.prepare(); return a; };

describe('quiet renewal (simulated Google)', () => {
  it('asks for a new pass with prompt none, and stores it in memory only', async () => {
    const a = await ready();
    expect(await a.renew()).toBe(true);
    expect(asked).toEqual([{ prompt: 'none' }]);
    expect(a.valid).toBe(true);
    expect(a.token).toBe('sim-token');
  });

  it('a tap-based request still asks with no options, so consent screens still work', async () => {
    const a = await ready();
    await a.request();
    expect(asked).toEqual([undefined]);
  });

  it('answers false, without throwing, when Google needs the person to act', async () => {
    const a = await ready();
    answer = (c) => c.callback({ error: 'interaction_required' });
    expect(await a.renew()).toBe(false);
    expect(a.valid).toBe(false);
  });

  it('answers false when the browser blocks the request or the window closes', async () => {
    const a = await ready();
    answer = (c) => c.error_callback({ type: 'popup_failed_to_open' });
    expect(await a.renew()).toBe(false);
    answer = (c) => c.error_callback({ type: 'popup_closed' });
    expect(await a.renew()).toBe(false);
  });

  it('refuses a renewal that comes back without both Calendar permissions', async () => {
    const a = await ready();
    answer = (c) => c.callback({ access_token: 'x', expires_in: 3600, scope: GOOGLE_SCOPES[0]! });
    expect(await a.renew()).toBe(false);
    expect(a.valid).toBe(false);
  });

  it('gives up after ten seconds if Google never answers, and is usable again afterwards', async () => {
    vi.useFakeTimers();
    const a = await ready();
    answer = () => {};
    const p = a.renew();
    await vi.advanceTimersByTimeAsync(10_001);
    expect(await p).toBe(false);
    answer = (c) => c.callback({ access_token: 'later', expires_in: 3600, scope: GOOGLE_SCOPES.join(' ') });
    expect(await a.renew()).toBe(true);
  });

  it('a second call while one is under way shares it instead of asking twice', async () => {
    vi.useFakeTimers();
    const a = await ready();
    let reply: (() => void) | null = null;
    answer = (c) => { reply = () => c.callback({ access_token: 't', expires_in: 3600, scope: GOOGLE_SCOPES.join(' ') }); };
    const p1 = a.renew(); const p2 = a.renew();
    reply!();
    expect(await p1).toBe(true); expect(await p2).toBe(true);
    expect(asked).toHaveLength(1);
  });

  it('does nothing before Google\'s code is ready', async () => {
    const a = new GoogleAuth('sim-client');
    expect(await a.renew()).toBe(false);
    expect(asked).toHaveLength(0);
  });

  it('knows when a new pass is due: none, or one ending within ten minutes', async () => {
    vi.useFakeTimers();
    const a = await ready();
    expect(a.needsRenewal).toBe(true);
    await a.renew();
    expect(a.needsRenewal).toBe(false);
    vi.setSystemTime(Date.now() + 49 * 60_000);
    expect(a.needsRenewal).toBe(false);
    vi.setSystemTime(Date.now() + 2 * 60_000);
    expect(a.needsRenewal).toBe(true);
  });
});

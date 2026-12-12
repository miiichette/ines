<script lang="ts">
  import { app } from '../app.svelte';
  import { gsync } from '../google/google.svelte';
  import type { GCal, } from '../google/map';
  import type { Skipped } from '../google/sync';

  let { plain = false }: { plain?: boolean } = $props();
  const safe = (u: string) => (/^https:\/\//.test(u) ? u : '');
  const time = (iso: string | null) => (iso ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '');

  type CalRow = { id: string; data: { name: string; g_id?: string; g_sync?: boolean; g_role?: string; g_skipped?: Skipped[]; slot?: number } };
  const linked = $derived.by(() => { app.tick; return (app.store.list('calendar') as unknown as CalRow[]).filter((c) => c.data.g_id); });
  const isOn = (g: GCal) => linked.some((c) => c.data.g_id === g.id && c.data.g_sync !== false);
  const pending = $derived.by(() => { app.tick; return gsync.pending(); });
  const skipped = $derived(linked.filter((c) => c.data.g_sync !== false).flatMap((c) => c.data.g_skipped ?? []));
  const rows = $derived<GCal[]>(gsync.gcals.length ? gsync.gcals : linked.map((c) => ({ id: c.data.g_id!, summary: c.data.name, accessRole: c.data.g_role ?? 'reader' })));
  const editable = $derived(rows.filter((g) => g.accessRole === 'owner' || g.accessRole === 'writer').sort((a, b) => a.summary.localeCompare(b.summary)));
  const readOnly = $derived(rows.filter((g) => !(g.accessRole === 'owner' || g.accessRole === 'writer')).sort((a, b) => a.summary.localeCompare(b.summary)));
  let confirmOff = $state(false);
  let working = $state<string | null>(null);

  async function toggle(g: GCal, on: boolean) {
    if (on) await gsync.link(g);
    else { const c = linked.find((x) => x.data.g_id === g.id); if (c) gsync.unlink(c.id); }
  }
  async function delThere(id: string) {
    working = id;
    try { await gsync.deleteThere(id); app.toast('Deleted in Google Calendar too'); } catch (e) { app.toast((e as Error).message); }
    working = null;
  }
</script>

<section class="gp" class:card={!plain} aria-labelledby="gp-h">
  <h2 id="gp-h">Google Calendar</h2>

  {#if !gsync.configured}
    <p class="muted small">Not set up yet, so events here stay in Inès. To connect Google Calendar you add a Google “client ID” once. The setup guide (Stage 5, <code>docs/SETUP.md</code>) walks you through it.</p>
  {:else if !gsync.connected}
    <p class="small">Connect Google Calendar to see your Google events here, and to send the events you make here to Google. While Inès is open it keeps both sides in step.</p>
    <p class="muted small">Inès will ask Google to let it list your calendars, and to view and edit events on your calendars. It cannot read your email or your files. You choose which calendars take part.</p>
    <button class="btn primary" onclick={() => gsync.connect()} disabled={gsync.loadingScript && !gsync.auth?.ready}>Connect Google Calendar</button>
    <p class="muted small">Google will show an “unverified app” warning, because this is your own private app: press <b>Advanced</b>, then <b>Continue</b>. While the app is in Google’s test mode, the permission lasts 7 days, so you reconnect about once a week.</p>
  {:else}
    {#if !gsync.tokenOk}
      <p class="small" role="status">Google’s permission lasts about an hour, so it needs a tap to refresh. Changes you make meanwhile are kept here and sent afterwards.</p>
      <button class="btn primary" onclick={() => gsync.connect()}>Reconnect Google</button>
    {:else}
      <div class="row">
        <button class="btn" onclick={() => gsync.syncAll()} disabled={gsync.busy}>{gsync.busy ? 'Syncing…' : 'Sync now'}</button>
        <span class="muted small" role="status">
          {#if gsync.lastRun}Last sync {time(gsync.lastRun)}{#if gsync.totals}{' '}· {gsync.totals.imported} new, {gsync.totals.updated} updated, {gsync.totals.pushed} sent{#if gsync.totals.removed}, {gsync.totals.removed} removed{/if}{/if}{:else}Not synced yet{/if}
        </span>
      </div>
    {/if}

    {#if gsync.error}<p class="err" role="alert">{gsync.error}</p>{/if}

    <h3>Calendars</h3>
    {#if !rows.length}
      <p class="muted small">No calendars loaded yet. {#if gsync.tokenOk}<button class="btn" onclick={() => gsync.refreshCalendars()}>Load my calendars</button>{:else}Reconnect first.{/if}</p>
    {:else}
      <h4>Calendars you can edit</h4>
      {#if editable.length}
        <ul class="cl">
          {#each editable as g (g.id)}
            <li><label class="chk"><input type="checkbox" checked={isOn(g)} disabled={!gsync.tokenOk && !isOn(g)} onchange={(e) => toggle(g, e.currentTarget.checked)} /><span>{g.summary}</span></label></li>
          {/each}
        </ul>
      {:else}<p class="muted small">None.</p>{/if}
      {#if readOnly.length}
        <details open={readOnly.some(isOn)}>
          <summary>Read-only calendars ({readOnly.length}): holidays, birthdays, shared with you</summary>
          <p class="muted small">Inès can show these but never changes them.</p>
          <ul class="cl">
            {#each readOnly as g (g.id)}
              <li><label class="chk"><input type="checkbox" checked={isOn(g)} disabled={!gsync.tokenOk && !isOn(g)} onchange={(e) => toggle(g, e.currentTarget.checked)} /><span>{g.summary}</span></label></li>
            {/each}
          </ul>
        </details>
      {/if}
      <p class="muted small">A ticked calendar appears in Inès with its events, and is kept in step both ways. A small <span class="gm" aria-hidden="true">G</span> marks the events that are in step with Google; events without it exist only in Inès. Unticking stops syncing; nothing is deleted anywhere.</p>
    {/if}

    {#if pending.length}
      <h3>Deleted here, still in Google</h3>
      <ul class="pend">
        {#each pending as p (p.id)}
          <li>
            <span><b>{p.data.title}</b> <span class="muted">{p.data.day}</span></span>
            <span class="row">
              <button class="btn danger" disabled={working === p.id || !gsync.tokenOk} onclick={() => delThere(p.id)}>Delete in Google too</button>
              <button class="btn" onclick={() => gsync.keepThere(p.id)}>Keep it in Google</button>
            </span>
          </li>
        {/each}
      </ul>
      <p class="muted small">Nothing is deleted in Google unless you press the red button.</p>
    {/if}

    {#if skipped.length}
      <details>
        <summary>{skipped.length} {skipped.length === 1 ? 'event is' : 'events are'} not shown here</summary>
        <ul class="skip">
          {#each skipped as s (s.id)}
            <li><b>{s.title}</b> <span class="muted">{s.day}</span><br /><span class="small">Not shown because {s.why}.</span>{#if safe(s.link)} <a href={safe(s.link)} target="_blank" rel="noopener noreferrer">Open in Google</a>{/if}</li>
          {/each}
        </ul>
      </details>
    {/if}

    <details class="off">
      <summary>Disconnect</summary>
      <p class="small muted">This stops syncing on this device and cancels its permission. Nothing is deleted in Inès or in Google. To remove the permission everywhere, remove Inès from the third-party access list in your Google Account’s security settings.</p>
      {#if confirmOff}
        <button class="btn danger" onclick={async () => { await gsync.disconnect(); confirmOff = false; }}>Yes, disconnect</button>
        <button class="btn" onclick={() => (confirmOff = false)}>Stay connected</button>
      {:else}
        <button class="btn" onclick={() => (confirmOff = true)}>Disconnect Google Calendar…</button>
      {/if}
    </details>
  {/if}
  {#if !gsync.connected && gsync.error}<p class="err" role="alert">{gsync.error}</p>{/if}
</section>

<style>
  .gp { display: grid; gap: 0.6rem; }
  h2 { font-size: 1.15rem; margin: 0; }
  h4 { font-size: 0.95rem; margin: 0.2rem 0 0; font-family: var(--body); font-weight: 500; color: var(--muted); }
  h3 { font-size: 1rem; margin: 0.4rem 0 0; font-family: var(--body); font-weight: 600; }
  .small { font-size: 0.88rem; margin: 0; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  .chk { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; font-weight: 400; }
  .chk input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); flex: none; }
  .pend li { display: grid; gap: 0.3rem; border: 1px solid var(--line); border-radius: 12px; padding: 0.5rem 0.7rem; }
  .skip li { border-top: 1px solid var(--line); padding: 0.4rem 0; overflow-wrap: anywhere; }
  summary { min-height: 44px; display: flex; align-items: center; gap: 0.5rem; cursor: pointer; font-weight: 500; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::before { content: ''; flex: none; width: 0.5rem; height: 0.5rem; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(-45deg); transition: transform 0.15s; }
  details[open] > summary::before { transform: rotate(45deg); }
  @media (prefers-reduced-motion: reduce) { summary::before { transition: none; } }
  .err { color: var(--link); border: 1px solid var(--link); border-radius: 10px; padding: 0.5rem 0.8rem; margin: 0; }
  code { overflow-wrap: anywhere; }
</style>

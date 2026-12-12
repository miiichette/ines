<script lang="ts">
  import { app } from '../app.svelte';
  import Appearance from './Appearance.svelte';
  import DataPanel from './DataPanel.svelte';
  import GooglePanel from './GooglePanel.svelte';
  import CalendarsPanel from './CalendarsPanel.svelte';
  import { SCHEMA_VERSION } from '../core/types';

  type Tab = 'appearance' | 'calendars' | 'google' | 'data' | 'account' | 'about';
  let { sub = '' }: { sub?: string } = $props();
  let tab = $state<Tab>('appearance');
  $effect(() => { if (sub === 'google') tab = 'google'; else if (sub === 'calendars') tab = 'calendars'; });
  let confirmOut = $state(false);
  const TABS: [Tab, string][] = [['appearance', 'Appearance'], ['calendars', 'Calendars'], ['google', 'Google Calendar'], ['data', 'Data and backup'], ['account', 'Account and sync'], ['about', 'About']];

  const counts = $derived.by(() => {
    app.tick;
    const c: Record<string, number> = {};
    for (const r of app.store.everything()) if (!r.deleted_at && r.type !== 'link' && r.type !== 'pref') c[r.type] = (c[r.type] ?? 0) + 1;
    return c;
  });
  async function copyDiagnostics() {
    const text = [`Inès ${__APP_VERSION__} (built ${__BUILD_DATE__})`, `Data format ${SCHEMA_VERSION}`, `Cloud: ${app.cloud ? 'configured' : 'not set up'}`, `Sync: ${app.sync.kind}`, `Unsynced records: ${app.dirtyCount}`, `Records: ${JSON.stringify(counts)}`, `Browser: ${navigator.userAgent}`].join('\n');
    try { await navigator.clipboard.writeText(text); app.toast('Diagnostics copied. They contain no personal content.'); } catch { app.toast('Could not copy automatically.'); }
  }
</script>

<h1>Settings</h1>
<div class="tabs" role="group" aria-label="Settings sections">
  {#each TABS as [id, name]}
    <button class="pill" aria-pressed={tab === id} onclick={() => (tab = id)}>{name}</button>
  {/each}
</div>

<div class="panel">
  {#if tab === 'appearance'}
    <Appearance />
  {:else if tab === 'calendars'}
    <CalendarsPanel />
  {:else if tab === 'google'}
    <GooglePanel plain />
  {:else if tab === 'data'}
    <DataPanel />
  {:else if tab === 'account'}
    <h2>Account and sync</h2>
    {#if app.cloud}
      <p>Signed in as <strong>{app.email}</strong>.</p>
      <p class="muted">Your data is kept in your own private database and copied to this device so the app works offline. Status: <strong>{app.sync.kind === 'idle' ? 'connected' : app.sync.kind}</strong>.</p>
      <div class="row"><button class="btn" onclick={() => app.syncNow()}>Sync now</button></div>
      <h3>Sign out</h3>
      <p class="muted">Signing out removes this device's copy. Your data stays safe in your database and returns when you sign in again.</p>
      {#if confirmOut}
        {#if app.dirtyCount > 0}<p class="warn" role="alert">{app.dirtyCount} change{app.dirtyCount === 1 ? ' has' : 's have'} not reached your database yet and would be lost. Connect to the internet and sync first, or download a backup.</p>{/if}
        <div class="row"><button class="btn danger" onclick={() => app.signOut()}>Sign out and clear this device</button><button class="btn" onclick={() => (confirmOut = false)}>Stay signed in</button></div>
      {:else}
        <button class="btn" onclick={() => (confirmOut = true)}>Sign out…</button>
      {/if}
    {:else}
      <p>Cloud sync is <strong>not set up</strong>, so everything is stored on this device only.</p>
      <p class="muted">To sync between your phone and computers, follow the setup guide in <code>docs/SETUP.md</code> in your repository. Until then, download backups regularly (Data and backup).</p>
    {/if}
  {:else}
    <h2>About</h2>
    <dl>
      <dt>Version</dt><dd>{__APP_VERSION__} (built {__BUILD_DATE__})</dd>
      <dt>Data format</dt><dd>{SCHEMA_VERSION}</dd>
      <dt>Time zone</dt><dd>Europe/Paris</dd>
      <dt>Records</dt><dd>{Object.entries(counts).map(([k, v]) => `${v} ${k}${v === 1 ? '' : 's'}`).join(', ') || 'none yet'}</dd>
      <dt>Analytics and tracking</dt><dd>None. Fonts are bundled with the app, so no request is made to any font service.</dd>
    </dl>
    <button class="btn" onclick={copyDiagnostics}>Copy diagnostics</button>
  {/if}
</div>

<style>
  h1 { font-size: 3rem; margin-bottom: 1rem; }
  .tabs { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1.2rem; }
  .panel :global(h2) { font-size: 2rem; margin: 0.4rem 0; }
  h3 { font-size: 1.5rem; margin: 1.4rem 0 0.3rem; }
  .row { display: flex; gap: 0.6rem; flex-wrap: wrap; margin-top: 0.8rem; }
  .warn { color: var(--link); font-weight: 600; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 0.5rem 1.4rem; margin: 1rem 0; }
  dt { font-weight: 600; }
  dd { margin: 0; }
</style>

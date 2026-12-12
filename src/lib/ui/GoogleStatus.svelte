<script lang="ts">
  import { app } from '../app.svelte';
  import { gsync } from '../google/google.svelte';
  import { syncedCalendars } from '../google/sync';
  import { ago } from '../core/ago';

  const time = (iso: string | null) => (iso ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '');
  const chosen = $derived.by(() => { app.tick; return syncedCalendars(app.store).length; });
  const waiting = $derived(gsync.pending().length);
  const lastUpdated = $derived(gsync.lastRun ? `Google Calendar · last updated ${ago(gsync.lastRun)}` : 'Google Calendar · not updated on this device yet');
</script>

{#if gsync.configured}
  <div class="gs" role="group" aria-label="Google Calendar status">
    {#if !gsync.connected}
      <span class="muted">Google Calendar is not connected. <a href="#settings/google">Connect it in Settings</a>.</span>
    {:else if !gsync.tokenOk}
      {#if gsync.renewing}
        <span class="muted" role="status">Google Calendar · refreshing…</span>
      {:else}
        <span class="muted" role="status">{lastUpdated}</span>
        <button class="link" onclick={() => gsync.connect()}>Reconnect Google</button>
      {/if}
    {:else if chosen === 0}
      <span class="muted">No Google calendar chosen yet. <a href="#settings/google">Choose in Settings</a>.</span>
    {:else}
      <span class="muted" role="status">Google Calendar{gsync.lastRun ? ` · synced ${time(gsync.lastRun)}` : ''}</span>
      <button class="btn" onclick={() => gsync.syncAll()} disabled={gsync.busy}>{gsync.busy ? 'Syncing…' : 'Sync now'}</button>
    {/if}
    {#if waiting}<span class="muted">{waiting} deleted {waiting === 1 ? 'event is' : 'events are'} waiting for your decision. <a href="#settings/google">Decide in Settings</a>.</span>{/if}
    {#if gsync.error}<span class="err" role="alert">{gsync.error}</span>{/if}
  </div>
{/if}

<style>
  .gs { display: flex; flex-wrap: wrap; gap: 0.3rem 0.8rem; align-items: center; margin-bottom: 0.8rem; font-size: 0.88rem; }
  .err { color: var(--link); }
  a, .link { color: var(--link); }
  /* A quiet text button: it sits in the line like a link, but keeps a comfortable touch area. */
  .link { background: none; border: 0; padding: 0.55rem 0; font: inherit; text-decoration: underline; cursor: pointer; min-height: 2.75rem; }
</style>

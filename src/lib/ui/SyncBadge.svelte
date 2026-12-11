<script lang="ts">
  import { app } from '../app.svelte';
  let open = $state(false);

  const info = $derived.by(() => {
    const s = app.sync;
    const n = app.dirtyCount;
    if (app.writeError) return { label: 'Not saved on this device', tone: 'bad', detail: `${app.writeError}. Export a backup if you can.` };
    if (!app.cloud) return { label: 'This device only', tone: 'neutral', detail: 'Cloud sync is not set up. Everything is saved on this device only, so keep a backup (Settings, Data).' };
    switch (s.kind) {
      case 'syncing': return { label: 'Saving…', tone: 'busy', detail: 'Sending your changes to your private database.' };
      case 'offline': return { label: n ? `Offline · ${n} to send` : 'Offline', tone: 'warn', detail: 'No connection. Your changes are kept on this device and will be sent automatically when you are back online.' };
      case 'error': return { label: 'Sync problem', tone: 'bad', detail: s.message };
      case 'signed-out': return { label: 'Signed out', tone: 'warn', detail: 'Sign in again to keep syncing.' };
      case 'idle': return n ? { label: `Unsaved · ${n}`, tone: 'warn', detail: 'Changes are waiting to be sent.' } : { label: 'Saved', tone: 'good', detail: s.lastSyncedAt ? `Last synced ${new Date(s.lastSyncedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.` : 'Connected.' };
      default: return { label: 'This device only', tone: 'neutral', detail: '' };
    }
  });
</script>

<div class="wrap">
  <button class="badge" aria-expanded={open} aria-controls="sync-pop" onclick={() => (open = !open)}>
    <span class="dot {info.tone}" aria-hidden="true"></span>{info.label}
  </button>
  {#if open}
    <div id="sync-pop" class="pop card" role="status">
      <p>{info.detail}</p>
      {#if app.cloud}
        <button class="btn" onclick={() => app.syncNow()}>Sync now</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .wrap { position: relative; }
  .badge { min-height: 44px; display: inline-flex; align-items: center; gap: 0.5rem; padding: 0 0.9rem; border-radius: 999px; border: 1px solid var(--line); background: transparent; font-size: 0.85rem; }
  .dot { width: 0.65rem; height: 0.65rem; border-radius: 50%; border: 2px solid var(--ink); background: transparent; }
  .dot.good { background: var(--ink); }
  .dot.busy { border-style: dotted; }
  .dot.warn { border-radius: 2px; }
  .dot.bad { border-radius: 2px; background: var(--accent); border-color: var(--accent); transform: rotate(45deg); }
  .pop { position: absolute; right: 0; top: calc(100% + 0.4rem); width: min(20rem, 86vw); z-index: 30; display: grid; gap: 0.8rem; font-size: 0.92rem; padding: 1rem; }
</style>

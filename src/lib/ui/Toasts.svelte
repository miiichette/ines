<script lang="ts">
  import { app } from '../app.svelte';
</script>

<div class="stack" aria-live="polite">
  {#if app.updateReady}
    <div class="toast card">
      <span>A new version is ready.</span>
      <button class="linkbtn" onclick={() => app.applyUpdate?.()}>Update now</button>
      <button class="linkbtn" onclick={() => (app.updateReady = false)}>Later</button>
    </div>
  {/if}
  {#each app.toasts as t (t.id)}
    <div class="toast card">
      <span>{t.text}</span>
      {#if t.undo}<button class="linkbtn" onclick={() => { app.undo(); app.dismissToast(t.id); }}>Undo</button>{/if}
      <button class="linkbtn" aria-label="Dismiss" onclick={() => app.dismissToast(t.id)}>×</button>
    </div>
  {/each}
</div>

<style>
  .stack { position: fixed; left: 0.8rem; right: 0.8rem; bottom: calc(0.8rem + env(safe-area-inset-bottom)); display: grid; gap: 0.5rem; justify-items: start; z-index: 60; pointer-events: none; max-width: 30rem; }
  .toast { pointer-events: auto; display: flex; align-items: center; gap: 0.4rem; padding: 0.3rem 0.5rem 0.3rem 1rem; border-radius: 999px; box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35); }
</style>

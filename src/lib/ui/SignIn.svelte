<script lang="ts">
  import { app } from '../app.svelte';
</script>

<main class="wrap">
  <div class="card box">
    <p class="eyebrow">Private</p>
    <h1>Inès</h1>
    <p class="lead">This space belongs to one person. Sign in with the Google account you used when you set it up.</p>
    <button class="btn primary" onclick={() => app.signIn()}>Continue with Google</button>
    {#if app.signInError}<p class="err" role="alert">{app.signInError}</p>{/if}
    <p class="muted small">Any other account is refused by the database itself, not just by this screen.</p>
  </div>
</main>

<style>
  .wrap { min-height: 100dvh; display: grid; place-items: center; padding: 1.5rem; }
  .box { max-width: 28rem; display: grid; gap: 1rem; }
  h1 { font-size: 3.2rem; font-style: italic; }
  .lead { font-size: 1.1rem; }
  .small { font-size: 0.9rem; }
  .err { color: var(--link); font-weight: 600; }
</style>

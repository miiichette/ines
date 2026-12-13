<script lang="ts">
  import { app } from './lib/app.svelte';
  import Today from './lib/ui/Today.svelte';
  import Inbox from './lib/ui/Inbox.svelte';
  import Settings from './lib/ui/Settings.svelte';
  import SignIn from './lib/ui/SignIn.svelte';
  import SyncBadge from './lib/ui/SyncBadge.svelte';
  import Toasts from './lib/ui/Toasts.svelte';
  import Capture from './lib/ui/Capture.svelte';
  import Palette from './lib/ui/Palette.svelte';
  import RecordDialog from './lib/ui/RecordDialog.svelte';
  import Writing from './lib/ui/Writing.svelte';
  import Study from './lib/ui/Study.svelte';
  import People from './lib/ui/People.svelte';
  import Kitchen from './lib/ui/Kitchen.svelte';
  import Dressing from './lib/ui/Dressing.svelte';
  import Home from './lib/ui/Home.svelte';
  import Garden from './lib/ui/Garden.svelte';
  import Library from './lib/ui/Library.svelte';
  import Planner from './lib/ui/Planner.svelte';
  import Stars from './lib/ui/Stars.svelte';
  import Focus from './lib/ui/Focus.svelte';
  import { focus } from './lib/ui/focusState.svelte';

  const ROUTES = ['today', 'planner', 'inbox', 'writing', 'study', 'people', 'garden', 'library', 'kitchen', 'dressing', 'home', 'stars', 'settings'] as const;
  const parse = () => {
    const h = location.hash.slice(1);
    const [base = '', ...rest] = h.split('/');
    return { route: (ROUTES as readonly string[]).includes(base) ? base : 'today', sub: rest.join('/') };
  };
  let nav = $state(parse());
  const route = $derived(nav.route);
  $effect(() => {
    const f = () => (nav = parse());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  });
  function keys(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); app.paletteOpen = true; }
  }
  const NAV: [string, string][] = [['today', 'Today'], ['planner', 'Planner'], ['writing', 'Writing'], ['study', 'Study'], ['people', 'People'], ['garden', 'Garden'], ['library', 'Library'], ['kitchen', 'Kitchen'], ['dressing', 'Dressing'], ['home', 'Home'], ['stars', 'Stars'], ['inbox', 'Inbox'], ['settings', 'Settings']];
  // pick up a focus that a closed page left behind, once the records are loaded
  let resumed = false;
  $effect(() => { if (app.phase === 'ready' && !resumed) { resumed = true; focus.resume(); } });
  const unsaved = $derived(app.dirtyCount > 0 || app.saving);
  function leaving(e: BeforeUnloadEvent) { if (app.store && app.store.saving) e.preventDefault(); }
</script>

<svelte:window onkeydown={keys} onbeforeunload={leaving} />

{#if app.phase === 'loading'}
  <p class="load" role="status">Opening…</p>
{:else if app.phase === 'error'}
  <main class="shell"><div class="card"><h1>Something went wrong</h1><p>{app.fatal}</p><p class="muted">Your data has not been touched. Try reloading the page.</p></div></main>
{:else if app.phase === 'signin'}
  <SignIn />
{:else}
  <a class="skip" href="#main-content" onclick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus(); }}>Skip to content</a>
  <header class="bar">
    <a class="brand" href="#today">Inès</a>
    <nav aria-label="Main">
      {#each NAV as [id, name]}
        <a href={`#${id}`} aria-current={route === id ? 'page' : undefined}>{name}</a>
      {/each}
    </nav>
    <div class="right">
      <button class="find" onclick={() => (app.paletteOpen = true)} aria-label="Search and commands (Ctrl or Cmd + K)">
        <span>Search</span><kbd>Ctrl K</kbd>
      </button>
      <SyncBadge />
    </div>
  </header>
  <main id="main-content" class="shell" tabindex="-1">
    {#if route === 'inbox'}<Inbox />{:else if route === 'settings'}<Settings sub={nav.sub} />{:else if route === 'writing'}<Writing sub={nav.sub} />{:else if route === 'study'}<Study sub={nav.sub} />{:else if route === 'people'}<People sub={nav.sub} />{:else if route === 'garden'}<Garden sub={nav.sub} />{:else if route === 'library'}<Library sub={nav.sub} />{:else if route === 'kitchen'}<Kitchen sub={nav.sub} />{:else if route === 'dressing'}<Dressing sub={nav.sub} />{:else if route === 'home'}<Home sub={nav.sub} />{:else if route === 'stars'}<Stars sub={nav.sub} />{:else if route === 'planner'}<Planner sub={nav.sub} />{:else}<Today />{/if}
  </main>
  <button class="fab btn primary" onclick={() => (app.captureOpen = true)}>Capture</button>
  <Capture />
  <Palette />
  <RecordDialog />
  <Focus />
{/if}
<Toasts />

<style>
  .load { padding: 2rem; color: var(--muted); }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1.4rem; padding: 0.7rem clamp(1rem, 4vw, 2.5rem); border-bottom: 1px solid var(--line); }
  .brand { font-family: var(--display); font-style: italic; font-size: 2.1rem; text-decoration: none; color: var(--ink); line-height: 1; }
  nav { display: flex; gap: 0.3rem; flex-wrap: wrap; }
  nav a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 0.9rem; border-radius: 999px; text-decoration: none; color: var(--ink); }
  nav a[aria-current='page'] { background: var(--soft); outline: 1px solid var(--line); }
  .right { margin-left: auto; display: flex; gap: 0.5rem; align-items: center; }
  .find { min-height: 44px; display: inline-flex; gap: 0.7rem; align-items: center; padding: 0 0.9rem; border-radius: 999px; border: 1px solid var(--line); background: transparent; color: var(--muted); }
  kbd { font: inherit; font-size: 0.78rem; border: 1px solid var(--line); border-radius: 6px; padding: 0 0.35rem; }
  .brand { min-height: 44px; display: inline-flex; align-items: center; }
  @media (max-width: 640px) {
    .bar { gap: 0.2rem 0.6rem; padding: 0.4rem 1rem; }
    kbd { display: none; }
    .find { padding: 0 0.8rem; }
    /* thirteen places do not fit one row at phone width: two even rows of seven, nothing scrolls or squeezes */
    nav { order: 3; width: 100%; display: grid; grid-template-columns: repeat(7, 1fr); gap: 0.1rem 0.1rem; }
    nav a { padding: 0 0.05rem; font-size: clamp(0.66rem, 3.1vw, 0.95rem); min-width: 0; justify-content: center; text-align: center; }
    .shell { padding-top: 1rem; }
  }
  .shell { max-width: 76rem; margin: 0 auto; padding: 1.6rem clamp(1rem, 4vw, 2.5rem) 7rem; outline: none; }
  .fab { position: fixed; right: max(1rem, env(safe-area-inset-right)); bottom: calc(1rem + env(safe-area-inset-bottom)); box-shadow: 0 8px 28px rgba(0, 0, 0, 0.4); z-index: 40; min-height: 52px; padding: 0 1.5rem; }
</style>

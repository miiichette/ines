<script lang="ts">
  import { app } from '../app.svelte';
  import { currentIntentions, letterGroups, lookBack, monthOf, shiftMonth, MOOD_LABEL, pageOfDay, type BackData, type Mood, type Span } from '../core/garden';
  import { dayLong } from '../core/planner';
  import GardenPage from './GardenPage.svelte';
  import GardenGood from './GardenGood.svelte';
  import GardenSeeds from './GardenSeeds.svelte';
  import GardenLetters from './GardenLetters.svelte';
  import GardenClose from './GardenClose.svelte';
  import GardenBack from './GardenBack.svelte';

  let { sub = '' }: { sub?: string } = $props();
  const parts = $derived(sub.split('/'));
  const view = $derived(parts[0] ?? '');
  const pageDay = $derived(/^\d{4}-\d{2}-\d{2}$/.test(parts[1] ?? '') ? parts[1]! : app.todayIso);

  type Rec = { id: string; created_at: string; data: Record<string, any> };
  const pages = $derived.by(() => { app.tick; return app.store.list('journal') as Rec[]; });
  const goods = $derived.by(() => { app.tick; return app.store.list('goodthing') as Rec[]; });
  const intentions = $derived.by(() => { app.tick; return app.store.list('intention') as Rec[]; });
  // a month page is "ready" when the month that just ended has something in it
  const backReady = $derived.by(() => {
    app.tick;
    const d: BackData = { goods: app.store.list('goodthing') as any, intentions: app.store.list('intention') as any, seeds: app.store.list('seed') as any, pages: app.store.list('journal') as any };
    return !lookBack(shiftMonth(monthOf(app.todayIso), -1), app.todayIso, d).empty;
  });
  const letterInfo = $derived.by(() => { app.tick; const g = letterGroups(app.store.list('letter') as any, app.todayIso); return { ready: g.ready.length, sealed: g.sealed.length }; });
  const closedToday = $derived.by(() => { app.tick; return (app.store.list('closing') as Rec[]).some((c) => c.data.day === app.todayIso); });
  const seedCount = $derived.by(() => { app.tick; return (app.store.list('seed') as Rec[]).filter((s) => s.data.stage !== 'resting').length; });

  const today = $derived(pageOfDay(pages as any, app.todayIso) as Rec | null);
  const wroteToday = $derived(!!today && (today.data.text.trim() !== '' || !!today.data.mood));
  const goodToday = $derived(goods.filter((g) => g.data.day === app.todayIso).length);
  const cur = $derived(currentIntentions(intentions as any, app.todayIso) as Record<Span, Rec | null>);
  const curLine = $derived(cur.day ?? cur.week ?? cur.season);

  // earlier pages: dates only, newest first, so the list never shows what she wrote
  const earlier = $derived(
    [...new Map(pages.filter((p) => (p.data.text.trim() !== '' || p.data.mood) && p.data.day !== app.todayIso).sort((a, b) => (a.data.day < b.data.day ? 1 : -1)).map((p) => [p.data.day, p])).values()]
  );
  const SHOW = 60;

  const g = $derived(app.garden);
  let showAll = $state(false);
</script>

{#if view === 'page'}
  {#key pageDay}<GardenPage day={pageDay} />{/key}
{:else if view === 'good'}
  <GardenGood />
{:else if view === 'seeds'}
  <GardenSeeds />
{:else if view === 'letters'}
  <GardenLetters />
{:else if view === 'close'}
  <GardenClose />
{:else if view === 'back'}
  <GardenBack month={parts[1] ?? ''} />
{:else}
  <header class="head">
    <p class="eyebrow">Garden</p>
    <h1>The Private Garden</h1>
    <p class="muted lead">Quiet by default. A lit bed has something waiting for you, never something you are behind on. Nothing here counts days or streaks.</p>
  </header>

  <div class="beds">
    <a class="bed" class:lit={!wroteToday} href="#garden/page">
      <h2>Today’s page</h2>
      <span class="st">{wroteToday ? 'Written today' : 'Open · nothing written yet today'}</span>
      <span class="muted small">A page for whatever you want to put down. Skipping it costs nothing.</span>
    </a>
    <a class="bed" href="#garden/good">
      <h2>Good things</h2>
      <span class="st">{goodToday ? `${goodToday} today` : 'Quiet'}</span>
      <span class="muted small">One to three small lines, as small as you like.</span>
    </a>
    <a class="bed" href="#garden/good">
      <h2>Intentions</h2>
      <span class="st">{curLine ? `Quiet · “${curLine.data.text.length > 40 ? curLine.data.text.slice(0, 39) + '…' : curLine.data.text}”` : 'Quiet · none set'}</span>
      <span class="muted small">A few words for the day, the week or the season.</span>
    </a>
    <a class="bed" href="#garden/seeds">
      <h2>Seeds</h2>
      <span class="st">{seedCount ? `Quiet · ${seedCount} ${seedCount === 1 ? 'seed' : 'seeds'}` : 'Quiet'}</span>
      <span class="muted small">Things you want in your life. Rest as long as you like.</span>
    </a>
    <a class="bed" class:lit={letterInfo.ready > 0} href="#garden/letters">
      <h2>Letters</h2>
      <span class="st">{letterInfo.ready ? (letterInfo.ready === 1 ? 'One is ready to open' : `${letterInfo.ready} are ready to open`) : letterInfo.sealed ? `Quiet · ${letterInfo.sealed} sealed` : 'Quiet'}</span>
      <span class="muted small">To your future self, sealed until a day you choose.</span>
    </a>
    <a class="bed" href="#garden/close">
      <h2>Closing the day</h2>
      <span class="st">{closedToday ? 'Closed for today' : 'Optional · any evening'}</span>
      <span class="muted small">Three small things at the end of a day. Take one, all or none.</span>
    </a>
    <a class="bed" href="#garden/back">
      <h2>Looking back</h2>
      <span class="st">{backReady ? 'A month page is ready' : 'Quiet'}</span>
      <span class="muted small">Your own words from a month, side by side. No scores.</span>
    </a>
  </div>

  <details class="card list" data-testid="earlier-pages">
    <summary>{earlier.length ? `Earlier pages (${earlier.length})` : 'Earlier pages'}</summary>
    {#if !earlier.length}
      <p class="muted">Nothing yet. Pages you write show up here by date. They are never listed with their words.</p>
    {:else}
      <ul>
        {#each (showAll ? earlier : earlier.slice(0, SHOW)) as p (p.id)}
          <li><a href={`#garden/page/${p.data.day}`}>{dayLong(p.data.day)} {p.data.day.slice(0, 4)}</a>{#if p.data.mood}<span class="muted small">{MOOD_LABEL[p.data.mood as Mood]}</span>{/if}</li>
        {/each}
      </ul>
      {#if earlier.length > SHOW && !showAll}<button class="linkbtn" onclick={() => (showAll = true)}>Show all {earlier.length}</button>{/if}
    {/if}
  </details>

  <details class="card list" data-testid="garden-settings">
    <summary>Garden settings</summary>
    <p class="muted small">Everything here starts off. These choices are kept on all your devices.</p>
    <label class="sw"><input type="checkbox" checked={g.search} onchange={(e) => app.setGarden({ search: e.currentTarget.checked })} /> Allow the Garden in search (Ctrl/Cmd+K). Otherwise only pages you take off “Keep this page out of search” appear.</label>
    <label class="sw"><input type="checkbox" checked={g.todayIntention} onchange={(e) => app.setGarden({ todayIntention: e.currentTarget.checked })} /> Show my current intention on Today</label>
    <label class="sw"><input type="checkbox" checked={g.todayGood} onchange={(e) => app.setGarden({ todayGood: e.currentTarget.checked })} /> Show my latest good thing on Today (not in Recovery)</label>
    <label class="sw"><input type="checkbox" checked={g.todayLetter} onchange={(e) => app.setGarden({ todayLetter: e.currentTarget.checked })} /> A quiet line on Today when a letter is ready to open (not in Recovery)</label>
    <label class="sw"><input type="checkbox" checked={g.closing} onchange={(e) => app.setGarden({ closing: e.currentTarget.checked })} /> A quiet link on Today from 18:00 to close the day (not in Recovery)</label>
    <label class="sw"><input type="checkbox" checked={g.yearAgo} onchange={(e) => app.setGarden({ yearAgo: e.currentTarget.checked })} /> “A year ago today” on Today’s page (good things only, and a link if you wrote a page)</label>
  </details>

  <section class="card priv" aria-labelledby="gp-h">
    <h2 id="gp-h">Privacy, said plainly</h2>
    <ul>
      <li>Everything lives in your own private database, like the rest of Inès. It is protected by your sign-in, but it is <strong>not</strong> end-to-end encrypted, so anyone who could open your database could read it.</li>
      <li>Journal pages stay <strong>out of search by default</strong>. You can allow a page, or everything, above.</li>
      <li>Nothing is sent to any AI service or anywhere else.</li>
      <li>A backup file contains your journal, so treat it like a diary. Deleted pages stay in the recycle bin until you empty it.</li>
    </ul>
  </section>
{/if}

<style>
  .head { margin-bottom: 1.2rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .lead { max-width: 40rem; }
  .beds { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 0.9rem; margin: 1rem 0 0.6rem; }
  .bed { display: grid; gap: 0.35rem; align-content: start; padding: 1rem 1.1rem; border-radius: 1.4rem; border: 1px solid var(--line); background: var(--surface); text-decoration: none; color: var(--ink); min-height: 8.5rem; overflow-wrap: anywhere; }
  .bed:hover { border-color: var(--accent); }
  .bed.lit { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset; }
  .bed h2 { font-size: 1.6rem; margin: 0; }
  .st { font-size: 0.85rem; font-weight: 600; color: var(--muted); }
  .bed.lit .st { color: var(--link); }
  .list { margin: 1rem 0; }
  .list.card { padding-top: 0.3rem; padding-bottom: 0.3rem; }
  .list summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-weight: 600; }
  .list summary::-webkit-details-marker { display: none; }
  .list summary::before { content: ''; flex: none; width: 0.5rem; height: 0.5rem; margin-right: 0.75rem; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(-45deg); transition: transform 0.15s; }
  .list[open] > summary::before { transform: rotate(45deg); }
  @media (prefers-reduced-motion: reduce) { .list summary::before { transition: none; } }
  .list ul { list-style: none; padding: 0; margin: 0.4rem 0; }
  .list li { display: flex; justify-content: space-between; gap: 1rem; align-items: center; min-height: 44px; border-bottom: 1px solid var(--line); }
  .list li a { min-height: 44px; display: inline-flex; align-items: center; }
  .sw { display: flex; gap: 0.7rem; align-items: flex-start; min-height: 44px; padding: 0.4rem 0; cursor: pointer; }
  .sw input { width: 1.25rem; height: 1.25rem; margin-top: 0.15rem; flex: none; accent-color: var(--accent); }
  .priv { margin-top: 1.4rem; }
  .priv h2 { font-size: 1.5rem; margin: 0 0 0.4rem; }
  .priv li { margin: 0.3rem 0; }
  .small { font-size: 0.9rem; }
</style>

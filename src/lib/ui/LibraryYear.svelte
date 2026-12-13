<script lang="ts">
  import { app } from '../app.svelte';
  import { byline, kindLabel, kindOf, kindPlural, yearSummary, yearsWithFinished, type MediaRec } from '../core/library';
  import LibraryCover from './LibraryCover.svelte';

  let { year = '' }: { year?: string } = $props();
  type Rec = MediaRec & { data: Record<string, any> };
  const media = $derived.by(() => { app.tick; return app.store.list('media') as unknown as Rec[]; });
  const thisYear = $derived(Number(app.todayIso.slice(0, 4)));
  const years = $derived.by(() => { const ys = yearsWithFinished(media); return ys.includes(thisYear) ? ys : [thisYear, ...ys]; });
  const y = $derived(/^\d{4}$/.test(year) ? Number(year) : thisYear);
  const s = $derived(yearSummary(media, y));
  const dateFr = (iso?: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
  const stars = (n: number | null | undefined) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');
</script>

<p class="back"><a href="#library">← Library</a></p>
<h1>{y}</h1>

<nav class="years" aria-label="Years">
  {#each years as yy (yy)}
    <a class="pill" aria-current={yy === y ? 'page' : undefined} href={`#library/year/${yy}`}>{yy}</a>
  {/each}
</nav>

{#if s.total === 0}
  <p class="muted">Nothing finished in {y}.</p>
{:else}
  <section class="card" aria-labelledby="ly-h">
    <h2 id="ly-h">{s.total} finished</h2>
    <ul class="kinds">
      {#each s.byKind as k (k.kind)}<li><b>{k.count}</b> {k.count === 1 ? kindLabel(k.kind).toLowerCase() : kindPlural(k.kind).toLowerCase()}</li>{/each}
    </ul>
  </section>

  {#if s.favourites.length}
    <section class="card" aria-labelledby="ly-f">
      <h2 id="ly-f">Favourites</h2>
      <ul class="rows">
        {#each s.favourites as m (m.id)}
          <li><a href={`#library/item/${m.id}`}><span class="mini"><LibraryCover data={m.data} variant="mini" /></span><span class="mt"><b>{m.data.title}</b><span class="muted small">{[kindLabel(kindOf(m)), byline(m)].filter(Boolean).join(' · ')}</span></span></a></li>
        {/each}
      </ul>
    </section>
  {/if}

  <section class="card" aria-labelledby="ly-a">
    <h2 id="ly-a">Everything, newest first</h2>
    <ul class="rows">
      {#each s.finished as m (m.id)}
        <li>
          <a href={`#library/item/${m.id}`}>
            <span class="mini"><LibraryCover data={m.data} variant="mini" /></span>
            <span class="mt"><b>{m.data.title}</b><span class="muted small">{[kindLabel(kindOf(m)), byline(m), dateFr(m.data.finished), stars(m.data.rating)].filter(Boolean).join(' · ')}</span></span>
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .back { margin: 0 0 0.8rem; }
  .back a { display: inline-flex; align-items: center; min-height: 44px; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0 1rem; }
  .years { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1rem; }
  .years a { display: inline-flex; align-items: center; text-decoration: none; color: inherit; }
  .years a[aria-current='page'] { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
  .card { display: grid; gap: 0.6rem; margin-bottom: 1rem; min-width: 0; }
  .card h2 { font-size: 1.3rem; margin: 0; }
  .kinds { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.4rem 1.4rem; }
  .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; }
  .rows a { display: flex; gap: 0.7rem; align-items: center; min-height: 44px; padding: 0.3rem 0.2rem; color: inherit; text-decoration: none; border-bottom: 1px solid var(--line); }
  .rows a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; border-radius: 0.3rem; }
  .mini { flex: none; display: block; width: 2.4rem; aspect-ratio: 2 / 3; }
  .mt { display: grid; min-width: 0; }
  .mt b { overflow-wrap: anywhere; }
  .small { font-size: 0.9rem; }
</style>

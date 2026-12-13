<script lang="ts">
  import { byline, coverColours, groupByKind, hueOf, kindLabel, kindOf, kindPlural, progressText, statusLabel, statusOf, type MediaRec, type SortKey, type View } from '../core/library';
  import LibraryCover from './LibraryCover.svelte';

  let { items, view, sort, onsort, highlight = '' }: { items: MediaRec[]; view: View; sort: SortKey; onsort: (k: SortKey) => void; highlight?: string } = $props();

  const groups = $derived(groupByKind(items));
  const stars = (n: number | null | undefined) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');
  const name = (m: MediaRec) => `${m.data.title}${m.data.creator?.trim() ? `, ${m.data.creator.trim()}` : ''}`;
  const href = (m: MediaRec) => `#library/item/${m.id}`;
  const spineHeight = (t: string) => 9.5 + (hueOf(t) % 5) * 0.6;
  const dateFr = (iso?: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
</script>

{#if view !== 'table'}
  {#each groups as g, i (g.kind)}
    <section class="group" aria-labelledby={`shelf-h-${i}`}>
      <h2 class="gh" id={`shelf-h-${i}`}>{kindPlural(g.kind)} <span class="n">{g.items.length}</span></h2>
      {#if view === 'shelf'}
        <ul class="grid shelf" aria-label={`${kindPlural(g.kind)}, bookshelf`}>
          {#each g.items as m (m.id)}
            <li class="slot" class:new={highlight === m.id}><a class="bk" href={href(m)} aria-label={name(m)}><LibraryCover data={m.data} /></a></li>
          {/each}
        </ul>
      {:else if view === 'spines'}
        <ul class="spines" aria-label={`${kindPlural(g.kind)}, spines`}>
          {#each g.items as m (m.id)}
            {@const c = coverColours(m.data.title)}
            <li class="slot sp" class:new={highlight === m.id}>
              <a class="spine" href={href(m)} aria-label={name(m)} style="--bg:{c.bg}; --ink:{c.ink}; --edge:{c.edge}; height:{spineHeight(m.data.title)}rem"><span class="st">{m.data.title}</span></a>
            </li>
          {/each}
        </ul>
      {:else if view === 'gallery'}
        <ul class="grid gallery" aria-label={`${kindPlural(g.kind)}, covers`}>
          {#each g.items as m (m.id)}
            <li class="card-li" class:new={highlight === m.id}>
              <a class="gc" href={href(m)} aria-label={name(m)}>
                <span class="art"><LibraryCover data={m.data} /></span>
                <b class="gt">{m.data.title}</b>
                {#if byline(m)}<span class="muted small gb">{byline(m)}</span>{/if}
                <span class="muted small gb">{statusLabel(kindOf(m), statusOf(m))}{m.data.rating ? ` · ${stars(m.data.rating)}` : ''}</span>
              </a>
            </li>
          {/each}
        </ul>
      {:else if view === 'tapes'}
        <ul class="grid tapes" aria-label={`${kindPlural(g.kind)}, tapes`}>
          {#each g.items as m (m.id)}
            <li class="slot" class:new={highlight === m.id}><a class="tp" href={href(m)} aria-label={name(m)}><LibraryCover data={m.data} variant="tape" /></a></li>
          {/each}
        </ul>
      {:else if view === 'posters'}
        <ul class="grid posters" aria-label={`${kindPlural(g.kind)}, posters`}>
          {#each g.items as m (m.id)}
            <li class="po" class:new={highlight === m.id}><a class="pw" href={href(m)} aria-label={name(m)}><LibraryCover data={m.data} variant="poster" /></a></li>
          {/each}
        </ul>
      {:else}
        <ul class="rows" aria-label={`${kindPlural(g.kind)}, list`}>
          {#each g.items as m (m.id)}
            <li class="row" class:new={highlight === m.id}>
              <a class="rl" href={href(m)}>
                <span class="mini"><LibraryCover data={m.data} variant="mini" /></span>
                <span class="rt"><b>{m.data.title}</b>{#if byline(m)}<span class="muted small">{byline(m)}</span>{/if}</span>
                <span class="muted small rs">{statusLabel(kindOf(m), statusOf(m))}{progressText(m) && statusOf(m) === 'doing' ? ` · ${progressText(m)}` : ''}{m.data.rating ? ` · ${stars(m.data.rating)}` : ''}</span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/each}
{:else}
  <table class="tbl">
    <caption class="sr">Everything in the Library</caption>
    <thead>
      <tr>
        <th scope="col" aria-sort={sort === 'title' ? 'ascending' : 'none'}><button class="linkbtn" onclick={() => onsort('title')}>Title</button></th>
        <th scope="col" class="opt">Kind</th>
        <th scope="col" class="opt" aria-sort={sort === 'creator' ? 'ascending' : 'none'}><button class="linkbtn" onclick={() => onsort('creator')}>Creator</button></th>
        <th scope="col" class="opt" aria-sort={sort === 'year' ? 'descending' : 'none'}><button class="linkbtn" onclick={() => onsort('year')}>Year</button></th>
        <th scope="col">Status</th>
        <th scope="col" aria-sort={sort === 'rating' ? 'descending' : 'none'}><button class="linkbtn" onclick={() => onsort('rating')}>Rating</button></th>
        <th scope="col" class="opt" aria-sort={sort === 'finished' ? 'descending' : 'none'}><button class="linkbtn" onclick={() => onsort('finished')}>Finished</button></th>
      </tr>
    </thead>
    <tbody>
      {#each items as m (m.id)}
        <tr class:new={highlight === m.id}>
          <th scope="row"><a href={href(m)}>{m.data.title}</a><span class="tk muted">{kindLabel(kindOf(m))}</span></th>
          <td class="opt">{kindLabel(kindOf(m))}</td>
          <td class="opt">{m.data.creator ?? ''}</td>
          <td class="opt">{m.data.year ?? ''}</td>
          <td class="nw">{statusLabel(kindOf(m), statusOf(m))}</td>
          <td class="nw" aria-label={m.data.rating ? `${m.data.rating} of 5` : 'No rating'}>{stars(m.data.rating)}</td>
          <td class="opt">{dateFr(m.data.finished)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{/if}

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  a { color: inherit; text-decoration: none; }
  a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; border-radius: 0.3rem; }
  .new { outline: 2px solid var(--accent); outline-offset: 3px; border-radius: 0.4rem; }
  .group + .group { margin-top: 1.6rem; }
  .gh { font-size: 1.3rem; margin: 0 0 0.7rem; display: flex; align-items: baseline; gap: 0.5rem; }
  .gh .n { font-family: var(--body); font-size: 0.95rem; font-weight: 500; color: var(--muted); font-variant-numeric: tabular-nums; }
  .tk { display: none; font-weight: 400; font-size: 0.85rem; }
  .grid { display: grid; }
  /* a shelf: the books stand on a plank that runs along the whole row */
  .shelf { grid-template-columns: repeat(auto-fill, minmax(6.4rem, 1fr)); column-gap: 0; row-gap: 1.1rem; }
  .shelf .slot, .tapes .slot { padding: 0.5rem 0.45rem 0; border-bottom: 0.6rem solid var(--plank, color-mix(in srgb, var(--accent) 50%, #3a2a1c)); box-shadow: 0 0.35rem 0.4rem -0.3rem rgb(0 0 0 / 0.35); }
  .bk { display: block; width: 100%; aspect-ratio: 2 / 3; min-width: 0; }
  .tapes { grid-template-columns: repeat(auto-fill, minmax(6.4rem, 1fr)); column-gap: 0; row-gap: 1.1rem; }
  .tp { display: block; width: 100%; aspect-ratio: 0.55; min-width: 0; }
  .spines { display: flex; flex-wrap: wrap; align-items: flex-end; row-gap: 1rem; }
  .spines .slot { padding: 0 0.12rem; border-bottom: 0.6rem solid var(--plank, color-mix(in srgb, var(--accent) 50%, #3a2a1c)); box-shadow: 0 0.35rem 0.4rem -0.3rem rgb(0 0 0 / 0.35); display: flex; align-items: flex-end; }
  .spine { display: flex; align-items: center; justify-content: center; width: 2.9rem; min-width: 44px; box-sizing: border-box; padding: 0.7rem 0; background: var(--bg); color: var(--ink); border-radius: 0.2rem 0.2rem 0 0; box-shadow: inset 0.15rem 0 0 var(--edge), inset -0.15rem 0 0 var(--edge); }
  .st { writing-mode: vertical-rl; font-family: var(--display); font-size: 0.95rem; max-height: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gallery { grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 1.2rem 1rem; }
  .gc { display: grid; gap: 0.2rem; align-content: start; min-width: 0; }
  .card-li, .slot, .po { min-width: 0; }
  .art { display: block; width: 100%; aspect-ratio: 2 / 3; margin-bottom: 0.3rem; overflow: hidden; }
  .gt { overflow-wrap: anywhere; }
  .gb { overflow-wrap: anywhere; }
  .posters { grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: 1.2rem 1rem; }
  .pw { display: block; width: 100%; aspect-ratio: 2 / 3; min-width: 0; }
  .rows { display: grid; gap: 0.2rem; }
  .rl { display: grid; grid-template-columns: 2.6rem minmax(0, 1fr) auto; gap: 0.2rem 0.8rem; align-items: center; min-height: 44px; padding: 0.35rem 0.4rem; border-bottom: 1px solid var(--line); }
  .mini { display: block; width: 2.6rem; aspect-ratio: 2 / 3; font-size: 0.4rem; }
  .rt { display: grid; min-width: 0; }
  .rt b { overflow-wrap: anywhere; }
  .rs { text-align: right; }
  @media (max-width: 640px) { .rl { grid-template-columns: 2.6rem minmax(0, 1fr); } .rs { grid-column: 2; text-align: left; } }
  .tbl { width: 100%; border-collapse: collapse; }
  .tbl th, .tbl td { text-align: left; padding: 0.55rem 0.6rem; border-bottom: 1px solid var(--line); vertical-align: top; overflow-wrap: anywhere; }
  .tbl thead th { font-weight: 600; font-size: 0.9rem; }
  .tbl tbody th { font-weight: 600; }
  .tbl tbody th a { text-decoration: underline; text-underline-offset: 0.2em; }
  .tbl .nw { white-space: nowrap; }
  @media (max-width: 640px) { .tbl .opt { display: none; } .tbl .tk { display: block; } .tbl th, .tbl td { padding: 0.55rem 0.35rem; } .tbl td.nw { font-size: 0.9rem; } }
  @media (min-width: 641px) { .shelf, .tapes { grid-template-columns: repeat(auto-fill, minmax(7.6rem, 1fr)); } }
  @media (prefers-reduced-motion: no-preference) { .new { transition: outline-color 0.4s; } }
</style>

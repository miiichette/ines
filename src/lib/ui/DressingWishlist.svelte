<script lang="ts">
  import { app } from '../app.svelte';
  import { euros, similarOwned, statusOf, wishTotal, type ProductLike } from '../core/beauty';
  import { safeUrl } from '../core/writing';
  import DressingTabs from './DressingTabs.svelte';
  import ProductAdd from './ProductAdd.svelte';

  let { adding = false }: { adding?: boolean } = $props();
  type Row<T> = { id: string; created_at?: string; data: T & Record<string, any> };
  const all = $derived.by(() => { app.tick; return app.store.list('product') as unknown as Row<ProductLike>[]; });
  const wishes = $derived(all.filter((p) => statusOf(p.data) === 'wish'));
  const sum = $derived(wishTotal(all));
  function gotIt(p: Row<ProductLike>) {
    try { app.store.update(p.id, { status: 'owned' }, 'Got it'); app.toast(`${p.data.name} is on the shelf`, true); } catch { /* gone */ }
  }
</script>

<header class="head">
  <h1>Dressing Room</h1>
  <button class="btn primary" onclick={() => (location.hash = 'dressing/wishlist/add')}>Add a wish</button>
</header>
<DressingTabs current="wishlist" />

{#if wishes.length === 0}
  <p class="muted empty">Nothing on the wishlist.</p>
{:else}
  <ul class="rows" data-testid="wishlist">
    {#each wishes as p (p.id)}
      {@const have = similarOwned(p.data, all)}
      {@const link = safeUrl(String(p.data.link ?? ''))}
      <li>
        <div class="main">
          <a class="nm" href={`#dressing/product/${p.id}`}>{p.data.name}</a>
          <p class="muted small">{[p.data.brand, p.data.type, typeof p.data.price === 'number' ? euros(p.data.price) : ''].filter(Boolean).join(' · ')}</p>
          {#if have.length}
            <p class="have small" data-testid="already-own">You already have: {#each have as h, i (h.id)}{i ? ', ' : ''}<a href={`#dressing/product/${h.id}`}>{h.data.name}</a>{/each}</p>
          {/if}
        </div>
        <div class="acts">
          {#if link}<a class="btn sm" href={link} target="_blank" rel="noopener noreferrer" aria-label={`Open the link for ${p.data.name}`}>Link</a>{/if}
          <button class="btn sm" aria-label={`I got ${p.data.name}`} onclick={() => gotIt(p)}>Got it</button>
        </div>
      </li>
    {/each}
  </ul>
  {#if sum.priced}<p class="muted total" role="status">{euros(sum.total)}{sum.priced < sum.count ? `, ${sum.priced} of ${sum.count} have a price` : ''}</p>{/if}
{/if}

<ProductAdd open={adding} status="wish" back="dressing/wishlist" />

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .rows { list-style: none; margin: 0; padding: 0; display: grid; min-width: 0; }
  .rows li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.6rem 1rem; align-items: center; padding: 0.4rem 0; border-bottom: 1px solid var(--line); }
  .main { min-width: 0; }
  .main p { margin: 0; overflow-wrap: anywhere; }
  .nm { display: inline-flex; align-items: center; min-height: 44px; overflow-wrap: anywhere; font-weight: 600; }
  .have { color: var(--ink); }
  .acts { display: inline-flex; flex-wrap: wrap; gap: 0.5rem; justify-content: flex-end; }
  .small { font-size: 0.9rem; }
  .total { margin: 0.8rem 0 0; font-variant-numeric: tabular-nums; }
  @media (max-width: 480px) { .rows li { grid-template-columns: minmax(0, 1fr); } .acts { justify-content: flex-start; } }
</style>

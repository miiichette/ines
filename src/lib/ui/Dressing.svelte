<script lang="ts">
  import DressingRoutines from './DressingRoutines.svelte';
  import DressingShelf from './DressingShelf.svelte';
  import DressingWishlist from './DressingWishlist.svelte';
  import DressingLooks from './DressingLooks.svelte';
  import ProductPage from './ProductPage.svelte';
  import RoutinePage from './RoutinePage.svelte';
  import LookPage from './LookPage.svelte';

  let { sub = '' }: { sub?: string } = $props();
  const parts = $derived(sub.split('/'));
  const where = $derived(parts[0] ?? '');
</script>

{#if where === 'shelf'}
  <DressingShelf adding={parts[1] === 'add'} />
{:else if where === 'wishlist'}
  <DressingWishlist adding={parts[1] === 'add'} />
{:else if where === 'looks'}
  <DressingLooks adding={parts[1] === 'add'} />
{:else if where === 'product' && parts[1]}
  {#key parts[1]}<ProductPage id={parts[1]} editing={parts[2] === 'edit'} />{/key}
{:else if where === 'routine' && parts[1]}
  {#key parts[1]}<RoutinePage id={parts[1]} />{/key}
{:else if where === 'look' && parts[1]}
  {#key parts[1]}<LookPage id={parts[1]} editing={parts[2] === 'edit'} />{/key}
{:else}
  <DressingRoutines adding={where === 'add'} />
{/if}

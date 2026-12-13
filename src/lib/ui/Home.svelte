<script lang="ts">
  import HomeRooms from './HomeRooms.svelte';
  import SpacePage from './SpacePage.svelte';
  import HomeProjects from './HomeProjects.svelte';
  import ProjectPage from './ProjectPage.svelte';
  import HomeThings from './HomeThings.svelte';
  import ItemPage from './ItemPage.svelte';
  import HomeBoards from './HomeBoards.svelte';
  import ImagePage from './ImagePage.svelte';
  import HomeCare from './HomeCare.svelte';

  let { sub = '' }: { sub?: string } = $props();
  const parts = $derived(sub.split('/'));
  const where = $derived(parts[0] ?? '');
  /** home/<tab>/add/<room id>: a window to add something, with the room already chosen. */
  const adding = $derived(parts[1] === 'add');
  const preset = $derived(adding ? (parts[2] || null) : null);
</script>

{#if where === 'projects'}
  <HomeProjects {adding} {preset} />
{:else if where === 'things'}
  <HomeThings {adding} {preset} />
{:else if where === 'boards'}
  <HomeBoards {adding} {preset} />
{:else if where === 'care'}
  <HomeCare {adding} {preset} />
{:else if where === 'room' && parts[1]}
  {#key parts[1]}<SpacePage id={parts[1]} editing={parts[2] === 'edit'} />{/key}
{:else if where === 'project' && parts[1]}
  {#key parts[1]}<ProjectPage id={parts[1]} editing={parts[2] === 'edit'} />{/key}
{:else if where === 'item' && parts[1]}
  {#key parts[1]}<ItemPage id={parts[1]} editing={parts[2] === 'edit'} />{/key}
{:else if where === 'image' && parts[1]}
  {#key parts[1]}<ImagePage id={parts[1]} />{/key}
{:else}
  <HomeRooms adding={where === 'add'} />
{/if}

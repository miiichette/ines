<script lang="ts">
  import StarsReadings from './StarsReadings.svelte';
  import ReadingPage from './ReadingPage.svelte';
  import StarsDreams from './StarsDreams.svelte';
  import DreamPage from './DreamPage.svelte';
  import StarsCharts from './StarsCharts.svelte';
  import ChartPage from './ChartPage.svelte';

  let { sub = '' }: { sub?: string } = $props();
  const parts = $derived(sub.split('/'));
  const where = $derived(parts[0] ?? '');
</script>

{#if where === 'reading' && parts[1]}
  {#key parts[1]}<ReadingPage id={parts[1]} editing={parts[2] === 'edit'} />{/key}
{:else if where === 'dream' && parts[1]}
  {#key parts[1]}<DreamPage id={parts[1]} editing={parts[2] === 'edit'} />{/key}
{:else if where === 'chart' && parts[1]}
  {#key parts[1]}<ChartPage id={parts[1]} editing={parts[2] === 'edit'} />{/key}
{:else if where === 'dreams'}
  <StarsDreams adding={parts[1] === 'add'} />
{:else if where === 'charts'}
  <StarsCharts adding={parts[1] === 'add'} />
{:else}
  <StarsReadings adding={where === 'add'} />
{/if}

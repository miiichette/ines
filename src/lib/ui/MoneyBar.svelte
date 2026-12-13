<script lang="ts">
  /** One thin bar, drawn from the left edge: a share of a whole or a limit. The numbers are always written beside it. */
  let { ratio }: { ratio: number } = $props();
  const w = $derived(Math.max(0, Math.min(1, ratio)));
</script>

<span class="track" aria-hidden="true"><span class="fill" style:width={`${w * 100}%`}></span></span>

<style>
  .track { display: block; height: 0.7rem; background: var(--soft); border-radius: 0.35rem; overflow: hidden; }
  .fill { display: block; height: 100%; min-width: 2px; background: var(--accent); border-radius: 0 0.25rem 0.25rem 0; }
</style>

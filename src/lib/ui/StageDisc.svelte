<script lang="ts">
  import { STAGE_FRACTION, type Stage } from '../theme/stages';
  let { stage, size = 20 }: { stage: Stage; size?: number } = $props();
  const f = $derived(STAGE_FRACTION[stage] ?? 0);
  // A pie drawn as a thick dashed circle: the dash length is the filled share of the circumference.
  const C = 2 * Math.PI * 4;
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="color: var(--stage-{stage}); flex: none">
  <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2" />
  {#if f >= 1}
    <circle cx="12" cy="12" r="6.2" fill="currentColor" />
  {:else if f > 0}
    <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="8" stroke-dasharray={`${f * C} ${C}`} transform="rotate(-90 12 12)" />
  {/if}
</svg>

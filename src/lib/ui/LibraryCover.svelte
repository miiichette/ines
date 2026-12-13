<script lang="ts">
  import { coverColours, type MediaData } from '../core/library';

  // A cover is her own picture when she has added one, and otherwise the title set in type on a steady colour.
  let { data, variant = 'plain' }: { data: MediaData; variant?: 'plain' | 'tape' | 'poster' | 'mini' } = $props();
  const c = $derived(coverColours(data.title));
</script>

<span class="cover {variant}" style="--bg:{c.bg}; --ink:{c.ink}; --edge:{c.edge}" aria-hidden="true">
  {#if data.cover}
    <img src={data.cover} alt="" loading="lazy" decoding="async" />
  {:else if variant === 'mini'}
    <span class="t">{[...data.title.trim()][0]?.toUpperCase() ?? ''}</span>
  {:else}
    {#if variant === 'tape'}<span class="band"></span>{/if}
    <span class="t">{data.title}</span>
    {#if data.creator?.trim()}<span class="by">{data.creator}</span>{/if}
  {/if}
</span>

<style>
  .cover { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 0.35rem; box-sizing: border-box; width: 100%; height: 100%; min-width: 0; padding: 0.85rem 0.65rem 0.85rem 0.9rem; overflow: hidden; text-align: center; container-type: inline-size; background: var(--bg); color: var(--ink); border-radius: 0.25rem 0.45rem 0.45rem 0.25rem; box-shadow: inset 0.28rem 0 0 var(--edge), 0 1px 3px rgb(0 0 0 / 0.35); position: relative; }
  .cover.plain::after { content: ''; position: absolute; inset: 0.35rem 0.35rem 0.35rem 0.6rem; border: 1px solid rgb(246 239 226 / 0.35); border-radius: 0.2rem; pointer-events: none; }
  .t { font-family: var(--display); font-size: clamp(0.64rem, 13.5cqw, 1.05rem); line-height: 1.15; max-width: 100%; min-width: 0; display: -webkit-box; -webkit-line-clamp: 5; line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; position: relative; z-index: 1; }
  .by { font-size: clamp(0.58rem, 8.5cqw, 0.74rem); letter-spacing: 0.04em; opacity: 0.92; overflow: hidden; text-overflow: ellipsis; max-width: 100%; white-space: nowrap; position: relative; z-index: 1; }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .cover.tape { border-radius: 0.2rem; box-shadow: inset 0 0 0 2px var(--edge), 0 1px 3px rgb(0 0 0 / 0.4); justify-content: flex-start; padding: 0 0.5rem 0.6rem; gap: 0.5rem; }
  .cover.tape .band { align-self: stretch; height: 0.7rem; margin: 0 -0.5rem; background: var(--edge); border-bottom: 2px solid rgb(246 239 226 / 0.55); flex: none; }
  .cover.tape .t { margin-top: 0.15rem; padding: 0.3rem 0.25rem; background: #f3ead6; color: #2a1d15; border-radius: 0.1rem; font-size: clamp(0.6rem, 11cqw, 0.9rem); width: 100%; box-sizing: border-box; }
  .cover.tape .by { color: var(--ink); }
  .cover.poster { border-radius: 0.1rem; box-shadow: inset 0 0 0 0.4rem var(--bg), inset 0 0 0 0.46rem rgb(246 239 226 / 0.55), 0 2px 6px rgb(0 0 0 / 0.35); padding: 1.1rem 1rem; }
  .cover.poster .t { font-size: clamp(0.66rem, 12cqw, 1.2rem); }
  .cover.mini { padding: 0; border-radius: 0.2rem; }
  .cover.mini.plain::after, .cover.mini::after { display: none; }
  .cover.mini .t { font-size: 1.15rem; display: block; }
  .cover.mini { container-type: normal; }
</style>

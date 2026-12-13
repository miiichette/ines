<script lang="ts">
  import { isCover } from '../core/image';
  import { initials } from '../core/people';

  let { photo = null, name, big = false }: { photo?: string | null; name: string; big?: boolean } = $props();
</script>

<span class="av" class:big aria-hidden="true">
  {#if photo && isCover(photo)}<img src={photo} alt="" />{:else}<span class="in">{initials(name)}</span>{/if}
</span>

<style>
  .av { flex: none; display: grid; place-items: center; width: 3.4rem; height: 3.4rem; border-radius: 50%; overflow: hidden; background: var(--soft); border: 1px solid var(--line); color: var(--ink); }
  .av.big { width: 7rem; height: 7rem; }
  img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .in { font-family: var(--display); font-size: 1.3rem; line-height: 1; }
  .big .in { font-size: 2.4rem; }
</style>

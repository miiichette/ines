<script lang="ts">
  let { current }: { current: 'recipes' | 'week' | 'list' | 'pantry' } = $props();
  const tabs = [['recipes', 'Recipes', 'kitchen'], ['week', 'Week', 'kitchen/week'], ['list', 'Groceries', 'kitchen/list'], ['pantry', 'Pantry', 'kitchen/pantry']] as const;
</script>

<nav class="kt" aria-label="Kitchen">
  {#each tabs as [id, name, hash] (id)}
    <a href={`#${hash}`} aria-current={current === id ? 'page' : undefined}>{name}</a>
  {/each}
</nav>

<style>
  .kt { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-bottom: 1rem; }
  a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 1rem; border-radius: 999px; border: 1px solid var(--line); color: var(--ink); text-decoration: none; }
  a[aria-current='page'] { background: var(--soft); border-color: var(--accent); }
  a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
</style>

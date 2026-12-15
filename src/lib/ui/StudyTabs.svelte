<script lang="ts">
  let { current }: { current: 'cases' | 'money' | 'languages' } = $props();
</script>

<nav class="st" aria-label="The Study">
  <a href="#study" aria-current={current === 'cases' ? 'page' : undefined}>Cases</a>
  <a href="#study/money" aria-current={current === 'money' ? 'page' : undefined}>Money</a>
  <a href="#study/languages" aria-current={current === 'languages' ? 'page' : undefined}>Languages</a>
</nav>

<style>
  .st { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-bottom: 1rem; }
  a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 1rem; border-radius: 999px; border: 1px solid var(--line); color: var(--ink); text-decoration: none; }
  a[aria-current='page'] { background: var(--soft); border-color: var(--accent); }
  a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
</style>

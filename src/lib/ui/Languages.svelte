<script lang="ts">
  import { app } from '../app.svelte';
  import { LANGS, LANG_NAME, isLang, type Lang } from '../core/lang';
  import LangGrammar from './LangGrammar.svelte';
  import LangReview from './LangReview.svelte';
  import LangScripts from './LangScripts.svelte';
  import LangWords from './LangWords.svelte';

  let { sub = '' }: { sub?: string } = $props();
  /** study/languages/<ja|ko>[/review | /scripts[/<script>] | /words[/add[/<library item>]] | /grammar[/add]] */
  const parts = $derived(sub.split('/'));
  const lang = $derived<Lang>(isLang(parts[0]) ? parts[0] : app.langs.last);
  const section = $derived(parts[1] ?? '');
  const rest = $derived(parts.slice(2));
  const SECTIONS = [['', 'Review'], ['scripts', 'Scripts'], ['words', 'Words'], ['grammar', 'Grammar']] as const;
  const here = $derived(section === 'review' ? '' : section);
  const remember = (l: Lang) => { if (app.langs.last !== l) app.setLangs({ last: l }); };
</script>

<nav class="tabs lang" aria-label="Language">
  {#each LANGS as l (l)}<a href={`#study/languages/${l}`} aria-current={lang === l ? 'page' : undefined} onclick={() => remember(l)}>{LANG_NAME[l]}</a>{/each}
</nav>
<nav class="tabs sec" aria-label={`${LANG_NAME[lang]}`}>
  {#each SECTIONS as [id, name] (id)}<a href={`#study/languages/${lang}${id ? '/' + id : ''}`} aria-current={here === id ? 'page' : undefined}>{name}</a>{/each}
</nav>

{#if section === 'scripts'}
  <LangScripts {lang} script={rest[0] ?? ''} />
{:else if section === 'words'}
  <LangWords {lang} adding={rest[0] === 'add'} source={rest[1] ?? ''} />
{:else if section === 'grammar'}
  <LangGrammar {lang} adding={rest[0] === 'add'} />
{:else}
  <LangReview {lang} running={section === 'review'} />
{/if}

<style>
  .tabs { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-bottom: 0.8rem; }
  a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 1rem; border-radius: 999px; border: 1px solid var(--line); color: var(--ink); text-decoration: none; }
  a[aria-current='page'] { background: var(--soft); border-color: var(--accent); }
  a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .lang a { font-weight: 600; }
  .sec { margin-bottom: 1.2rem; }
  .sec a { border-radius: 0.5rem; }
</style>

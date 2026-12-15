<script lang="ts">
  import { app } from '../app.svelte';
  import { LANGS, LANG_NAME, findWord, type Lang, type WordRow } from '../core/lang';
  import { parseTags } from '../core/stars';
  import { backdropClose } from './dialog';

  let { open, lang, source = '' }: { open: boolean; lang: Lang; source?: string } = $props();
  const back = $derived(`study/languages/${lang}/words`);

  let dlg = $state<HTMLDialogElement | null>(null);
  let lg = $state<Lang>('ja');
  let text = $state('');
  let reading = $state('');
  let meaning = $state('');
  let example = $state('');
  let exMeaning = $state('');
  let tags = $state('');
  let from = $state('');
  let err = $state<string | null>(null);
  type M = { id: string; data: { title: string } };
  const media = $derived.by(() => { app.tick; return (app.store.list('media') as unknown as M[]).slice().sort((a, b) => a.data.title.localeCompare(b.data.title)); });

  $effect(() => {
    if (!dlg) return;
    if (open && !dlg.open) {
      lg = lang;
      const m = source ? app.store.get(source) : null;
      from = m && !m.deleted_at ? String(m.data.title) : '';
      dlg.showModal();
      setTimeout(() => document.getElementById('lw-t')?.focus(), 40);
    } else if (!open && dlg.open) dlg.close();
  });
  function onclosed() {
    err = null; text = ''; reading = ''; meaning = ''; example = ''; exMeaning = ''; tags = ''; from = '';
    if (open) location.hash = back;
  }

  function add(e: SubmitEvent) {
    e.preventDefault();
    const t = text.trim(), m = meaning.trim();
    if (!t) { err = 'Write the word first.'; return; }
    if (!m) { err = 'Write what it means first.'; return; }
    const have = app.store.list('word') as unknown as WordRow[];
    if (findWord(have, lg, t)) { err = `“${t.slice(0, 60)}” is already in your ${LANG_NAME[lg]} words.`; return; }
    let src: string | null = null;
    const f = from.trim();
    if (f) {
      const hit = media.find((x) => x.data.title.trim().toLowerCase() === f.toLowerCase());
      if (!hit) { err = 'That title is not in your Library.'; return; }
      src = hit.id;
    }
    const data: Record<string, unknown> = { lang: lg, text: t, meaning: m };
    if (reading.trim()) data.reading = reading.trim();
    if (example.trim()) data.example = example.trim();
    if (exMeaning.trim()) data.example_meaning = exMeaning.trim();
    const tg = parseTags(tags);
    if (tg.length) data.tags = tg;
    if (src) data.source = src;
    try { app.store.create('word', data, { label: 'Add word' }); } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; return; }
    app.toast(`Added “${t.slice(0, 40)}”`, true);
    err = null; text = ''; reading = ''; meaning = ''; example = ''; exMeaning = ''; tags = '';
    document.getElementById('lw-t')?.focus();
  }
</script>

<dialog bind:this={dlg} aria-labelledby="lw-h" use:backdropClose onclose={onclosed}>
  <form class="dlg" onsubmit={add}>
    <div class="dhead sticky-head"><h2 id="lw-h">Add a word</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    <div class="two">
      <div class="f"><label for="lw-l">Language</label><select id="lw-l" bind:value={lg}>{#each LANGS as l (l)}<option value={l}>{LANG_NAME[l]}</option>{/each}</select></div>
      <div class="f"><label for="lw-t">Word</label><input id="lw-t" type="text" maxlength="200" autocomplete="off" lang={lg} bind:value={text} /></div>
    </div>
    <div class="two">
      <div class="f"><label for="lw-r">Reading</label><input id="lw-r" type="text" maxlength="200" autocomplete="off" bind:value={reading} /></div>
      <div class="f"><label for="lw-m">Meaning</label><input id="lw-m" type="text" maxlength="500" autocomplete="off" bind:value={meaning} /></div>
    </div>
    <div class="f"><label for="lw-e">Example</label><textarea id="lw-e" rows="2" maxlength="500" bind:value={example}></textarea></div>
    <div class="f"><label for="lw-em">What the example means</label><input id="lw-em" type="text" maxlength="500" autocomplete="off" bind:value={exMeaning} /></div>
    <div class="two">
      <div class="f"><label for="lw-s">From the Library</label><input id="lw-s" type="text" maxlength="200" autocomplete="off" list="lw-media" bind:value={from} /><datalist id="lw-media">{#each media.slice(0, 300) as m (m.id)}<option value={m.data.title}></option>{/each}</datalist></div>
      <div class="f"><label for="lw-g">Tags, separated by commas</label><input id="lw-g" type="text" maxlength="300" autocomplete="off" bind:value={tags} /></div>
    </div>
    {#if err}<p class="err" role="alert">{err}</p>{/if}
    <div><button class="btn primary" type="submit">Add</button></div>
  </form>
</dialog>

<style>
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; min-width: 0; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.5rem; margin: 0; }
  .err { margin: 0; font-weight: 600; color: var(--link); overflow-wrap: anywhere; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 0.8rem; }
</style>

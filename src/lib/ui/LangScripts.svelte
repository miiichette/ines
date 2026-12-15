<script lang="ts">
  import { tick } from 'svelte';
  import { app } from '../app.svelte';
  import { LANG_SCRIPTS, SCRIPT_NAME, allGlyphs, drawQueue, glyphsOf, isScript, scriptInfo, type Glyph, type Lang, type ScriptGroup, type ScriptId } from '../core/lang';

  let { lang, script = '' }: { lang: Lang; script?: string } = $props();

  const scripts = $derived(LANG_SCRIPTS[lang]);
  const current = $derived<ScriptId>(isScript(script) && scripts.includes(script) ? script : scripts[0]!);
  const info = $derived(scriptInfo(current));
  type Prog = { id: string; data: { script: ScriptId; shaky: string[] } };
  const prog = $derived.by(() => { app.tick; return (app.store.list('scriptprog') as unknown as Prog[]).find((r) => r.data.script === current); });
  const shaky = $derived(new Set(prog?.data.shaky ?? []));
  const everything = $derived(allGlyphs(current));
  const shakyList = $derived(everything.filter((g) => shaky.has(g.c)));

  function mark(c: string, on: boolean) {
    const set = new Set(prog?.data.shaky ?? []);
    if (on) set.add(c); else set.delete(c);
    const list = [...set].slice(0, 600);
    if (prog) app.store.update(prog.id, { shaky: list }, null);
    else app.store.create('scriptprog', { script: current, shaky: list }, { undoable: false });
  }

  // ---- practice ----
  let pool = $state<Glyph[] | null>(null);
  let queue = $state<Glyph[]>([]);
  let idx = $state(0);
  let shown = $state(false);
  let counts = $state({ knew: 0, shaky: 0 });
  let title = $state('');
  function start(p: Glyph[], name: string) {
    if (!p.length) return;
    pool = p; title = name;
    queue = drawQueue(p, (g) => (shaky.has(g.c) ? 3 : 1), 10, Math.random);
    idx = 0; shown = false; counts = { knew: 0, shaky: 0 };
  }
  const startGroup = (g: ScriptGroup) => start(glyphsOf(g), g.title);
  async function show() { shown = true; await tick(); document.getElementById('ls-knew')?.focus(); }
  function answer(knew: boolean) {
    const g = queue[idx];
    if (!g) return;
    mark(g.c, !knew);
    counts = knew ? { ...counts, knew: counts.knew + 1 } : { ...counts, shaky: counts.shaky + 1 };
    idx += 1; shown = false;
  }
  const close = () => { pool = null; };
  const finished = $derived(pool !== null && idx >= queue.length);
  const card = $derived(pool !== null ? queue[idx] : undefined);
</script>

{#if scripts.length > 1}
  <nav class="tabs" aria-label="Scripts">
    {#each scripts as s (s)}<a href={`#study/languages/${lang}/scripts/${s}`} aria-current={current === s ? 'page' : undefined}>{SCRIPT_NAME[s]}</a>{/each}
  </nav>
{/if}

{#if pool !== null}
  <div class="top">
    <p class="muted small" aria-live="polite">{finished ? title : `${title} · ${Math.min(idx + 1, queue.length)} of ${queue.length}`}</p>
    <button class="linkbtn" onclick={close}>Stop</button>
  </div>
  {#if finished}
    <section class="card done" aria-labelledby="ls-d">
      <h2 id="ls-d">Done for now</h2>
      <p class="muted">{counts.knew} known · {counts.shaky} still shaky</p>
      <div class="row">
        <button class="btn primary" onclick={() => start(pool!, title)}>Another round</button>
        <button class="btn" onclick={close}>Back to the chart</button>
      </div>
    </section>
  {:else if card}
    <section class="card cardbox" aria-label="Card">
      <p class="front" lang={info.lang}>{card.c}</p>
      {#if !shown}
        <button class="btn primary big" onclick={show}>Show the sound</button>
      {:else}
        <p class="reading">{card.r}</p>
        <div class="grades" role="group" aria-label="How was it?">
          <button class="btn" onclick={() => answer(false)}>Shaky</button>
          <button id="ls-knew" class="btn primary" onclick={() => answer(true)}>Knew it</button>
        </div>
      {/if}
    </section>
  {/if}
{:else}
  <p class="muted small note">{info.note}</p>
  <div class="row">
    <button class="btn primary" onclick={() => start(everything, info.name)}>Practise {info.name}</button>
    {#if shakyList.length}<button class="btn" onclick={() => start(shakyList, 'Shaky characters')}>Practise the {shakyList.length} shaky</button>{/if}
  </div>

  {#each info.groups as g (g.id)}
    <details class="grp" open={g.open}>
      <summary><span>{g.title}</span><span class="muted small">{glyphsOf(g).length}</span></summary>
      <div class="body">
        <div><button class="linkbtn" onclick={() => startGroup(g)}>Practise this group</button></div>
        <div class="grid" style={`--cols: ${g.cols}`}>
          {#each g.rows as r, ri (ri)}
            {#each r as cell, ci (ci)}
              {#if cell}
                <div class="cell" class:shaky={shaky.has(cell.c)}><span class="ch" lang={info.lang}>{cell.c}</span><span class="rm">{cell.r}</span>{#if shaky.has(cell.c)}<span class="sr">, marked shaky</span>{/if}</div>
              {:else}
                <div class="cell blank" aria-hidden="true"></div>
              {/if}
            {/each}
          {/each}
        </div>
      </div>
    </details>
  {/each}
{/if}

<style>
  .tabs { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-bottom: 0.8rem; }
  .tabs a { min-height: 44px; display: inline-flex; align-items: center; padding: 0 1rem; border-radius: 999px; border: 1px solid var(--line); color: var(--ink); text-decoration: none; }
  .tabs a[aria-current='page'] { background: var(--soft); border-color: var(--accent); }
  .tabs a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin: 0.6rem 0 1rem; }
  .small { font-size: 0.9rem; }
  .note { max-width: 46rem; margin: 0 0 0.6rem; overflow-wrap: anywhere; }
  .grp { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); margin-bottom: 0.7rem; max-width: 46rem; }
  .grp summary { min-height: 48px; display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0 1rem; cursor: pointer; font-weight: 600; }
  .grp .body { padding: 0 1rem 1rem; display: grid; gap: 0.6rem; }
  .grid { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 0.4rem; }
  .cell { display: grid; justify-items: center; align-content: center; gap: 0.1rem; min-height: 4rem; padding: 0.3rem 0.1rem; border: 1px solid var(--line); border-radius: 0.6rem; min-width: 0; }
  .cell.blank { border-color: transparent; }
  .cell.shaky { border-style: dashed; border-color: var(--accent); background: var(--soft); }
  .ch { font-size: 1.7rem; line-height: 1.2; }
  .rm { font-size: 0.8rem; color: var(--muted); overflow-wrap: anywhere; text-align: center; }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 1rem; max-width: 36rem; margin-bottom: 0.4rem; }
  .top p { margin: 0; }
  .cardbox { max-width: 36rem; display: grid; gap: 0.8rem; justify-items: center; text-align: center; padding: 1.8rem 1.2rem; min-width: 0; }
  .front { margin: 0; font-size: clamp(4rem, 22vw, 6.5rem); line-height: 1.1; }
  .reading { margin: 0; font-size: 1.8rem; font-weight: 600; }
  .big { min-height: 48px; padding-inline: 1.6rem; }
  .grades { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
  .grades .btn { min-height: 48px; }
  .done { max-width: 36rem; }
  .done h2 { margin: 0 0 0.3rem; }
  .done p { margin: 0; }
</style>

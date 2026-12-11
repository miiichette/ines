<script lang="ts">
  import { app } from '../app.svelte';
  import { TOKEN_LABELS, applyAtmosphere, parseAtmosphere, type Atmosphere, type Display, DEFAULT_DISPLAY } from '../theme/atmospheres';
  import { checkTokens } from '../theme/contrast';
  import { saveTextFile } from '../download';

  let editing = $state<Atmosphere | null>(null);
  let editingIsNew = $state(false);
  let importError = $state<string | null>(null);
  let confirmReset = $state(false);

  const checks = $derived(editing ? checkTokens(editing.tokens) : []);
  const failing = $derived(checks.filter((c) => !c.ok));

  function use(a: Atmosphere) { app.setPref('atmosphere', a.id); }
  function duplicate(a: Atmosphere) {
    const copy: Atmosphere = { ...structuredClone($state.snapshot(a)), id: crypto.randomUUID(), name: `${a.name} (mine)`, builtin: false };
    startEdit(copy, true);
  }
  function startEdit(a: Atmosphere, isNew = false) {
    editing = structuredClone($state.snapshot(a));
    editingIsNew = isNew;
    preview();
  }
  function preview() { if (editing) { app.previewing = editing; applyAtmosphere(editing); } }
  function cancel() { editing = null; app.previewing = null; app.applyAppearance(); }
  function save() {
    if (!editing) return;
    const list = app.customAtmospheres.filter((a) => a.id !== editing!.id);
    app.setPref('atmospheres', [...list, $state.snapshot(editing)]);
    app.setPref('atmosphere', editing.id);
    editing = null;
    app.previewing = null;
    app.toast('Atmosphere saved');
  }
  function remove(a: Atmosphere) {
    app.setPref('atmospheres', app.customAtmospheres.filter((x) => x.id !== a.id));
    if (app.atmosphere.id === a.id) app.setPref('atmosphere', 'forest');
    app.toast(`Deleted "${a.name}"`);
  }
  function exportOne(a: Atmosphere) { saveTextFile(`atmosphere-${a.name.replace(/\W+/g, '-').toLowerCase()}.json`, JSON.stringify({ ...a, id: '' }, null, 2)); }
  async function importFile(e: Event) {
    importError = null;
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    try {
      const r = parseAtmosphere(JSON.parse(await f.text()));
      if (!r.ok) { importError = r.error; return; }
      startEdit({ ...r.value, id: crypto.randomUUID() }, true);
    } catch { importError = 'That file could not be read as an atmosphere.'; }
    input.value = '';
  }
  function setDisplay(patch: Partial<Display>) { app.setPref('display', { ...app.display, ...patch }); }
  function reset() { app.resetAppearance(); confirmReset = false; app.toast('Appearance reset. Your data was not touched.'); }
</script>

<h2>Atmosphere</h2>
<p class="muted">An atmosphere is a complete set of colours. Switch whenever your mood changes; nothing else moves.</p>

<ul class="grid">
  {#each app.atmospheres as a (a.id)}
    <li class="card at">
      <div class="sw" aria-hidden="true" style="background:{a.tokens.pageBg}">
        {#each a.tokens.tints as t}<i style="background:{t}"></i>{/each}
        <b style="background:{a.tokens.accent}"></b>
      </div>
      <strong>{a.name}</strong>
      <div class="acts">
        <button class="pill" aria-pressed={app.atmosphere.id === a.id} onclick={() => use(a)}>{app.atmosphere.id === a.id ? 'In use' : 'Use'}</button>
        <button class="linkbtn" onclick={() => duplicate(a)}>Duplicate</button>
        {#if !a.builtin}<button class="linkbtn" onclick={() => startEdit(a)}>Edit</button>{/if}
        <button class="linkbtn" onclick={() => exportOne(a)}>Export</button>
        {#if !a.builtin}<button class="linkbtn" onclick={() => remove(a)}>Delete</button>{/if}
      </div>
    </li>
  {/each}
</ul>

<div class="imp">
  <label class="btn" for="at-import">Import an atmosphere file</label>
  <input id="at-import" class="sr" type="file" accept="application/json,.json" onchange={importFile} />
  {#if importError}<span class="err" role="alert">{importError}</span>{/if}
</div>

{#if editing}
  <section class="card ed" aria-label="Atmosphere editor">
    <h3>{editingIsNew ? 'New atmosphere' : 'Edit atmosphere'}</h3>
    <p class="muted">You are previewing live. Nothing is saved until you press Save.</p>
    <label for="at-name">Name</label>
    <input id="at-name" type="text" bind:value={editing.name} maxlength="60" />
    <label class="chk"><input type="checkbox" bind:checked={editing.dark} onchange={preview} /> This is a dark atmosphere (adjusts browser controls)</label>
    <div class="cols">
      {#each TOKEN_LABELS as [key, label]}
        <div class="col">
          <label for={`c-${key}`}>{label}</label>
          <div class="pick"><input id={`c-${key}`} type="color" bind:value={editing.tokens[key]} oninput={preview} /><code>{editing.tokens[key]}</code></div>
        </div>
      {/each}
    </div>
    <h4>Room colours</h4>
    <div class="cols">
      {#each editing.tokens.tints as _t, i}
        <div class="col">
          <label for={`t-${i}`}>Room {i + 1}</label>
          <div class="pick"><input id={`t-${i}`} type="color" bind:value={editing.tokens.tints[i]} oninput={preview} /><code>{editing.tokens.tints[i]}</code></div>
        </div>
      {/each}
    </div>
    <h4>Readability check</h4>
    {#if failing.length === 0}
      <p class="ok">Every text and background pairing is easy to read (4.5:1 or better).</p>
    {:else}
      <p class="warn" role="alert">{failing.length} pairing{failing.length === 1 ? '' : 's'} may be hard to read. You can still save, but consider adjusting:</p>
      <ul class="fails">{#each failing as c}<li>{c.label}: contrast {c.ratio.toFixed(1)} (needs 4.5)</li>{/each}</ul>
    {/if}
    <div class="row"><button class="btn" onclick={cancel}>Cancel</button><button class="btn primary" onclick={save}>Save</button></div>
  </section>
{/if}

<h2>Display</h2>
<div class="opts">
  <fieldset><legend>Text size</legend>
    {#each [[100, 'Standard'], [112, 'Larger'], [125, 'Largest']] as [v, l]}
      <button class="pill" aria-pressed={app.display.textScale === v} onclick={() => setDisplay({ textScale: v as Display['textScale'] })}>{l}</button>
    {/each}
  </fieldset>
  <fieldset><legend>Spacing</legend>
    {#each [['cozy', 'Roomy'], ['compact', 'Compact']] as [v, l]}
      <button class="pill" aria-pressed={app.display.density === v} onclick={() => setDisplay({ density: v as Display['density'] })}>{l}</button>
    {/each}
  </fieldset>
  <fieldset><legend>Corners</legend>
    {#each [['soft', 'Soft'], ['round', 'Round'], ['sharp', 'Sharp']] as [v, l]}
      <button class="pill" aria-pressed={app.display.corners === v} onclick={() => setDisplay({ corners: v as Display['corners'] })}>{l}</button>
    {/each}
  </fieldset>
  <fieldset><legend>Motion</legend>
    {#each [['system', 'Follow my device'], ['reduce', 'Reduce'], ['full', 'Allow']] as [v, l]}
      <button class="pill" aria-pressed={app.display.motion === v} onclick={() => setDisplay({ motion: v as Display['motion'] })}>{l}</button>
    {/each}
  </fieldset>
</div>

<h2>Start again</h2>
<p class="muted">Returns the atmosphere and display choices to the defaults. Your tasks, notes and everything else are not affected.</p>
{#if confirmReset}
  <div class="row"><button class="btn danger" onclick={reset}>Yes, reset appearance</button><button class="btn" onclick={() => (confirmReset = false)}>Keep it as it is</button></div>
{:else}
  <button class="btn" onclick={() => (confirmReset = true)}>Reset appearance</button>
{/if}

<style>
  h2 { font-size: 2rem; margin: 1.8rem 0 0.4rem; }
  h3 { font-size: 1.6rem; }
  h4 { margin: 1rem 0 0.3rem; font-weight: 600; }
  .grid { list-style: none; padding: 0; margin: 1rem 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 1rem; }
  .at { display: grid; gap: 0.6rem; padding: 1rem; }
  .sw { display: flex; gap: 0.25rem; padding: 0.6rem; border-radius: 14px; border: 1px solid var(--line); align-items: flex-end; }
  .sw i { flex: 1; height: 2.4rem; border-radius: 999px 999px 4px 4px; }
  .sw b { width: 0.9rem; height: 0.9rem; border-radius: 50%; }
  .acts { display: flex; flex-wrap: wrap; gap: 0.2rem 0.4rem; align-items: center; }
  .imp { display: flex; flex-wrap: wrap; gap: 0.8rem; align-items: center; }
  .imp label.btn { display: inline-flex; align-items: center; cursor: pointer; }
  .imp:focus-within label.btn { outline: var(--focus); outline-offset: 3px; }
  .err { color: var(--link); font-weight: 600; }
  .ed { margin-top: 1.2rem; display: grid; gap: 0.5rem; }
  .cols { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: 0.6rem 1rem; }
  .pick { display: flex; align-items: center; gap: 0.6rem; }
  input[type='color'] { width: 3rem; height: 44px; padding: 2px; border-radius: 10px; border: 1.5px solid var(--muted); background: transparent; }
  .chk { display: flex; align-items: center; gap: 0.6rem; min-height: 44px; font-weight: 400; }
  .chk input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); }
  .ok { color: var(--ink); } .warn { color: var(--link); font-weight: 600; }
  .fails { margin: 0.2rem 0 0; padding-left: 1.2rem; }
  .row { display: flex; gap: 0.6rem; flex-wrap: wrap; margin-top: 0.8rem; }
  .opts { display: grid; gap: 1rem; }
  fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  legend { font-weight: 600; margin-bottom: 0.3rem; float: left; width: 100%; }
</style>

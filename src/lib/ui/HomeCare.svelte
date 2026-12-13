<script lang="ts">
  import { app } from '../app.svelte';
  import { CHORE_UNITS, choreEvery, choreState, choreText, choreUnit, choresDue } from '../core/home';
  import HomeAdd from './HomeAdd.svelte';
  import HomeTabs from './HomeTabs.svelte';

  let { adding = false, preset = null }: { adding?: boolean; preset?: string | null } = $props();
  type Rec = { id: string; data: Record<string, any> };
  const chores = $derived.by(() => { app.tick; return app.store.list('chore') as unknown as Rec[]; });
  const spaces = $derived.by(() => { app.tick; return (app.store.list('space') as unknown as Rec[]).slice().sort((a, b) => String(a.data.name).localeCompare(String(b.data.name))); });
  const roomName = (id: string | null | undefined) => spaces.find((s) => s.id === id)?.data.name as string | undefined;
  const due = $derived(choresDue(chores, app.todayIso) as Rec[]);
  const dueIds = $derived(new Set(due.map((c) => c.id)));
  const later = $derived(chores.filter((c) => !dueIds.has(c.id)).sort((a, b) => String(choreState(a.data, app.todayIso).next).localeCompare(String(choreState(b.data, app.todayIso).next))));

  function done(c: Rec) {
    app.store.update(c.id, { last: app.todayIso }, 'Chore done');
    app.toast(`${String(c.data.title).slice(0, 60)} done`, true);
  }

  let openId = $state<string | null>(null);
  let err = $state<string | null>(null);
  function set(c: Rec, patch: Record<string, unknown>, label: string | null = null) {
    try { app.store.update(c.id, patch, label); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  function setTitle(c: Rec, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = c.data.title; return; }
    set(c, { title: v.slice(0, 200) });
  }
  function setEvery(c: Rec, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const n = Math.round(Number(el.value.replace(',', '.')));
    if (!Number.isFinite(n) || n < 1 || n > 365) { err = 'How often: a number from 1 to 365.'; el.value = String(c.data.every ?? 1); return; }
    set(c, { every: n });
  }
  let confirmDel = $state<string | null>(null);
  function del(c: Rec) {
    app.store.remove(c.id);
    confirmDel = null; openId = null;
    app.toast(`${String(c.data.title).slice(0, 60)} moved to the recycle bin`, true);
  }
</script>

<header class="head">
  <h1>Home</h1>
  <button class="btn primary" onclick={() => (location.hash = 'home/care/add')}>Add a chore</button>
</header>
<HomeTabs current="care" />

{#snippet row(c: Rec)}
  <li class="item">
    <div class="line">
      <div class="tx">
        <b>{c.data.title}</b>
        <span class="muted small">{[roomName(c.data.space), choreEvery(c.data), choreText(choreState(c.data, app.todayIso))].filter(Boolean).join(' · ')}</span>
      </div>
      <div class="acts">
        <button class="btn sm" onclick={() => done(c)}>Done</button>
        <button class="linkbtn" aria-expanded={openId === c.id} onclick={() => (openId = openId === c.id ? null : c.id)}>{openId === c.id ? 'Close' : 'Edit'}</button>
      </div>
    </div>
    {#if openId === c.id}
      <div class="edit">
        <div class="f"><label for={`ch-t-${c.id}`}>Title</label><input id={`ch-t-${c.id}`} type="text" maxlength="200" autocomplete="off" value={c.data.title} onchange={(e) => setTitle(c, e)} /></div>
        <div class="two">
          <div class="f"><label for={`ch-e-${c.id}`}>Every</label><input id={`ch-e-${c.id}`} type="text" inputmode="numeric" autocomplete="off" value={c.data.every ?? 1} onchange={(e) => setEvery(c, e)} /></div>
          <div class="f"><label for={`ch-u-${c.id}`}>Unit</label><select id={`ch-u-${c.id}`} value={choreUnit(c.data)} onchange={(e) => set(c, { unit: e.currentTarget.value })}>{#each CHORE_UNITS as u (u)}<option value={u}>{u[0]!.toUpperCase() + u.slice(1)}</option>{/each}</select></div>
          <div class="f"><label for={`ch-r-${c.id}`}>Room</label><select id={`ch-r-${c.id}`} value={c.data.space ?? ''} onchange={(e) => set(c, { space: e.currentTarget.value || null })}><option value="">No room</option>{#each spaces as s (s.id)}<option value={s.id}>{s.data.name}</option>{/each}</select></div>
          <div class="f"><label for={`ch-l-${c.id}`}>Last done</label><input id={`ch-l-${c.id}`} type="date" value={c.data.last ?? ''} onchange={(e) => set(c, { last: e.currentTarget.value || null })} /></div>
        </div>
        <div class="row del">
          {#if confirmDel === c.id}
            <button class="btn danger" onclick={() => del(c)}>Yes, move to the recycle bin</button>
            <button class="btn" onclick={() => (confirmDel = null)}>Keep</button>
          {:else}
            <button class="linkbtn" onclick={() => (confirmDel = c.id)}>Delete {c.data.title}…</button>
          {/if}
        </div>
      </div>
    {/if}
  </li>
{/snippet}

{#if chores.length === 0}
  <p class="muted empty">No chores yet.</p>
{:else}
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  {#if due.length}
    <section class="sec" aria-labelledby="ch-due-h"><h2 id="ch-due-h">Ready</h2><ul class="list" data-testid="chores-due">{#each due as c (c.id)}{@render row(c)}{/each}</ul></section>
  {/if}
  {#if later.length}
    <section class="sec" aria-labelledby="ch-later-h"><h2 id="ch-later-h">Later</h2><ul class="list" data-testid="chores-later">{#each later as c (c.id)}{@render row(c)}{/each}</ul></section>
  {/if}
{/if}

<HomeAdd kind="chore" open={adding} {preset} />

<style>
  .head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.4rem 1.2rem; margin-bottom: 0.8rem; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.2rem); margin: 0.2rem 0; }
  .empty { margin: 1.2rem 0; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .sec { margin-bottom: 1.2rem; }
  .sec h2 { font-size: 1.4rem; margin: 0 0 0.5rem; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  .item { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); padding: 0.6rem 0.9rem; min-width: 0; }
  .line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem 1rem; align-items: center; }
  .tx { display: grid; gap: 0.1rem; min-width: 0; overflow-wrap: anywhere; }
  .acts { display: flex; align-items: center; gap: 0.6rem; }
  .small { font-size: 0.9rem; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; margin-top: 0.8rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .del { min-width: 0; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
  @media (max-width: 480px) { .line { grid-template-columns: minmax(0, 1fr); } }
</style>

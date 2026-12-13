<script lang="ts">
  import { app } from '../app.svelte';
  import { CHORE_UNITS, INSPO_KINDS, INSPO_LABEL, ITEM_STATUS, ITEM_STATUS_LABEL, type ChoreUnit, type InspoKind, type ItemStatus } from '../core/home';
  import { CoverError, PICTURE_OPTIONS, shrinkCover } from '../core/image';
  import { backdropClose } from './dialog';

  type Kind = 'space' | 'project' | 'item' | 'chore' | 'image';
  let { kind, open, preset = null }: { kind: Kind; open: boolean; preset?: string | null } = $props();
  const CFG: Record<Kind, { title: string; label: string; back: string; name: string }> = {
    space: { title: 'Add a room', label: 'Name', back: 'home', name: 'Add a room' },
    project: { title: 'Add a project', label: 'Title', back: 'home/projects', name: 'Add a project' },
    item: { title: 'Add a thing', label: 'Name', back: 'home/things', name: 'Add a thing' },
    chore: { title: 'Add a chore', label: 'Title', back: 'home/care', name: 'Add a chore' },
    image: { title: 'Add an image', label: 'Caption', back: 'home/boards', name: 'Add an image' }
  };
  const cfg = $derived(CFG[kind]);
  const spaces = $derived.by(() => { app.tick; return (app.store.list('space') as { id: string; data: { name: string } }[]).slice().sort((a, b) => a.data.name.localeCompare(b.data.name)); });
  const back = $derived(preset ? `home/room/${preset}` : cfg.back);

  let dlg = $state<HTMLDialogElement | null>(null);
  let name = $state('');
  let space = $state('');
  let status = $state<ItemStatus>('have');
  let every = $state('1');
  let unit = $state<ChoreUnit>('weeks');
  let ikind = $state<InspoKind>('other');
  let photo = $state<string | null>(null);
  let busy = $state(false);
  let err = $state<string | null>(null);
  const fid = (s: string) => `ha-${s}`;

  $effect(() => {
    if (!dlg) return;
    if (open && !dlg.open) {
      space = preset && spaces.some((s) => s.id === preset) ? preset : '';
      dlg.showModal();
      setTimeout(() => document.getElementById(kind === 'image' ? fid('photo') : fid('name'))?.focus(), 40);
    } else if (!open && dlg.open) dlg.close();
  });
  function onclosed() { err = null; name = ''; photo = null; every = '1'; unit = 'weeks'; ikind = 'other'; status = 'have'; if (open) location.hash = back; }

  async function pick(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    busy = true;
    try { photo = await shrinkCover(f, PICTURE_OPTIONS); err = null; } catch (x) { err = x instanceof CoverError ? x.message : 'That picture could not be used.'; }
    finally { busy = false; }
  }

  function add(e: SubmitEvent) {
    e.preventDefault();
    const n = name.trim();
    try {
      if (kind === 'image') {
        if (!photo) { err = 'Choose a picture first.'; return; }
        const rec = app.store.create('inspo', { photo, kind: ikind, ...(n ? { caption: n.slice(0, 500) } : {}), space: space || null }, { label: cfg.name });
        location.hash = `home/image/${rec.id}`;
        return;
      }
      if (!n) { err = kind === 'chore' || kind === 'project' ? 'Write a title first.' : 'Write a name first.'; return; }
      if (kind === 'space') { const rec = app.store.create('space', { name: n.slice(0, 120) }, { label: cfg.name }); location.hash = `home/room/${rec.id}/edit`; }
      else if (kind === 'project') { const rec = app.store.create('homeproject', { title: n.slice(0, 200), space: space || null }, { label: cfg.name }); location.hash = `home/project/${rec.id}/edit`; }
      else if (kind === 'item') { const rec = app.store.create('homeitem', { name: n.slice(0, 200), space: space || null, status }, { label: cfg.name }); location.hash = `home/item/${rec.id}/edit`; }
      else {
        const k = Math.round(Number(every.replace(',', '.')));
        if (!Number.isFinite(k) || k < 1 || k > 365) { err = 'How often: a number from 1 to 365.'; return; }
        app.store.create('chore', { title: n.slice(0, 200), space: space || null, every: k, unit }, { label: cfg.name });
        location.hash = back;
      }
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
</script>

<dialog bind:this={dlg} aria-labelledby={fid('h')} use:backdropClose onclose={onclosed}>
  <form class="dlg" onsubmit={add}>
    <div class="dhead sticky-head"><h2 id={fid('h')}>{cfg.title}</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    {#if kind === 'image'}
      <div class="f">
        <span class="lab" id={fid('pl')}>Picture</span>
        <div class="row" role="group" aria-labelledby={fid('pl')}>
          {#if photo}<img class="thumb" src={photo} alt="" />{/if}
          <label class="btn" class:busy={busy}>{photo ? 'Change' : 'Choose a picture'}<input id={fid('photo')} class="sr" type="file" accept="image/*" onchange={pick} /></label>
        </div>
      </div>
    {/if}
    <div class="f"><label for={fid('name')}>{cfg.label}</label><input id={fid('name')} type="text" maxlength={kind === 'image' ? 500 : 200} autocomplete="off" bind:value={name} /></div>
    {#if kind !== 'space'}
      <div class="f"><label for={fid('space')}>Room</label>
        <select id={fid('space')} bind:value={space}><option value="">No room</option>{#each spaces as s (s.id)}<option value={s.id}>{s.data.name}</option>{/each}</select></div>
    {/if}
    {#if kind === 'item'}
      <div class="f"><span class="lab" id={fid('sl')}>Do you have it?</span>
        <div class="chips" role="group" aria-labelledby={fid('sl')}>{#each ITEM_STATUS.filter((s) => s !== 'gone') as s (s)}<button type="button" class="pill" aria-pressed={status === s} onclick={() => (status = s)}>{ITEM_STATUS_LABEL[s]}</button>{/each}</div></div>
    {/if}
    {#if kind === 'image'}
      <div class="f"><label for={fid('kind')}>Kind</label>
        <select id={fid('kind')} bind:value={ikind}>{#each INSPO_KINDS as k (k)}<option value={k}>{INSPO_LABEL[k]}</option>{/each}</select></div>
    {/if}
    {#if kind === 'chore'}
      <div class="two">
        <div class="f"><label for={fid('every')}>Every</label><input id={fid('every')} type="text" inputmode="numeric" autocomplete="off" bind:value={every} /></div>
        <div class="f"><label for={fid('unit')}>Unit</label><select id={fid('unit')} bind:value={unit}>{#each CHORE_UNITS as u (u)}<option value={u}>{u[0]!.toUpperCase() + u.slice(1)}</option>{/each}</select></div>
      </div>
    {/if}
    {#if err}<p class="err" role="alert">{err}</p>{/if}
    <div><button class="btn primary" type="submit">Add</button></div>
  </form>
</dialog>

<style>
  .dlg { display: grid; gap: 0.8rem; padding: 1.4rem; min-width: 0; }
  .dhead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .dhead h2 { font-size: 1.5rem; margin: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .lab { font-weight: 600; }
  .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .thumb { width: 5rem; height: 5rem; object-fit: cover; border-radius: var(--r-ctl); }
  .busy { opacity: 0.6; }
  .err { margin: 0; font-weight: 600; color: var(--link); }
</style>

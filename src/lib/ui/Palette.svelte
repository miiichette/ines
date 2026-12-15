<script lang="ts">
  import { backdropClose } from './dialog';
  import { app } from '../app.svelte';
  import { exportBackupFile } from '../download';
  import type { Mode } from '../core/modes';
  import { pageSearchable, snippet } from '../core/garden';
  import { kindLabel, normKind } from '../core/library';
  import { cardsLine, dreamLabel, readingLabel } from '../core/stars';
  import { dayShort } from '../core/planner';
  import { LANG_NAME } from '../core/lang';
  import { dayName } from '../core/people';

  let dlg: HTMLDialogElement;
  let q = $state('');
  let active = $state(0);

  interface Item { id: string; label: string; hint: string; run: () => void }

  const go = (hash: string) => () => { location.hash = hash; };
  const commands: Item[] = $derived.by(() => {
    const list: Item[] = [
      { id: 'c-today', label: 'Go to Today', hint: 'Page', run: go('today') },
      { id: 'c-inbox', label: 'Go to Inbox', hint: 'Page', run: go('inbox') },
      { id: 'c-planner', label: 'Go to the Planner', hint: 'Page', run: go('planner') },
      { id: 'c-writing', label: 'Go to the Writing Room', hint: 'Page', run: go('writing') },
      { id: 'c-study', label: 'Go to the Study', hint: 'Page', run: go('study') },
      { id: 'c-money', label: 'Go to Money', hint: 'Page', run: go('study/money') },
      { id: 'c-money-exp', label: 'Money: add an expense', hint: 'Money', run: () => { location.hash = 'study/money/add'; } },
      { id: 'c-money-inc', label: 'Money: add income', hint: 'Money', run: () => { location.hash = 'study/money/add/in'; } },
      { id: 'c-money-bill', label: 'Money: add a bill or income to expect', hint: 'Money', run: () => { location.hash = 'study/money/bills/add'; } },
      { id: 'c-money-ahead', label: 'Money: what is ahead', hint: 'Money', run: () => { location.hash = 'study/money/ahead'; } },
      { id: 'c-garden', label: 'Go to the Garden', hint: 'Page', run: go('garden') },
      { id: 'c-stars', label: 'Go to the Celestial Room', hint: 'Page', run: go('stars') },
      { id: 'c-lang', label: 'Go to Languages', hint: 'Study', run: () => { location.hash = `study/languages/${app.langs.last}`; } },
      { id: 'c-lang-add', label: 'Languages: add a word', hint: 'Study', run: () => { location.hash = `study/languages/${app.langs.last}/words/add`; } },
      { id: 'c-lang-rev', label: 'Languages: review', hint: 'Study', run: () => { location.hash = `study/languages/${app.langs.last}/review`; } },
      { id: 'c-st-read', label: 'Celestial Room: add a reading', hint: 'Celestial Room', run: () => { location.hash = 'stars/add'; } },
      { id: 'c-st-dream', label: 'Celestial Room: add a dream', hint: 'Celestial Room', run: () => { location.hash = 'stars/dreams/add'; } },
      { id: 'c-st-chart', label: 'Celestial Room: add a chart', hint: 'Celestial Room', run: () => { location.hash = 'stars/charts/add'; } },
      { id: 'c-people', label: 'Go to My People', hint: 'Page', run: go('people') },
      { id: 'c-ppl-add', label: 'My People: add someone', hint: 'My People', run: () => { location.hash = 'people/add'; } },
      { id: 'c-kitchen', label: 'Go to the Kitchen', hint: 'Page', run: go('kitchen') },
      { id: 'c-kit-add', label: 'Kitchen: add a recipe', hint: 'Kitchen', run: () => { location.hash = 'kitchen/add'; } },
      { id: 'c-kit-week', label: 'Kitchen: this week', hint: 'Kitchen', run: () => { location.hash = 'kitchen/week'; } },
      { id: 'c-kit-list', label: 'Kitchen: groceries', hint: 'Kitchen', run: () => { location.hash = 'kitchen/list'; } },
      { id: 'c-dress', label: 'Go to the Dressing Room', hint: 'Page', run: go('dressing') },
      { id: 'c-dress-prod', label: 'Dressing Room: add a product', hint: 'Dressing Room', run: () => { location.hash = 'dressing/shelf/add'; } },
      { id: 'c-dress-rt', label: 'Dressing Room: add a routine', hint: 'Dressing Room', run: () => { location.hash = 'dressing/add'; } },
      { id: 'c-home', label: 'Go to Home', hint: 'Page', run: go('home') },
      { id: 'c-home-room', label: 'Home: add a room', hint: 'Home', run: () => { location.hash = 'home/add'; } },
      { id: 'c-home-thing', label: 'Home: add a thing', hint: 'Home', run: () => { location.hash = 'home/things/add'; } },
      { id: 'c-home-proj', label: 'Home: add a project', hint: 'Home', run: () => { location.hash = 'home/projects/add'; } },
      { id: 'c-home-img', label: 'Home: add an image', hint: 'Home', run: () => { location.hash = 'home/boards/add'; } },
      { id: 'c-home-chore', label: 'Home: add a chore', hint: 'Home', run: () => { location.hash = 'home/care/add'; } },
      { id: 'c-library', label: 'Go to the Library', hint: 'Page', run: go('library') },
      { id: 'c-lib-add', label: 'Library: add something', hint: 'Library', run: () => { location.hash = 'library/add'; } },
      { id: 'c-lib-lists', label: 'Library: collections', hint: 'Library', run: () => { location.hash = 'library/lists'; } },
      { id: 'c-lib-year', label: 'Library: year in review', hint: 'Library', run: () => { location.hash = 'library/year'; } },
      { id: 'c-letters', label: 'Garden: letters', hint: 'Garden', run: () => { location.hash = 'garden/letters'; } },
      { id: 'c-back', label: 'Garden: looking back', hint: 'Garden', run: () => { location.hash = 'garden/back'; } },
      { id: 'c-close', label: 'Garden: close the day', hint: 'Garden', run: () => { location.hash = 'garden/close'; } },
      { id: 'c-seeds', label: 'Garden: seeds', hint: 'Garden', run: () => { location.hash = 'garden/seeds'; } },
      { id: 'c-page', label: 'Garden: write today’s page', hint: 'Garden', run: () => { location.hash = 'garden/page'; } },
      { id: 'c-settings', label: 'Go to Settings', hint: 'Page', run: go('settings') },
      { id: 'c-capture', label: 'Capture something', hint: 'Action', run: () => (app.captureOpen = true) },
      ...(['recovery', 'normal', 'high', 'adaptive'] as Mode[]).map((m) => ({ id: `m-${m}`, label: `Set today to ${m === 'high' ? 'High energy' : m[0]!.toUpperCase() + m.slice(1)}`, hint: 'Mode', run: () => { app.setMode(m); location.hash = 'today'; } })),
      ...app.atmospheres.map((a) => ({ id: `a-${a.id}`, label: `Atmosphere: ${a.name}`, hint: 'Appearance', run: () => app.setPref('atmosphere', a.id) })),
      { id: 'c-export', label: 'Download a backup', hint: 'Data', run: () => exportBackupFile() }
    ];
    if (app.store.canUndo) list.push({ id: 'c-undo', label: `Undo: ${app.store.undoLabel}`, hint: 'Action', run: () => app.undo() });
    if (app.cloud) list.push({ id: 'c-sync', label: 'Sync now', hint: 'Action', run: () => void app.syncNow() });
    return list;
  });

  const results: Item[] = $derived.by(() => {
    app.tick;
    const s = q.trim().toLowerCase();
    const cmds = commands.filter((c) => !s || c.label.toLowerCase().includes(s)).slice(0, s ? 6 : 8);
    if (!s) return cmds;
    const recs: Item[] = [];
    for (const type of ['task', 'note', 'affirmation'] as const) {
      for (const r of app.store.list(type)) {
        const text = String(type === 'task' ? r.data.title : r.data.text);
        const tags = ((r.data.tags as string[] | undefined) ?? []).join(' ');
        if ((text + ' ' + tags).toLowerCase().includes(s)) {
          recs.push({ id: r.id, label: text.split('\n')[0]!.slice(0, 90), hint: type === 'task' ? 'Task' : type === 'note' ? 'Note' : 'Line', run: () => { app.openRecordId = r.id; location.hash = type === 'task' ? 'today' : type === 'note' ? 'inbox' : 'today'; } });
          if (recs.length >= 12) break;
        }
      }
    }
    // Writing records open the project (and the chapter) itself, not just the page.
    const projs = app.store.list<{ title: string }>('project');
    for (const p of projs) {
      if (p.data.title.toLowerCase().includes(s)) recs.push({ id: p.id, label: p.data.title, hint: 'Project', run: () => { location.hash = `writing/${p.id}`; } });
    }
    for (const c of app.store.list<{ title: string; project: string; summary?: string; notes?: string }>('chapter')) {
      if (!projs.some((p) => p.id === c.data.project)) continue;
      if ((c.data.title + ' ' + (c.data.summary ?? '') + ' ' + (c.data.notes ?? '')).toLowerCase().includes(s)) recs.push({ id: c.id, label: c.data.title, hint: 'Chapter', run: () => { location.hash = `writing/${c.data.project}/${c.id}`; } });
    }
    for (const sc of app.store.list<{ title: string; project: string; chapter: string; summary?: string }>('scene')) {
      if (!projs.some((p) => p.id === sc.data.project)) continue;
      const chap = app.store.get(sc.data.chapter);
      if (!chap || chap.deleted_at) continue;
      if ((sc.data.title + ' ' + (sc.data.summary ?? '')).toLowerCase().includes(s)) recs.push({ id: sc.id, label: sc.data.title, hint: `Scene, ${String(chap.data.title)}`, run: () => { location.hash = `writing/${sc.data.project}/${sc.data.chapter}/${sc.id}`; } });
    }
    for (const ch of app.store.list<{ name: string; project: string; role?: string; notes?: string }>('character')) {
      if (!projs.some((p) => p.id === ch.data.project)) continue;
      if ((ch.data.name + ' ' + (ch.data.role ?? '') + ' ' + (ch.data.notes ?? '')).toLowerCase().includes(s)) recs.push({ id: ch.id, label: ch.data.name, hint: 'Character', run: () => { location.hash = `writing/${ch.data.project}/character/${ch.id}`; } });
    }
    for (const ev of app.store.list<{ text: string; project: string; note?: string; side: string }>('storyevent')) {
      if (!projs.some((p) => p.id === ev.data.project)) continue;
      if ((ev.data.text + ' ' + (ev.data.note ?? '')).toLowerCase().includes(s)) recs.push({ id: ev.id, label: ev.data.text, hint: ev.data.side === 'canon' ? 'Timeline, canon' : 'Timeline, my story', run: () => { location.hash = `writing/${ev.data.project}/event/${ev.id}`; } });
    }
    for (const th of app.store.list<{ title: string; project: string; note?: string }>('thread')) {
      if (!projs.some((p) => p.id === th.data.project)) continue;
      if ((th.data.title + ' ' + (th.data.note ?? '')).toLowerCase().includes(s)) recs.push({ id: th.id, label: th.data.title, hint: 'Thread', run: () => { location.hash = `writing/${th.data.project}/thread/${th.id}`; } });
    }
    for (const sh of app.store.list<{ title: string; project: string; note?: string }>('shelf')) {
      if (!projs.some((p) => p.id === sh.data.project)) continue;
      if ((sh.data.title + ' ' + (sh.data.note ?? '')).toLowerCase().includes(s)) recs.push({ id: sh.id, label: sh.data.title, hint: 'Shelf', run: () => { location.hash = `writing/${sh.data.project}`; } });
    }
    for (const cs of app.store.list<Record<string, any>>('case')) {
      const d = cs.data;
      const hay = [d.org, d.subject, d.summary, d.next, d.notes, d.contact, d.stage, ...((d.refs as { v: string }[] | undefined) ?? []).map((r) => r.v)].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(s)) recs.push({ id: cs.id, label: [d.org, d.subject].filter(Boolean).join(' · ') || 'A case', hint: 'Study case', run: () => { location.hash = `study/${cs.id}`; } });
    }
    // My People: a friend by name or nickname, and the words typed on their timeline and gift ideas, all of which open their page
    const folks = app.store.list<{ name: string; nickname?: string; birthday?: string | null }>('person');
    for (const p of folks) {
      if ((p.data.name + ' ' + (p.data.nickname ?? '')).toLowerCase().includes(s)) recs.push({ id: p.id, label: p.data.name, hint: p.data.birthday ? `My People, birthday ${dayName(p.data.birthday)}` : 'My People', run: () => { location.hash = `people/${p.id}`; } });
    }
    for (const m of app.store.list<{ person: string; text: string }>('moment')) {
      const owner = folks.find((p) => p.id === m.data.person);
      if (owner && m.data.text.toLowerCase().includes(s)) recs.push({ id: m.id, label: m.data.text.replace(/\s+/g, ' ').slice(0, 120), hint: `Timeline, ${owner.data.name}`, run: () => { location.hash = `people/${owner.id}`; } });
    }
    for (const g of app.store.list<{ person: string; text: string }>('gift')) {
      const owner = folks.find((p) => p.id === g.data.person);
      if (owner && g.data.text.toLowerCase().includes(s)) recs.push({ id: g.id, label: g.data.text, hint: `Gift idea, ${owner.data.name}`, run: () => { location.hash = `people/${owner.id}`; } });
    }
    // the Kitchen: recipes by title, category and ingredient, and what is in the pantry
    for (const r of app.store.list<{ title: string; category?: string; ingredients?: { n: string }[] }>('recipe')) {
      const hay = [r.data.title, r.data.category, ...(r.data.ingredients ?? []).map((i) => i.n)].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(s)) recs.push({ id: r.id, label: r.data.title, hint: 'Recipe', run: () => { location.hash = `kitchen/${r.id}`; } });
    }
    for (const p of app.store.list<{ name: string }>('pantry')) {
      if (p.data.name.toLowerCase().includes(s)) recs.push({ id: p.id, label: p.data.name, hint: 'Pantry', run: () => { location.hash = 'kitchen/pantry'; } });
    }
    // the Dressing Room: products by name, brand, kind and scent, routines and looks
    for (const p of app.store.list<{ name: string; brand?: string; type?: string; scent?: string; status?: string }>('product')) {
      const hay = [p.data.name, p.data.brand, p.data.type, p.data.scent].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(s)) recs.push({ id: p.id, label: p.data.name, hint: p.data.status === 'wish' ? 'Wishlist' : p.data.status === 'finished' ? 'Used up' : 'Product', run: () => { location.hash = `dressing/product/${p.id}`; } });
    }
    for (const r of app.store.list<{ name: string }>('routine')) {
      if (r.data.name.toLowerCase().includes(s)) recs.push({ id: r.id, label: r.data.name, hint: 'Routine', run: () => { location.hash = `dressing/routine/${r.id}`; } });
    }
    for (const l of app.store.list<{ title: string }>('look')) {
      if (l.data.title.toLowerCase().includes(s)) recs.push({ id: l.id, label: l.data.title, hint: 'Look', run: () => { location.hash = `dressing/look/${l.id}`; } });
    }
    // Money: names and categories only, never an amount in a result
    for (const r of app.store.list<{ label: string; kind: string }>('recurring')) {
      if (r.data.label.toLowerCase().includes(s)) recs.push({ id: r.id, label: r.data.label, hint: r.data.kind === 'in' ? 'Money, income' : 'Money, bill', run: () => { location.hash = 'study/money/bills'; } });
    }
    for (const g of app.store.list<{ name: string }>('goal')) {
      if (g.data.name.toLowerCase().includes(s)) recs.push({ id: g.id, label: g.data.name, hint: 'Money, goal', run: () => { location.hash = 'study/money/goals'; } });
    }
    for (const d of app.store.list<{ name: string; to?: string }>('debt')) {
      if ([d.data.name, d.data.to].filter(Boolean).join(' ').toLowerCase().includes(s)) recs.push({ id: d.id, label: d.data.name, hint: 'Money, debt', run: () => { location.hash = 'study/money/goals'; } });
    }
    for (const t of app.store.list<{ label?: string; category?: string; project?: string; kind: string }>('txn')) {
      const hay = [t.data.label, t.data.category, t.data.project].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(s)) recs.push({ id: t.id, label: t.data.label || t.data.category || (t.data.kind === 'in' ? 'Income' : 'Expense'), hint: 'Money, record', run: () => { location.hash = 'study/money'; } });
    }
    // Home: rooms, things, projects, inspiration captions and chores
    for (const r of app.store.list<{ name: string }>('space')) {
      if (r.data.name.toLowerCase().includes(s)) recs.push({ id: r.id, label: r.data.name, hint: 'Room', run: () => { location.hash = `home/room/${r.id}`; } });
    }
    for (const i of app.store.list<{ name: string; material?: string; colour?: string }>('homeitem')) {
      const hay = [i.data.name, i.data.material, i.data.colour].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(s)) recs.push({ id: i.id, label: i.data.name, hint: 'Home, thing', run: () => { location.hash = `home/item/${i.id}`; } });
    }
    for (const p of app.store.list<{ title: string }>('homeproject')) {
      if (p.data.title.toLowerCase().includes(s)) recs.push({ id: p.id, label: p.data.title, hint: 'Home, project', run: () => { location.hash = `home/project/${p.id}`; } });
    }
    for (const im of app.store.list<{ caption?: string }>('inspo')) {
      if ((im.data.caption ?? '').toLowerCase().includes(s)) recs.push({ id: im.id, label: im.data.caption as string, hint: 'Home, image', run: () => { location.hash = `home/image/${im.id}`; } });
    }
    for (const c of app.store.list<{ title: string }>('chore')) {
      if (c.data.title.toLowerCase().includes(s)) recs.push({ id: c.id, label: c.data.title, hint: 'Home, chore', run: () => { location.hash = 'home/care'; } });
    }
    // the Library is not private like the journal: titles, creators, tags and her own saved lines are searchable
    for (const md of app.store.list<Record<string, any>>('media')) {
      const d = md.data;
      const hay = [d.title, d.creator, d.why, d.where, ...(d.tags ?? []), ...(d.characters ?? [])].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(s)) recs.push({ id: md.id, label: d.title, hint: `Library, ${kindLabel(normKind(d.kind)).toLowerCase()}`, run: () => { location.hash = `library/item/${md.id}`; } });
    }
    for (const q of app.store.list<{ media: string; text: string }>('quote')) {
      if (!q.data.text.toLowerCase().includes(s)) continue;
      const owner = app.store.get(q.data.media);
      if (!owner || owner.deleted_at) continue;
      recs.push({ id: q.id, label: q.data.text.slice(0, 120), hint: `Quote, ${owner.data.title}`, run: () => { location.hash = `library/item/${owner.id}`; } });
    }
    for (const l of app.store.list<{ name: string }>('medialist')) {
      if (l.data.name.toLowerCase().includes(s)) recs.push({ id: l.id, label: l.data.name, hint: 'Collection', run: () => { location.hash = 'library/lists'; } });
    }
    // words are vocabulary she typed to learn, so the word, its reading and its meaning are searched
    for (const w of app.store.list<{ lang: 'ja' | 'ko'; text: string; reading?: string; alt?: string; meaning: string }>('word')) {
      if ([w.data.text, w.data.reading, w.data.alt, w.data.meaning].some((x) => (x ?? '').toLowerCase().includes(s))) recs.push({ id: w.id, label: `${w.data.text} · ${w.data.meaning}`.slice(0, 120), hint: `${LANG_NAME[w.data.lang]} word`, run: () => { location.hash = `study/languages/${w.data.lang}/words`; } });
    }
    // readings, dreams and charts: only a reading's question or cards, a dream's title and a chart's name are searched, never what was written in them
    for (const rd of app.store.list<{ question?: string; cards?: { name: string; reversed?: boolean }[]; spread?: string; date: string }>('reading')) {
      if ((rd.data.question ?? '').toLowerCase().includes(s) || cardsLine(rd.data.cards).toLowerCase().includes(s)) recs.push({ id: rd.id, label: readingLabel(rd.data), hint: `Reading, ${dayShort(rd.data.date)} ${rd.data.date.slice(0, 4)}`, run: () => { location.hash = `stars/reading/${rd.id}`; } });
    }
    for (const dr of app.store.list<{ title?: string; date: string }>('dream')) {
      if ((dr.data.title ?? '').toLowerCase().includes(s)) recs.push({ id: dr.id, label: dreamLabel(dr.data), hint: `Dream, ${dayShort(dr.data.date)} ${dr.data.date.slice(0, 4)}`, run: () => { location.hash = `stars/dream/${dr.id}`; } });
    }
    for (const ch of app.store.list<{ name: string }>('chart')) {
      if (ch.data.name.toLowerCase().includes(s)) recs.push({ id: ch.id, label: ch.data.name, hint: 'Chart', run: () => { location.hash = `stars/chart/${ch.id}`; } });
    }
    const gp = app.garden;
    for (const pg of app.store.list<{ day: string; text: string; hide_search?: boolean }>('journal')) {
      if (!pageSearchable(pg.data.hide_search, gp) || !pg.data.text.toLowerCase().includes(s)) continue;
      recs.push({ id: pg.id, label: snippet(pg.data.text), hint: `Journal, ${dayShort(pg.data.day)} ${pg.data.day.slice(0, 4)}`, run: () => { location.hash = `garden/page/${pg.data.day}`; } });
    }
    if (gp.search) {
      for (const g of app.store.list<{ day: string; text: string }>('goodthing')) {
        if (g.data.text.toLowerCase().includes(s)) recs.push({ id: g.id, label: g.data.text, hint: 'Good thing', run: () => { location.hash = 'garden/good'; } });
      }
      for (const lt of app.store.list<{ title: string }>('letter')) {
        if (lt.data.title.toLowerCase().includes(s)) recs.push({ id: lt.id, label: lt.data.title, hint: 'Letter', run: () => { location.hash = 'garden/letters'; } }); // the title only: a letter's words are never shown here
      }
      for (const sd of app.store.list<{ title: string; why?: string }>('seed')) {
        if ((sd.data.title + ' ' + (sd.data.why ?? '')).toLowerCase().includes(s)) recs.push({ id: sd.id, label: sd.data.title, hint: 'Seed', run: () => { location.hash = 'garden/seeds'; } });
      }
      for (const n of app.store.list<{ text: string }>('intention')) {
        if (n.data.text.toLowerCase().includes(s)) recs.push({ id: n.id, label: n.data.text, hint: 'Intention', run: () => { location.hash = 'garden/good'; } });
      }
    }
    for (const ev of app.store.list<{ title: string; day: string; where?: string; notes?: string }>('event')) {
      if ((ev.data.title + ' ' + (ev.data.where ?? '') + ' ' + (ev.data.notes ?? '')).toLowerCase().includes(s)) recs.push({ id: ev.id, label: ev.data.title, hint: 'Event', run: () => { location.hash = `planner/day/${ev.data.day}/${ev.id}`; } });
    }
    return [...recs.slice(0, 16), ...cmds];
  });

  $effect(() => {
    if (app.paletteOpen && !dlg.open) { q = ''; active = 0; dlg.showModal(); queueMicrotask(() => dlg.querySelector('input')?.focus()); }
    if (!app.paletteOpen && dlg?.open) dlg.close();
  });
  $effect(() => { results.length; if (active >= results.length) active = 0; });

  function choose(i: number) {
    const it = results[i];
    if (!it) return;
    app.paletteOpen = false;
    it.run();
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % Math.max(1, results.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + results.length) % Math.max(1, results.length); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(active); }
  }
</script>

<dialog bind:this={dlg} aria-label="Search and commands" use:backdropClose onclose={() => (app.paletteOpen = false)}>
  <div class="p">
    <label class="sr" for="pal-q">Search your tasks and notes, or type a command</label>
    <input id="pal-q" type="text" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={results[active] ? `pal-${results[active]!.id}` : undefined}
      placeholder="Search, or jump to…" bind:value={q} onkeydown={key} autocomplete="off" />
    <ul id="pal-list" role="listbox" aria-label="Results">
      {#each results as r, i (r.id)}
        <li id={`pal-${r.id}`} role="option" aria-selected={i === active}>
          <button tabindex="-1" class:on={i === active} onclick={() => choose(i)} onmousemove={() => (active = i)}><span>{r.label}</span><span class="muted">{r.hint}</span></button>
        </li>
      {/each}
      {#if results.length === 0}<li class="muted none">Nothing found.</li>{/if}
    </ul>
  </div>
</dialog>

<style>
  .p { padding: 1rem; display: grid; gap: 0.7rem; }
  ul { list-style: none; margin: 0; padding: 0; max-height: 50dvh; overflow: auto; }
  li button { width: 100%; min-height: 44px; display: flex; justify-content: space-between; gap: 1rem; text-align: left; padding: 0.4rem 0.8rem; background: none; border: 0; border-radius: 10px; }
  li button.on { background: var(--soft); outline: 2px solid var(--accent); outline-offset: -2px; }
  .none { padding: 0.8rem; }
</style>

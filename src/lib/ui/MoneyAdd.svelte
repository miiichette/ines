<script lang="ts">
  import { app } from '../app.svelte';
  import { EVERY_LABEL, STARTER_IN, STARTER_OUT, categoryNames, parseAmount, type Every, type Kind } from '../core/money';
  import { backdropClose } from './dialog';

  type Which = 'txn' | 'bill' | 'goal' | 'debt';
  let { which, open, startKind = 'out' }: { which: Which; open: boolean; startKind?: Kind } = $props();
  const CFG: Record<Which, { title: string; back: string; name: string }> = {
    txn: { title: 'Add to the month', back: 'study/money', name: 'Add money record' },
    bill: { title: 'Add a bill or income', back: 'study/money/bills', name: 'Add expected money' },
    goal: { title: 'Add a savings goal', back: 'study/money/goals', name: 'Add goal' },
    debt: { title: 'Add a debt', back: 'study/money/goals', name: 'Add debt' }
  };
  const cfg = $derived(CFG[which]);
  const txns = $derived.by(() => { app.tick; return app.store.list('txn') as unknown as { data: { category?: string; kind: Kind } }[]; });
  const recs = $derived.by(() => { app.tick; return app.store.list('recurring') as unknown as { data: { category?: string; kind: Kind } }[]; });

  let dlg = $state<HTMLDialogElement | null>(null);
  let kind = $state<Kind>('out');
  let amount = $state('');
  let name = $state('');
  let date = $state('');
  let category = $state('');
  let every = $state<Every>('month');
  let essential = $state(true);
  let sub = $state(false);
  let target = $state('');
  let due = $state('');
  let payment = $state('');
  let err = $state<string | null>(null);
  const cats = $derived(categoryNames(txns, which === 'txn' ? [] : recs, kind, kind === 'out' ? STARTER_OUT : STARTER_IN));
  const fid = (s: string) => `ma-${s}`;

  $effect(() => {
    if (!dlg) return;
    if (open && !dlg.open) {
      kind = startKind;
      date = app.todayIso;
      dlg.showModal();
      // move to the first field, unless she has already started typing in one
      setTimeout(() => {
        const a = document.activeElement;
        if (a && dlg?.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) return;
        document.getElementById(fid(which === 'txn' || which === 'bill' ? 'amount' : 'name'))?.focus();
      }, 40);
    } else if (!open && dlg.open) dlg.close();
  });
  function onclosed() {
    err = null; amount = ''; name = ''; category = ''; every = 'month'; essential = true; sub = false; target = ''; due = ''; payment = '';
    if (open) location.hash = cfg.back;
  }
  function need(text: string, what: string, signed = false): number | null {
    const n = parseAmount(text, signed);
    if (n === null || n === undefined || (!signed && n <= 0)) { err = `${what}: write an amount like 12,50.`; return null; }
    return n;
  }

  function add(e: SubmitEvent) {
    e.preventDefault();
    try {
      if (which === 'txn') {
        const a = need(amount, 'Amount'); if (a === null) return;
        if (!date) { err = 'Choose the date.'; return; }
        if (date > app.todayIso) { err = 'That date has not come yet. Add it in Bills to expect it.'; return; }
        app.store.create('txn', { date, kind, amount: a, ...(category.trim() ? { category: category.trim().slice(0, 60) } : {}), ...(name.trim() ? { label: name.trim().slice(0, 200) } : {}) }, { label: cfg.name });
        app.toast(kind === 'out' ? 'Expense added' : 'Income added', true);
        location.hash = cfg.back;
      } else if (which === 'bill') {
        if (!name.trim()) { err = 'Write a name first.'; return; }
        const a = need(amount, 'Amount'); if (a === null) return;
        if (!date) { err = 'Choose the date.'; return; }
        app.store.create('recurring', { label: name.trim().slice(0, 200), kind, amount: a, every, start: date, ...(kind === 'out' ? { essential, sub } : {}), ...(category.trim() ? { category: category.trim().slice(0, 60) } : {}) }, { label: cfg.name });
        location.hash = cfg.back;
      } else if (which === 'goal') {
        if (!name.trim()) { err = 'Write a name first.'; return; }
        const t = need(target, 'Target'); if (t === null) return;
        app.store.create('goal', { name: name.trim().slice(0, 200), target: t, saved: 0, ...(due ? { due } : {}) }, { label: cfg.name });
        location.hash = cfg.back;
      } else {
        if (!name.trim()) { err = 'Write a name first.'; return; }
        const o = parseAmount(amount);
        if (o === null || o === undefined) { err = 'Owed: write an amount like 12,50.'; return; }
        const p = parseAmount(payment);
        if (p === undefined) { err = 'Monthly payment: write an amount like 12,50.'; return; }
        app.store.create('debt', { name: name.trim().slice(0, 200), owed: o, original: o > 0 ? o : null, ...(p ? { payment: p } : {}) }, { label: cfg.name });
        location.hash = cfg.back;
      }
    } catch (x) { err = x instanceof Error ? x.message : 'This could not be added.'; }
  }
</script>

<dialog bind:this={dlg} aria-labelledby={fid('h')} use:backdropClose onclose={onclosed}>
  <form class="dlg" onsubmit={add}>
    <div class="dhead sticky-head"><h2 id={fid('h')}>{cfg.title}</h2><button type="button" class="btn" onclick={() => dlg?.close()}>Close</button></div>
    {#if which === 'txn' || which === 'bill'}
      <div class="chips" role="group" aria-label="Kind">
        <button type="button" class="pill" aria-pressed={kind === 'out'} onclick={() => (kind = 'out')}>{which === 'txn' ? 'Expense' : 'Bill'}</button>
        <button type="button" class="pill" aria-pressed={kind === 'in'} onclick={() => (kind = 'in')}>Income</button>
      </div>
    {/if}
    {#if which === 'txn' || which === 'bill'}
      <div class="two">
        <div class="f"><label for={fid('amount')}>Amount (€)</label><input id={fid('amount')} type="text" inputmode="decimal" autocomplete="off" bind:value={amount} /></div>
        <div class="f"><label for={fid('date')}>{which === 'txn' ? 'Date' : 'Next date'}</label><input id={fid('date')} type="date" bind:value={date} /></div>
      </div>
      <div class="f"><label for={fid('name')}>{which === 'txn' ? 'What was it?' : 'Name'}</label><input id={fid('name')} type="text" maxlength="200" autocomplete="off" bind:value={name} /></div>
      <div class="f"><label for={fid('cat')}>Category</label><input id={fid('cat')} type="text" maxlength="60" autocomplete="off" list={fid('cats')} bind:value={category} /><datalist id={fid('cats')}>{#each cats as c (c)}<option value={c}></option>{/each}</datalist></div>
    {/if}
    {#if which === 'bill'}
      <div class="f"><label for={fid('every')}>How often</label><select id={fid('every')} bind:value={every}>{#each Object.entries(EVERY_LABEL) as [v, l] (v)}<option value={v}>{v === 'once' ? 'Once' : `Every ${l.toLowerCase()}`}</option>{/each}</select></div>
      {#if kind === 'out'}
        <div class="checks">
          <label class="ck"><input type="checkbox" bind:checked={essential} /> Essential</label>
          <label class="ck"><input type="checkbox" bind:checked={sub} /> Subscription</label>
        </div>
      {/if}
    {/if}
    {#if which === 'goal' || which === 'debt'}
      <div class="f"><label for={fid('name')}>Name</label><input id={fid('name')} type="text" maxlength="200" autocomplete="off" bind:value={name} /></div>
    {/if}
    {#if which === 'goal'}
      <div class="two">
        <div class="f"><label for={fid('target')}>Target (€)</label><input id={fid('target')} type="text" inputmode="decimal" autocomplete="off" bind:value={target} /></div>
        <div class="f"><label for={fid('due')}>By</label><input id={fid('due')} type="date" bind:value={due} /></div>
      </div>
    {/if}
    {#if which === 'debt'}
      <div class="two">
        <div class="f"><label for={fid('owed')}>Owed now (€)</label><input id={fid('owed')} type="text" inputmode="decimal" autocomplete="off" bind:value={amount} /></div>
        <div class="f"><label for={fid('pay')}>Paid each month (€)</label><input id={fid('pay')} type="text" inputmode="decimal" autocomplete="off" bind:value={payment} /></div>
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
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: 0.8rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .checks { display: flex; flex-wrap: wrap; gap: 0.4rem 1.4rem; }
  .ck { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 44px; }
  .ck input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); }
  .err { margin: 0; font-weight: 600; color: var(--link); }
</style>

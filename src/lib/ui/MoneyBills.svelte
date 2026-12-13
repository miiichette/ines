<script lang="ts">
  import { app } from '../app.svelte';
  import { EVERY_LABEL, STARTER_IN, STARTER_OUT, amountText, categoryNames, dayMonth, euros, everyText, nextDue, parseAmount, subscriptions, type Every, type Kind, type Recurring, type Txn } from '../core/money';
  import MoneyAdd from './MoneyAdd.svelte';
  import MoneyTabs from './MoneyTabs.svelte';

  let { adding = false }: { adding?: boolean } = $props();
  type Row<T> = { id: string; data: T };
  const recs = $derived.by(() => { app.tick; return app.store.list('recurring') as unknown as Row<Recurring>[]; });
  const txns = $derived.by(() => { app.tick; return app.store.list('txn') as unknown as Row<Txn>[]; });
  const subs = $derived(subscriptions(recs));
  const nextOf = (r: Row<Recurring>) => (r.data.paused ? null : nextDue(r.data, app.todayIso));
  const order = (a: Row<Recurring>, b: Row<Recurring>) => { const x = nextOf(a) ?? '9999', y = nextOf(b) ?? '9999'; return x < y ? -1 : x > y ? 1 : a.data.label.localeCompare(b.data.label); };
  const subList = $derived(recs.filter((r) => r.data.kind === 'out' && r.data.sub === true).sort(order));
  const billList = $derived(recs.filter((r) => r.data.kind === 'out' && r.data.sub !== true).sort(order));
  const incomeList = $derived(recs.filter((r) => r.data.kind === 'in').sort(order));
  const outCats = $derived(categoryNames(txns, recs, 'out', STARTER_OUT));
  const inCats = $derived(categoryNames(txns, recs, 'in', STARTER_IN));

  let err = $state<string | null>(null);
  let openId = $state<string | null>(null);
  let confirmDel = $state<string | null>(null);
  function set(id: string, patch: Record<string, unknown>) {
    try { app.store.update(id, patch, null); err = null; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; }
  }
  function setAmount(r: Row<Recurring>, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const n = parseAmount(el.value);
    if (n === null || n === undefined || n <= 0) { err = 'Amount: write an amount like 12,50.'; el.value = amountText(r.data.amount); return; }
    set(r.id, { amount: n });
  }
  function setStep(r: Row<Recurring>, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const n = Math.round(Number(el.value.replace(',', '.')));
    if (!Number.isFinite(n) || n < 1 || n > 24) { err = 'Every: a number from 1 to 24.'; el.value = String(r.data.step ?? 1); return; }
    set(r.id, { step: n });
  }
  function setLabel(r: Row<Recurring>, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = r.data.label; return; }
    set(r.id, { label: v.slice(0, 200) });
  }
  function setStart(r: Row<Recurring>, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    if (!el.value) { el.value = r.data.start; return; }
    set(r.id, { start: el.value });
  }
  function del(r: Row<Recurring>) {
    app.store.remove(r.id);
    confirmDel = null; openId = null;
    app.toast(`${r.data.label.slice(0, 60)} moved to the recycle bin`, true);
  }
  const when = (r: Row<Recurring>) => (r.data.paused ? 'Paused' : r.data.end && r.data.end < app.todayIso ? 'Ended' : nextOf(r) ? `Next ${dayMonth(nextOf(r)!, app.todayIso)}` : 'Done');
</script>

<MoneyTabs current="bills" />
<div class="top"><button class="btn primary" onclick={() => (location.hash = 'study/money/bills/add')}>Add a bill or income</button></div>
{#if err}<p class="err" role="alert">{err}</p>{/if}

{#snippet row(r: Row<Recurring>)}
  <li class="item" class:off={r.data.paused}>
    <div class="line">
      <div class="tx"><b>{r.data.label}</b><span class="muted small">{[everyText(r.data), when(r), r.data.category, r.data.essential ? 'Essential' : ''].filter(Boolean).join(' · ')}</span></div>
      <div class="acts"><span class="amt" class:in={r.data.kind === 'in'}>{euros(r.data.amount)}</span><button class="linkbtn" aria-expanded={openId === r.id} onclick={() => (openId = openId === r.id ? null : r.id)}>{openId === r.id ? 'Close' : 'Edit'}</button></div>
    </div>
    {#if openId === r.id}
      <div class="edit">
        <div class="f"><label for={`b-l-${r.id}`}>Name</label><input id={`b-l-${r.id}`} type="text" maxlength="200" autocomplete="off" value={r.data.label} onchange={(e) => setLabel(r, e)} /></div>
        <div class="two">
          <div class="f"><label for={`b-a-${r.id}`}>Amount (€)</label><input id={`b-a-${r.id}`} type="text" inputmode="decimal" autocomplete="off" value={amountText(r.data.amount)} onchange={(e) => setAmount(r, e)} /></div>
          <div class="f"><label for={`b-k-${r.id}`}>Kind</label><select id={`b-k-${r.id}`} value={r.data.kind} onchange={(e) => set(r.id, { kind: e.currentTarget.value })}><option value="out">Bill</option><option value="in">Income</option></select></div>
          <div class="f"><label for={`b-e-${r.id}`}>How often</label><select id={`b-e-${r.id}`} value={r.data.every ?? 'month'} onchange={(e) => set(r.id, { every: e.currentTarget.value as Every })}>{#each Object.entries(EVERY_LABEL) as [v, l] (v)}<option value={v}>{v === 'once' ? 'Once' : l}</option>{/each}</select></div>
          <div class="f"><label for={`b-s-${r.id}`}>Every how many</label><input id={`b-s-${r.id}`} type="text" inputmode="numeric" autocomplete="off" value={r.data.step ?? 1} onchange={(e) => setStep(r, e)} /></div>
          <div class="f"><label for={`b-d-${r.id}`}>First date</label><input id={`b-d-${r.id}`} type="date" value={r.data.start} onchange={(e) => setStart(r, e)} /></div>
          <div class="f"><label for={`b-n-${r.id}`}>Ends on</label><input id={`b-n-${r.id}`} type="date" value={r.data.end ?? ''} onchange={(e) => set(r.id, { end: e.currentTarget.value || null })} /></div>
        </div>
        <div class="f"><label for={`b-c-${r.id}`}>Category</label><input id={`b-c-${r.id}`} type="text" maxlength="60" autocomplete="off" list={`b-cl-${r.id}`} value={r.data.category ?? ''} onchange={(e) => set(r.id, { category: e.currentTarget.value.trim().slice(0, 60) })} /><datalist id={`b-cl-${r.id}`}>{#each (r.data.kind === 'in' ? inCats : outCats) as c (c)}<option value={c}></option>{/each}</datalist></div>
        <div class="checks">
          {#if r.data.kind === 'out'}
            <label class="ck"><input type="checkbox" checked={r.data.essential === true} onchange={(e) => set(r.id, { essential: e.currentTarget.checked })} /> Essential</label>
            <label class="ck"><input type="checkbox" checked={r.data.sub === true} onchange={(e) => set(r.id, { sub: e.currentTarget.checked })} /> Subscription</label>
          {/if}
          <label class="ck"><input type="checkbox" checked={r.data.paused === true} onchange={(e) => set(r.id, { paused: e.currentTarget.checked })} /> Paused</label>
        </div>
        <div class="f"><label for={`b-t-${r.id}`}>Note</label><textarea id={`b-t-${r.id}`} rows="2" maxlength="1000" value={r.data.note ?? ''} onchange={(e) => set(r.id, { note: e.currentTarget.value.slice(0, 1000) })}></textarea></div>
        <div class="row del">
          {#if confirmDel === r.id}
            <button class="btn danger" onclick={() => del(r)}>Yes, move to the recycle bin</button>
            <button class="btn" onclick={() => (confirmDel = null)}>Keep</button>
          {:else}
            <button class="linkbtn" onclick={() => (confirmDel = r.id)}>Delete {r.data.label}…</button>
          {/if}
        </div>
      </div>
    {/if}
  </li>
{/snippet}

{#if recs.length === 0}
  <p class="muted">No bills or income yet.</p>
{:else}
  {#if billList.length}
    <section class="sec" aria-labelledby="bl-b-h"><h2 id="bl-b-h">Bills</h2><ul class="list" data-testid="bills">{#each billList as r (r.id)}{@render row(r)}{/each}</ul></section>
  {/if}
  {#if subList.length}
    <section class="sec" aria-labelledby="bl-s-h">
      <h2 id="bl-s-h">Subscriptions</h2>
      <p class="sub" data-testid="sub-total">{euros(subs.month)} a month · {euros(subs.year)} a year</p>
      <ul class="list" data-testid="subs">{#each subList as r (r.id)}{@render row(r)}{/each}</ul>
    </section>
  {/if}
  {#if incomeList.length}
    <section class="sec" aria-labelledby="bl-i-h"><h2 id="bl-i-h">Income</h2><ul class="list" data-testid="income">{#each incomeList as r (r.id)}{@render row(r)}{/each}</ul></section>
  {/if}
{/if}

<MoneyAdd which="bill" open={adding} />

<style>
  .top { margin-bottom: 1rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .sec { margin-bottom: 1.4rem; }
  .sec h2 { font-size: 1.4rem; margin: 0 0 0.5rem; }
  .sub { margin: 0 0 0.6rem; font-weight: 600; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  .item { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); padding: 0.6rem 0.9rem; min-width: 0; display: grid; gap: 0.4rem; }
  .item.off { opacity: 0.75; }
  .line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem 1rem; align-items: center; }
  .tx { display: grid; gap: 0.1rem; min-width: 0; overflow-wrap: anywhere; }
  .acts { display: flex; align-items: center; gap: 0.4rem; min-width: 0; }
  .amt { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 600; }
  .amt.in { color: var(--link); }
  .small { font-size: 0.9rem; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; margin-top: 0.4rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: 0.8rem; }
  .checks { display: flex; flex-wrap: wrap; gap: 0.4rem 1.4rem; }
  .ck { display: inline-flex; align-items: center; gap: 0.5rem; min-height: 44px; }
  .ck input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); }
  textarea { width: 100%; box-sizing: border-box; max-width: 100%; }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
</style>

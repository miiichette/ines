<script lang="ts">
  import { app } from '../app.svelte';
  import { amountText, debtState, euros, goalState, parseAmount, payDebt, type Debt, type Goal } from '../core/money';
  import { niceDate } from '../core/study';
  import MoneyAdd from './MoneyAdd.svelte';
  import MoneyBar from './MoneyBar.svelte';
  import MoneyTabs from './MoneyTabs.svelte';

  let { adding = false, addingDebt = false }: { adding?: boolean; addingDebt?: boolean } = $props();
  type Row<T> = { id: string; created_at: string; data: T };
  const goals = $derived.by(() => { app.tick; return (app.store.list('goal') as unknown as Row<Goal>[]).slice().sort((a, b) => (a.created_at < b.created_at ? -1 : 1)); });
  const debts = $derived.by(() => { app.tick; return (app.store.list('debt') as unknown as Row<Debt>[]).slice().sort((a, b) => (a.data.owed === 0 ? 1 : 0) - (b.data.owed === 0 ? 1 : 0) || (a.created_at < b.created_at ? -1 : 1)); });
  const anyPayments = $derived(debts.some((d) => debtState(d.data).paymentsLeft !== null));

  let err = $state<string | null>(null);
  let openId = $state<string | null>(null);
  let confirmDel = $state<string | null>(null);
  let putIn = $state<Record<string, string>>({});
  function set(id: string, patch: Record<string, unknown>, label: string | null = null) {
    try { app.store.update(id, patch, label); err = null; return true; } catch (x) { err = x instanceof Error ? x.message : 'This could not be saved.'; return false; }
  }
  function numField(id: string, field: string, current: number | null | undefined, e: Event, opts: { zero?: boolean; clear?: boolean } = {}) {
    const el = e.currentTarget as HTMLInputElement;
    const n = parseAmount(el.value);
    if (n === null && opts.clear) { set(id, { [field]: null }); return; }
    if (n === null || n === undefined || (!opts.zero && n <= 0)) { err = 'Write an amount like 12,50.'; el.value = current == null ? '' : amountText(current); return; }
    set(id, { [field]: n });
  }
  function nameField(id: string, current: string, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = el.value.trim();
    if (!v) { el.value = current; return; }
    set(id, { name: v.slice(0, 200) });
  }
  function del(id: string, name: string) {
    app.store.remove(id);
    confirmDel = null; openId = null;
    app.toast(`${name.slice(0, 60)} moved to the recycle bin`, true);
  }
  function addToGoal(g: Row<Goal>) {
    const n = parseAmount(putIn[g.id] ?? '');
    if (n === null || n === undefined || n <= 0) { err = 'Write an amount like 12,50.'; return; }
    if (!set(g.id, { saved: Math.min(10000000, Math.round(((g.data.saved ?? 0) + n) * 100) / 100) }, 'Put money in')) return;
    putIn[g.id] = '';
    app.toast(`${euros(n)} added to ${g.data.name.slice(0, 60)}`, true);
  }
  function payOn(d: Row<Debt>) {
    const n = parseAmount(putIn[d.id] ?? '');
    if (n === null || n === undefined || n <= 0) { err = 'Write an amount like 12,50.'; return; }
    const r = payDebt(d.data, n, app.todayIso);
    if (!set(d.id, { owed: r.owed, log: r.log }, 'Record a payment')) return;
    putIn[d.id] = '';
    app.toast(`Payment of ${euros(Math.min(n, d.data.owed))} recorded`, true);
  }
</script>

<MoneyTabs current="goals" />
<div class="top">
  <button class="btn primary" onclick={() => (location.hash = 'study/money/goals/add')}>Add a goal</button>
  <button class="btn" onclick={() => (location.hash = 'study/money/goals/add/debt')}>Add a debt</button>
</div>
{#if err}<p class="err" role="alert">{err}</p>{/if}

{#if goals.length === 0 && debts.length === 0}
  <p class="muted">No goals or debts yet.</p>
{/if}

{#if goals.length}
  <section class="sec" aria-labelledby="gl-h">
    <h2 id="gl-h">Savings goals</h2>
    <ul class="list" data-testid="goals">
      {#each goals as g (g.id)}
        {@const s = goalState(g.data, app.todayIso)}
        <li class="item">
          <div class="line">
            <div class="tx"><b>{g.data.name}</b><span class="muted small">{s.done ? 'Reached' : `${s.pct}%`}{g.data.due ? ` · by ${niceDate(g.data.due)}` : ''}{s.perMonth ? ` · about ${euros(s.perMonth)} a month to get there` : ''}</span></div>
            <div class="acts"><span class="amt">{euros(s.saved)} of {euros(s.target)}</span><button class="linkbtn" aria-expanded={openId === g.id} onclick={() => (openId = openId === g.id ? null : g.id)}>{openId === g.id ? 'Close' : 'Edit'}</button></div>
          </div>
          <MoneyBar ratio={s.pct / 100} />
          <form class="put" onsubmit={(e) => { e.preventDefault(); addToGoal(g); }}>
            <label class="sr" for={`g-put-${g.id}`}>Amount to put in {g.data.name}</label>
            <input id={`g-put-${g.id}`} type="text" inputmode="decimal" autocomplete="off" placeholder="€" bind:value={putIn[g.id]} />
            <button class="btn" type="submit">Put in</button>
          </form>
          {#if openId === g.id}
            <div class="edit">
              <div class="f"><label for={`g-n-${g.id}`}>Name</label><input id={`g-n-${g.id}`} type="text" maxlength="200" autocomplete="off" value={g.data.name} onchange={(e) => nameField(g.id, g.data.name, e)} /></div>
              <div class="two">
                <div class="f"><label for={`g-t-${g.id}`}>Target (€)</label><input id={`g-t-${g.id}`} type="text" inputmode="decimal" autocomplete="off" value={amountText(g.data.target)} onchange={(e) => numField(g.id, 'target', g.data.target, e)} /></div>
                <div class="f"><label for={`g-s-${g.id}`}>Saved so far (€)</label><input id={`g-s-${g.id}`} type="text" inputmode="decimal" autocomplete="off" value={amountText(g.data.saved ?? 0)} onchange={(e) => numField(g.id, 'saved', g.data.saved ?? 0, e, { zero: true })} /></div>
                <div class="f"><label for={`g-d-${g.id}`}>By</label><input id={`g-d-${g.id}`} type="date" value={g.data.due ?? ''} onchange={(e) => set(g.id, { due: e.currentTarget.value || null })} /></div>
              </div>
              <div class="f"><label for={`g-o-${g.id}`}>Note</label><textarea id={`g-o-${g.id}`} rows="2" maxlength="1000" value={g.data.note ?? ''} onchange={(e) => set(g.id, { note: e.currentTarget.value.slice(0, 1000) })}></textarea></div>
              <div class="row del">
                {#if confirmDel === g.id}
                  <button class="btn danger" onclick={() => del(g.id, g.data.name)}>Yes, move to the recycle bin</button>
                  <button class="btn" onclick={() => (confirmDel = null)}>Keep</button>
                {:else}
                  <button class="linkbtn" onclick={() => (confirmDel = g.id)}>Delete {g.data.name}…</button>
                {/if}
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#if debts.length}
  <section class="sec" aria-labelledby="db-h">
    <h2 id="db-h">Debts</h2>
    {#if anyPayments}<p class="muted small">Interest is not counted.</p>{/if}
    <ul class="list" data-testid="debts">
      {#each debts as d (d.id)}
        {@const s = debtState(d.data)}
        <li class="item">
          <div class="line">
            <div class="tx"><b>{d.data.name}</b><span class="muted small">{[d.data.to, s.done ? 'Paid off' : '', s.paidPct !== null && !s.done ? `${s.paidPct}% paid` : '', d.data.payment ? `${euros(d.data.payment)} a month` : '', s.paymentsLeft ? `about ${s.paymentsLeft} ${s.paymentsLeft === 1 ? 'payment' : 'payments'} left` : ''].filter(Boolean).join(' · ')}</span></div>
            <div class="acts"><span class="amt">{euros(s.owed)}{s.original ? ` of ${euros(s.original)}` : ''}</span><button class="linkbtn" aria-expanded={openId === d.id} onclick={() => (openId = openId === d.id ? null : d.id)}>{openId === d.id ? 'Close' : 'Edit'}</button></div>
          </div>
          {#if s.paidPct !== null}<MoneyBar ratio={s.paidPct / 100} />{/if}
          {#if !s.done}
            <form class="put" onsubmit={(e) => { e.preventDefault(); payOn(d); }}>
              <label class="sr" for={`d-put-${d.id}`}>Payment on {d.data.name}</label>
              <input id={`d-put-${d.id}`} type="text" inputmode="decimal" autocomplete="off" placeholder="€" bind:value={putIn[d.id]} />
              <button class="btn" type="submit">Record a payment</button>
            </form>
          {/if}
          {#if openId === d.id}
            <div class="edit">
              <div class="f"><label for={`d-n-${d.id}`}>Name</label><input id={`d-n-${d.id}`} type="text" maxlength="200" autocomplete="off" value={d.data.name} onchange={(e) => nameField(d.id, d.data.name, e)} /></div>
              <div class="two">
                <div class="f"><label for={`d-o-${d.id}`}>Owed now (€)</label><input id={`d-o-${d.id}`} type="text" inputmode="decimal" autocomplete="off" value={amountText(d.data.owed)} onchange={(e) => numField(d.id, 'owed', d.data.owed, e, { zero: true })} /></div>
                <div class="f"><label for={`d-g-${d.id}`}>At the start (€)</label><input id={`d-g-${d.id}`} type="text" inputmode="decimal" autocomplete="off" value={d.data.original ? amountText(d.data.original) : ''} onchange={(e) => numField(d.id, 'original', d.data.original, e, { clear: true })} /></div>
                <div class="f"><label for={`d-p-${d.id}`}>Paid each month (€)</label><input id={`d-p-${d.id}`} type="text" inputmode="decimal" autocomplete="off" value={d.data.payment ? amountText(d.data.payment) : ''} onchange={(e) => numField(d.id, 'payment', d.data.payment, e, { clear: true })} /></div>
                <div class="f"><label for={`d-t-${d.id}`}>Owed to</label><input id={`d-t-${d.id}`} type="text" maxlength="200" autocomplete="off" value={d.data.to ?? ''} onchange={(e) => set(d.id, { to: e.currentTarget.value.trim().slice(0, 200) })} /></div>
              </div>
              <div class="f"><label for={`d-x-${d.id}`}>Note</label><textarea id={`d-x-${d.id}`} rows="2" maxlength="1000" value={d.data.note ?? ''} onchange={(e) => set(d.id, { note: e.currentTarget.value.slice(0, 1000) })}></textarea></div>
              {#if d.data.log?.length}
                <ul class="plain" aria-label="Recent payments">{#each d.data.log.slice(-5).reverse() as p, i (`${p.date}-${i}`)}<li>{niceDate(p.date)} · {euros(p.amount)}</li>{/each}</ul>
              {/if}
              <div class="row del">
                {#if confirmDel === d.id}
                  <button class="btn danger" onclick={() => del(d.id, d.data.name)}>Yes, move to the recycle bin</button>
                  <button class="btn" onclick={() => (confirmDel = null)}>Keep</button>
                {:else}
                  <button class="linkbtn" onclick={() => (confirmDel = d.id)}>Delete {d.data.name}…</button>
                {/if}
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<MoneyAdd which={addingDebt ? 'debt' : 'goal'} open={adding} />

<style>
  .top { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-bottom: 1rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
  .err { margin: 0 0 0.6rem; font-weight: 600; color: var(--link); }
  .sec { margin-bottom: 1.4rem; }
  .sec h2 { font-size: 1.4rem; margin: 0 0 0.5rem; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  .item { border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); padding: 0.6rem 0.9rem; min-width: 0; display: grid; gap: 0.5rem; }
  .line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem 1rem; align-items: center; }
  .tx { display: grid; gap: 0.1rem; min-width: 0; overflow-wrap: anywhere; }
  .acts { display: flex; align-items: center; gap: 0.4rem; min-width: 0; }
  .amt { font-variant-numeric: tabular-nums; white-space: nowrap; font-weight: 600; }
  .small { font-size: 0.9rem; }
  .put { display: grid; grid-template-columns: minmax(0, 9rem) auto; gap: 0.5rem; align-items: center; justify-content: start; }
  .put input { min-width: 0; }
  .edit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.8rem; margin-top: 0.4rem; min-width: 0; }
  .f { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.25rem; min-width: 0; }
  .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: 0.8rem; }
  textarea { width: 100%; box-sizing: border-box; max-width: 100%; }
  .plain { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; color: var(--muted); }
  .del :is(.btn, .linkbtn) { max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; }
  @media (max-width: 480px) { .line { grid-template-columns: minmax(0, 1fr); } .acts { justify-content: space-between; } }
</style>

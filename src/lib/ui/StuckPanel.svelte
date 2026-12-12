<script lang="ts">
  import { onDestroy } from 'svelte';
  import { app, addDays } from '../app.svelte';

  /** "What is in the way?" help for one task. Shared by Today and the focus window. */
  let { id, onclose, onresolved, closeLabel = 'Close' }: { id: string; onclose: () => void; onresolved?: () => void; closeLabel?: string } = $props();

  const REASONS: { id: string; label: string; text: string }[] = [
    { id: 'begin', label: 'I do not know where to begin', text: 'Pick the smallest visible first move, such as opening the file. Nothing else counts yet.' },
    { id: 'large', label: 'It feels too large', text: 'Write down just the first ten-minute step. Only that step needs to exist today.' },
    { id: 'info', label: 'I lack information', text: 'Add a "find out" step first and let the rest wait until you know.' },
    { id: 'tired', label: 'I am exhausted', text: 'Park it until tomorrow. Parking changes nothing else on your desk, and it comes back by itself.' },
    { id: 'anx', label: 'I am anxious about it', text: 'Write the worst plausible outcome in one line. Then choose: do the first two minutes, ask someone, or let it wait.' },
    { id: 'wait', label: 'I am waiting for someone', text: 'Move it to "Can wait" so it stops sitting on your desk. It stays visible when you look for it.' },
    { id: 'switch', label: 'I cannot switch from what I am doing', text: 'Take a five-minute landing: finish your sentence, save, then start this.' }
  ];
  // Two of these can be on screen at once (Today and the focus window), so the ids must not clash.
  const uid = Math.random().toString(36).slice(2, 8);

  const task = $derived.by(() => { app.tick; return app.store.get(id) ?? null; });
  let reason = $state<string | null>(null);
  let stepText = $state('');
  let worry = $state('');
  let timerLeft = $state(0);
  let timerHandle: ReturnType<typeof setInterval> | null = null;
  const reasonObj = $derived(REASONS.find((r) => r.id === reason) ?? null);

  function stopLanding() { if (timerHandle) { clearInterval(timerHandle); timerHandle = null; } timerLeft = 0; }
  function close() { stopLanding(); onclose(); }
  onDestroy(stopLanding);
  function addStep(text: string) {
    if (!task || !text.trim()) return;
    app.store.update(task.id, { steps: [...((task.data.steps as unknown[] | undefined) ?? []), { text: text.trim(), done: false }] }, 'Add step');
    stepText = '';
    app.toast('Step added', true);
  }
  function park() {
    if (!task) return;
    app.store.update(task.id, { parked_until: addDays(app.todayIso, 1) }, 'Park task');
    app.toast('Parked until tomorrow', true);
    onresolved?.();
    close();
  }
  function toWaiting() {
    if (!task) return;
    app.store.update(task.id, { shelf: 'wait' }, 'Move task');
    app.toast('Moved to Can wait', true);
    onresolved?.();
    close();
  }
  function saveWorry() {
    if (!task || !worry.trim()) return;
    const prev = task.data.notes ? task.data.notes + '\n' : '';
    app.store.update(task.id, { notes: `${prev}Worst plausible outcome: ${worry.trim()}` }, 'Add note to task');
    worry = '';
    app.toast('Written down', true);
  }
  function startTimer() {
    stopLanding();
    timerLeft = 300;
    timerHandle = setInterval(() => {
      timerLeft -= 1;
      if (timerLeft <= 0 && timerHandle) { stopLanding(); app.toast('Your landing time is up. Start when you are ready.'); }
    }, 1000);
  }
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
</script>

{#if task}
  <div class="card soft">
    <div class="head">
      <h2 class="stuckh">What is in the way of “{task.data.title}”?</h2>
      <button class="btn" onclick={close}>{closeLabel}</button>
    </div>
    <div class="chips">
      {#each REASONS as r (r.id)}
        <button class="pill" aria-pressed={reason === r.id} onclick={() => (reason = r.id)}>{r.label}</button>
      {/each}
    </div>
    {#if reasonObj}
      <p class="lead">{reasonObj.text}</p>
      {#if reason === 'begin' || reason === 'large' || reason === 'info'}
        <form class="add" onsubmit={(e) => { e.preventDefault(); addStep(stepText); }}>
          <label class="sr" for={`step-${uid}`}>First step</label>
          <input id={`step-${uid}`} type="text" bind:value={stepText} placeholder={reason === 'info' ? 'e.g. Find out what I need' : 'The smallest first step'} />
          <button class="btn primary" type="submit">Add step</button>
        </form>
      {:else if reason === 'tired'}
        <button class="btn primary" onclick={park}>Park until tomorrow</button>
      {:else if reason === 'wait'}
        <button class="btn primary" onclick={toWaiting}>Move to “Can wait”</button>
      {:else if reason === 'anx'}
        <form class="add" onsubmit={(e) => { e.preventDefault(); saveWorry(); }}>
          <label class="sr" for={`worry-${uid}`}>Worst plausible outcome</label>
          <input id={`worry-${uid}`} type="text" bind:value={worry} placeholder="The worst plausible outcome is…" />
          <button class="btn primary" type="submit">Write it down</button>
        </form>
      {:else if reason === 'switch'}
        {#if timerLeft > 0}<p class="timer" role="timer">{mmss(timerLeft)}</p>{:else}<button class="btn primary" onclick={startTimer}>Start a 5-minute landing</button>{/if}
      {/if}
    {/if}
  </div>
{/if}

<style>
  .head { display: flex; justify-content: space-between; align-items: baseline; gap: 0.8rem; flex-wrap: wrap; }
  .stuckh { font-size: 1.6rem; overflow-wrap: anywhere; min-width: 0; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.8rem; }
  .lead { margin: 0.6rem 0 1rem; font-size: 1.05rem; }
  .add { display: flex; gap: 0.5rem; margin-top: 0.5rem; flex-wrap: wrap; }
  .add input { flex: 1 1 12rem; }
  .timer { font-family: var(--display); font-size: 3rem; }
  .card.soft { background: var(--soft); }
</style>

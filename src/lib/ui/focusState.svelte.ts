// The state behind the focus window: one run at a time, kept across a reload on this device only.
// All the arithmetic is in core/focus.ts; this file only holds the run, ticks once a second and saves what she finishes.

import { app } from '../app.svelte';
import { toggleTask } from '../core/tasks';
import { dayShort } from '../core/planner';
import type { Step } from '../core/breakdown';
import { currentTimes } from './times';
import * as chime from './chime';
import {
  ADD_MINUTES, MIN, STORE_KEY, addTime, clockText, firstOpenStep, isRunning, isTimeUp, leftMs, leftWords, newRun, pause, play,
  plannedFor, restore, serialize, tookMinutes, type Run
} from '../core/focus';

export interface Finished {
  /** What was just finished: the step's text, or the task's title. */
  text: string;
  took: number | null;
  /** The next step to offer, if there is one. */
  next: { step: number; text: string } | null;
  /** The task has no open steps left and is not ticked off yet: offer to tick it. */
  askTask: boolean;
  /** A whole task was finished: say when its next copy is, if it repeats. */
  whole: boolean;
  repeatNote: string | null;
}

const QUIET_NOTE = 'The countdown is quiet: no sound. Closing this window keeps it going.';
const CHIME_NOTE = 'A soft chime plays when time is up, while Inès is open. Closing this window keeps the countdown going.';
const readSound = () => { try { return localStorage.getItem(chime.SOUND_KEY) !== '0'; } catch { return true; } };

class FocusState {
  run = $state.raw<Run | null>(null);
  open = $state(false);
  now = $state(Date.now());
  /** Whether the chime is on. It is a choice for this device only. */
  sound = $state(readSound());
  note = $state(this.idleNote());
  finished = $state<Finished | null>(null);
  stuck = $state(false);
  private idleNote() { return this.sound ? CHIME_NOTE : QUIET_NOTE; }
  private handle: ReturnType<typeof setInterval> | null = null;
  private title = typeof document === 'undefined' ? 'Inès' : document.title;
  private beats = 0;
  /** The task of the last run, kept after the run is cleared so "next step" and "tick the task" still know it. */
  private lastTaskId: string | null = null;

  /** The task and (if any) step the run is about, read fresh from the records. */
  get task() { app.tick; return this.run ? app.store.get(this.run.taskId) ?? null : null; }
  get steps(): Step[] { return ((this.task?.data.steps as Step[] | undefined) ?? []); }
  get stepIndex() { return this.run?.step ?? null; }
  get step(): Step | null { return this.stepIndex != null ? this.steps[this.stepIndex] ?? null : null; }
  get what() { return this.step?.text ?? String(this.task?.data.title ?? ''); }
  private get planned() { if (!this.task || !this.run) return null; const t = currentTimes(); return plannedFor(this.task.data as any, this.run.step, t.minutes, t.learned); }
  /** True while the length is only a starting guess. */
  get guessed() { return this.planned?.guessed ?? false; }
  /** True when the length is her own usual time for that size. */
  get learned() { return this.planned?.learned ?? false; }
  get left() { return this.run ? leftMs(this.run, this.now) : 0; }
  get up() { return this.run ? isTimeUp(this.run, this.now) : false; }
  get running() { return this.run ? isRunning(this.run, this.now) : false; }
  get started() { return !!this.run && (this.run.spentMs > 0 || this.run.since != null); }
  get progress() { return this.run ? Math.min(100, Math.round((1 - this.left / this.run.totalMs) * 100)) : 0; }
  get clock() { return clockText(this.left); }
  get totalMin() { return this.run ? Math.round(this.run.totalMs / MIN) : 0; }

  // ---- starting ----
  /** Begin focusing on a step (or the whole task when `step` is null). With a run already going, that one is shown instead. */
  begin(taskId: string, step: number | null) {
    const rec = app.store.get(taskId);
    if (!rec || rec.deleted_at || rec.type !== 'task') { app.toast('That task is not there any more.'); return; }
    if (this.run) {
      this.open = true;
      this.note = this.run.taskId === taskId && this.run.step === step ? this.note : 'You already have a focus going. Finish it or stop it first.';
      return;
    }
    const steps = (rec.data.steps as Step[] | undefined) ?? [];
    if (step != null && (!steps[step] || steps[step]!.done)) step = null;
    this.lastTaskId = taskId;
    const times = currentTimes();
    const target = plannedFor(rec.data as any, step, times.minutes, times.learned);
    this.finished = null; this.stuck = false;
    this.note = this.idleNote();
    this.commit(newRun(taskId, step, target.minutes, Date.now()));
    this.open = true;
  }
  /** What the "Start" buttons call: the task's first open step, or the whole task when it has none. */
  beginTask(taskId: string) {
    const rec = app.store.get(taskId);
    if (!rec) return;
    this.begin(taskId, firstOpenStep(rec.data.steps as Step[] | undefined));
  }

  // ---- the run ----
  private commit(r: Run | null) {
    this.run = r;
    this.now = Date.now();
    if (r) this.startTicker(); else this.stopTicker();
    // a running countdown schedules its chime; anything else (paused, stopped, finished, off) cancels it
    if (r && r.since != null && this.sound) chime.arm(leftMs(r, this.now)); else chime.disarm();
    this.save();
    this.retitle();
  }
  private save() {
    try {
      if (this.run) localStorage.setItem(STORE_KEY, serialize(this.run.since != null ? { ...this.run, touched: Date.now() } : this.run));
      else localStorage.removeItem(STORE_KEY);
    } catch { /* storage not available: the run just does not survive a reload */ }
  }
  private startTicker() {
    if (this.handle) return;
    this.handle = setInterval(() => this.tick(), 1000);
  }
  private stopTicker() { if (this.handle) { clearInterval(this.handle); this.handle = null; } }
  private tick() {
    this.now = Date.now();
    const r = this.run;
    if (!r) return;
    const rec = app.store.get(r.taskId);
    if (!rec || rec.deleted_at) { this.commit(null); this.open = false; this.stuck = false; app.toast('The task for your focus is gone, so the timer was stopped.'); return; }
    if (r.since != null && isTimeUp(r, this.now)) {
      // the countdown reached zero: stop counting at the planned time and say so, once
      this.run = pause(r, this.now);
      this.note = 'Time’s up. Need 10 more minutes, or are you done?';
      if (this.sound) chime.timeUp();
      this.save();
    } else if (r.since != null && ++this.beats % 5 === 0) this.save();
    this.retitle();
  }
  private retitle() {
    if (typeof document === 'undefined') return;
    const r = this.run;
    document.title = !r ? this.title : this.up ? 'Time’s up · Inès' : this.running ? `${this.clock} · Inès` : `Paused · Inès`;
  }

  playPause() {
    const r = this.run;
    if (!r || this.up) return;
    const now = Date.now();
    this.now = now;
    if (this.sound) chime.unlock(); // pressing Start or Resume is the tap that lets the browser play sound later
    if (isRunning(r, now)) { this.commit(pause(r, now)); this.note = 'Paused. The time so far is kept.'; }
    else { this.commit(play(r, now)); this.note = this.idleNote(); }
  }
  plusTen() {
    const r = this.run;
    if (!r) return;
    const wasUp = this.up;
    this.commit(addTime(r, ADD_MINUTES, Date.now()));
    this.note = wasUp ? `Added ${ADD_MINUTES} minutes. The countdown is running.` : `Added ${ADD_MINUTES} minutes.`;
  }
  /** The switch in the focus window and in Settings. Turning it on is a tap, so it unlocks the audio. */
  setSound(on: boolean) {
    this.sound = on;
    try { localStorage.setItem(chime.SOUND_KEY, on ? '1' : '0'); } catch { /* not saved: it lasts until the page is closed */ }
    if (on) chime.unlock();
    if (this.run) { this.commit(this.run); if (this.note === (on ? QUIET_NOTE : CHIME_NOTE)) this.note = this.idleNote(); }
  }
  /** Stop without saving anything. */
  stop() {
    if (!this.run) return;
    this.commit(null);
    this.open = false; this.stuck = false; this.finished = null;
    app.toast('Stopped. Nothing was saved.');
  }
  hide() { this.open = false; this.stuck = false; if (!this.run) this.finished = null; }
  show() { if (this.run || this.finished) this.open = true; }
  openStuck() {
    // Looking for help is not working time: pause, and say so.
    if (this.run && this.running) { this.commit(pause(this.run, Date.now())); this.note = 'Paused while you look at this.'; }
    this.stuck = true;
  }
  closeStuck() { this.stuck = false; }
  /** The task was parked or moved from the help panel: the run has no purpose any more. */
  resolvedElsewhere() { this.commit(null); this.stuck = false; this.open = false; }

  /** Finish: tick the step (or the task), keep the real time only if the timer was really used. */
  done() {
    const r = this.run;
    const rec = this.task;
    if (!r || !rec) { this.commit(null); this.open = false; return; }
    const took = tookMinutes(r, Date.now());
    const label = this.what;
    this.stuck = false;
    if (r.step != null) {
      const steps = this.steps;
      if (!steps[r.step]) { this.commit(null); this.open = false; return; }
      const nextSteps = steps.map((s, i) => (i === r.step ? { ...s, done: true, ...(took ? { took } : {}) } : s));
      app.store.update(rec.id, { steps: nextSteps }, 'Finish step');
      const nx = firstOpenStep(nextSteps, r.step) ?? firstOpenStep(nextSteps);
      this.commit(null);
      this.finished = {
        text: label, took, whole: false, repeatNote: null,
        next: nx != null ? { step: nx, text: nextSteps[nx]!.text } : null,
        askTask: nx == null && !rec.data.done_at
      };
      this.note = '';
    } else {
      const out = rec.data.done_at ? { next: null } : toggleTask(app.store, rec, app.todayIso, new Date().toISOString(), took ? { took } : {});
      this.commit(null);
      this.finished = { text: label, took, whole: true, next: null, askTask: false, repeatNote: out.next ? `The next one is planned for ${dayShort(out.next)}.` : null };
      this.note = '';
    }
  }
  /** After the last step: tick the task itself, because she chose to. */
  finishTask() {
    const id = this.finished ? this.lastTaskId : null;
    const rec = id ? app.store.get(id) : null;
    if (rec && !rec.data.done_at) toggleTask(app.store, rec, app.todayIso);
    this.finished = null;
    this.open = false;
  }
  startNext() {
    const f = this.finished;
    const id = this.lastTaskId;
    if (!f?.next || !id) return;
    this.finished = null;
    this.begin(id, f.next.step);
  }
  dismissFinished() { this.finished = null; this.open = false; }

  /** Pick up where a closed page left off. Nothing is shown if the run, the task or the step is gone. */
  resume() {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STORE_KEY); } catch { return; }
    const r = restore(raw, Date.now());
    if (!r) { if (raw) { try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ } } return; }
    const rec = app.store.get(r.taskId);
    const steps = (rec?.data.steps as Step[] | undefined) ?? [];
    const gone = !rec || rec.deleted_at || rec.data.done_at || (r.step != null && (!steps[r.step] || steps[r.step]!.done));
    if (gone) { try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ } return; }
    this.lastTaskId = r.taskId;
    this.note = r.spentMs > 0 ? 'Paused where you left off.' : this.idleNote();
    this.commit(r);
    this.open = true;
  }
}

export const focus = new FocusState();
export { leftWords };

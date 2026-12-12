// The soft chime for the end of a focus countdown.
//
// It is made with the browser's own audio (three gentle sine notes), so there is no sound file and nothing is downloaded.
// The chime is scheduled on the audio clock when a countdown starts, so a tab in the background (which browsers slow
// down) still chimes on time. If that did not play for some reason, the once-a-second ticker plays it as a fallback.
//
// Limits, honestly: browsers only allow sound after a tap, so the audio is unlocked when she presses Start or Resume.
// A phone that is locked, or a page the browser has put to sleep, may stay silent: the visual "Time's up" is always there.

export const SOUND_KEY = 'ines.focus.chime';

const NOTES = [523.25, 659.25, 783.99]; // C5, E5, G5
const GAP = 0.32; // seconds between notes
const RING = 1.6; // seconds each note rings
const PEAK = 0.14; // a gentle level
const LATE_MS = 1500; // the ticker only steps in if the scheduled chime is this late

type Ctx = AudioContext;
let ctx: Ctx | null = null;
let voices: { osc: OscillatorNode; gain: GainNode }[] = [];
let dueAt = 0; // wall-clock time the armed chime is due
let armed = false;
let fired = false;

function audioClass(): (typeof AudioContext) | null {
  if (typeof window === 'undefined') return null;
  return window.AudioContext ?? (window as any).webkitAudioContext ?? null;
}

/** Call from a tap (Start, Resume, the switch): browsers keep audio locked until then. Safe to call again. */
export function unlock(): void {
  try {
    const A = audioClass();
    if (!A) return;
    ctx ??= new A();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* no audio here: the chime just stays silent */ }
}

function ring(at: number): void {
  if (!ctx) return;
  const c = ctx;
  NOTES.forEach((freq, i) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    const t = at + i * GAP;
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(PEAK, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + RING);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + RING + 0.05);
    voices.push({ osc, gain });
    if (i === NOTES.length - 1) osc.onended = () => { fired = true; };
  });
}

function clear(): void {
  for (const v of voices) {
    try { v.osc.onended = null; v.osc.stop(); } catch { /* already stopped */ }
    try { v.osc.disconnect(); v.gain.disconnect(); } catch { /* already disconnected */ }
  }
  voices = [];
}

/** A countdown is running with `ms` left: schedule the chime for then. Replaces any earlier one. */
export function arm(ms: number): void {
  disarm();
  if (!ctx || ctx.state === 'closed') return;
  armed = true; fired = false;
  dueAt = Date.now() + Math.max(0, ms);
  ring(ctx.currentTime + Math.max(0, ms) / 1000);
}

/** Paused, stopped, finished or switched off: forget the scheduled chime. */
export function disarm(): void {
  clear();
  armed = false;
}

/** The ticker saw time run out. Plays the chime only if the scheduled one did not. */
export function timeUp(): void {
  if (!ctx) return;
  if (armed && (fired || Date.now() < dueAt + LATE_MS)) return;
  clear();
  armed = false; fired = true;
  ring(ctx.currentTime);
}

/** "Play it once", for the Settings page. */
export function test(): void {
  unlock();
  if (!ctx) return;
  // a test must not disturb a running countdown's chime: its voices are kept apart from the armed ones
  const armedVoices = voices;
  voices = [];
  const wasFired = fired;
  ring(ctx.currentTime);
  const own = voices;
  voices = armedVoices;
  fired = wasFired; // the test's last note must not count as the countdown's chime
  for (const v of own) if (v.osc.onended) v.osc.onended = null;
  window.setTimeout(() => { for (const v of own) { try { v.osc.disconnect(); v.gain.disconnect(); } catch { /* done */ } } }, (NOTES.length * GAP + RING + 0.2) * 1000);
}

export function isReady(): boolean { return !!ctx && ctx.state === 'running'; }

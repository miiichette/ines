<script lang="ts">
  import { SIGN_GLYPH, glyphOf, hasGlyph, norm360 } from '../core/stars';
  import type { Aspect } from '../core/stars';

  type P = { body: string; lon: number };
  let { points, asc = null, aspects = [], label }: { points: P[]; asc?: number | null; aspects?: Aspect[]; label: string } = $props();

  const C = 210, R1 = 196, R2 = 164, RA = 92;
  const LEVELS = [140, 120, 104];
  const rot = $derived(asc ?? 0); // the Ascendant sits at the left; with no Ascendant, 0° Aries does
  const rad = (lon: number) => ((180 + (norm360(lon) - rot)) * Math.PI) / 180;
  const at = (lon: number, r: number) => ({ x: C + r * Math.cos(rad(lon)), y: C - r * Math.sin(rad(lon)) });
  const num = (n: number) => Math.round(n * 10) / 10;

  /** Glyphs close together step inwards so they do not sit on top of each other. */
  const placed = $derived.by(() => {
    const sorted = points.slice().sort((a, b) => a.lon - b.lon);
    const last: number[] = [-999, -999, -999];
    return sorted.map((p) => {
      let lv = LEVELS.findIndex((_, i) => p.lon - last[i]! >= 9);
      if (lv < 0) lv = 0;
      last[lv] = p.lon;
      const g = at(p.lon, LEVELS[lv]!);
      const a = at(p.lon, R2);
      const b = at(p.lon, R2 - 7);
      return { ...p, lv, gx: g.x, gy: g.y, tx1: a.x, ty1: a.y, tx2: b.x, ty2: b.y, on: at(p.lon, RA) };
    });
  });
  const byName = $derived(new Map(placed.map((p) => [p.body, p])));
  const lines = $derived(aspects.flatMap((a) => {
    if (a.id === 'conjunction') return [];
    const p = byName.get(a.a), q = byName.get(a.b);
    return p && q ? [{ x1: p.on.x, y1: p.on.y, x2: q.on.x, y2: q.on.y, tense: a.id === 'square' || a.id === 'opposition' }] : [];
  }));
  const short = (n: string) => (n === 'Ascendant' ? 'Asc' : n === 'Midheaven' ? 'MC' : n.slice(0, 3));
</script>

<svg viewBox="-20 -20 460 460" role="img" aria-label={label} class="wheel">
  <circle cx={C} cy={C} r={R1} class="ring" />
  <circle cx={C} cy={C} r={R2} class="ring" />
  <circle cx={C} cy={C} r={RA} class="ring faint" />
  {#each SIGN_GLYPH as g, i (i)}
    {@const a = at(i * 30, R2)}
    {@const b = at(i * 30, R1)}
    {@const m = at(i * 30 + 15, (R1 + R2) / 2)}
    <line x1={num(a.x)} y1={num(a.y)} x2={num(b.x)} y2={num(b.y)} class="ring" />
    <text x={num(m.x)} y={num(m.y)} class="sign" text-anchor="middle" dominant-baseline="central">{g}</text>
  {/each}
  {#if asc !== null}
    {@const l = at(rot, R2)}
    {@const r = at(rot + 180, R2)}
    <line x1={num(l.x)} y1={num(l.y)} x2={num(r.x)} y2={num(r.y)} class="axis" />
  {/if}
  <g aria-hidden="true">
    {#each lines as l, i (i)}
      <line x1={num(l.x1)} y1={num(l.y1)} x2={num(l.x2)} y2={num(l.y2)} class="asp" class:tense={l.tense} />
    {/each}
  </g>
  {#each placed as p (p.body)}
    <line x1={num(p.tx1)} y1={num(p.ty1)} x2={num(p.tx2)} y2={num(p.ty2)} class="tick" />
    {#if hasGlyph(p.body)}
      <text x={num(p.gx)} y={num(p.gy)} class="glyph" text-anchor="middle" dominant-baseline="central">{glyphOf(p.body)}</text>
    {:else}
      <text x={num(p.gx)} y={num(p.gy)} class="pt" text-anchor="middle" dominant-baseline="central">{short(p.body)}</text>
    {/if}
  {/each}
</svg>

<style>
  .wheel { width: 100%; max-width: 34rem; height: auto; display: block; margin: 0 auto; }
  .ring { fill: none; stroke: var(--line); stroke-width: 1.2; }
  .ring.faint { stroke-opacity: 0.7; }
  .axis { stroke: var(--muted); stroke-width: 1; }
  .tick { stroke: var(--ink); stroke-width: 1.4; }
  .sign { fill: var(--muted); font-size: 19px; }
  .glyph { fill: var(--ink); font-size: 21px; }
  .pt { fill: var(--ink); font-size: 12px; font-weight: 700; }
  .asp { stroke: var(--accent); stroke-width: 1; opacity: 0.65; }
  .asp.tense { stroke: var(--muted); stroke-dasharray: 4 3; }
</style>

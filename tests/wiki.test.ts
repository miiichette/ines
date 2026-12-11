// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { WikiError, fetchCharacter, groupBasics, htmlToText, likeCandidates, normaliseHost, pageUrl, parseInfobox, parseRights, parseSearch, parseSections, pickSections, searchUrl, searchWiki } from '../src/lib/core/wiki';
import { validate } from '../src/lib/core/schemas';

const INFOBOX = `<div class="mw-parser-output"><aside class="portable-infobox">
<h2 class="pi-item pi-title">Sample Person</h2>
<div class="pi-item pi-data pi-item-spacing" data-source="height"><h3 class="pi-data-label">Height</h3><div class="pi-data-value">175 cm <small>(5'9")</small><sup class="reference"><a href="#x">[3]</a></sup></div></div>
<div class="pi-item pi-data" data-source="hair"><h3 class="pi-data-label">Hair</h3><div class="pi-data-value">White</div></div>
<div class="pi-item pi-data" data-source="empty"><h3 class="pi-data-label">Empty</h3><div class="pi-data-value">  </div></div>
</aside><p>Intro.</p></div>`;
const APPEARANCE = `<h2><span class="mw-headline" id="Appearance">Appearance</span><span class="mw-editsection">[edit]</span></h2>
<p>Sample is tall and wears a blindfold.<sup class="reference">[1]</sup> They have pale eyes.</p>
<table><tr><td>A table that must not show</td></tr></table>
<h3>Later</h3><p>Their hair is cropped.</p><script>alert(1)</script>`;
const PERSONALITY = `<h2><span class="mw-headline" id="Personality">Personality</span></h2>
<p>Sample likes sweet things and hates being told what to do. They are loyal to friends.</p>
<p>Sample enjoys teasing others! A calm person otherwise.</p>`;
const TRIVIA = `<h2><span class="mw-headline" id="Trivia">Trivia</span></h2><ul><li>Their favourite food is something sweet.</li><li>Their birthday is in winter.</li></ul>`;

function fake(overrides: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const fetcher = async (url: string) => {
    calls.push(url);
    const u = new URL(url);
    const q = u.searchParams;
    let body: unknown;
    if (q.get('list') === 'search') body = { query: { search: [{ title: 'Sample Person', wordcount: 900 }, { title: 'Sample Person/Synopsis', wordcount: 5000 }, { title: 'Sample Place', wordcount: 20 }] } };
    else if (q.get('meta') === 'siteinfo') body = { query: { rightsinfo: { text: 'CC-BY-SA', url: 'https://www.example.org/licensing' } } };
    else if (q.get('prop') === 'sections|revid') body = { parse: { revid: 777, sections: [{ index: '1', toclevel: 1, line: 'Appearance' }, { index: '2', toclevel: 1, line: 'Personality' }, { index: '3', toclevel: 1, line: 'Abilities &amp; Powers' }, { index: '4', toclevel: 1, line: 'Trivia' }] } };
    else if (q.get('prop') === 'text') body = { parse: { text: { '0': INFOBOX, '1': APPEARANCE, '2': PERSONALITY, '4': TRIVIA }[q.get('section')!] ?? '' } };
    else body = { error: { info: 'unknown' } };
    body = { ...(body as object), ...overrides };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  return { fetcher: fetcher as never, calls };
}

describe('wiki address', () => {
  it('accepts a host or a pasted address and returns the bare host', () => {
    expect(normaliseHost('Example.Fandom.com')).toBe('example.fandom.com');
    expect(normaliseHost('https://example.fandom.com/wiki/Main_Page')).toBe('example.fandom.com');
    expect(normaliseHost('  wiki.example.org ')).toBe('wiki.example.org');
  });
  it('refuses anything that is not a plain https wiki host', () => {
    for (const bad of ['', 'nodots', 'http://example.org', 'https://user:pw@example.org', 'example.org:8080', '127.0.0.1', '192.168.1.5', 'localhost', 'wiki.local', 'ex ample.org', 'javascript:alert(1)', 'https://-bad.example.org']) expect(normaliseHost(bad), bad).toBeNull();
  });
  it('builds addresses from the host and the name only, encoded', () => {
    const u = new URL(searchUrl('example.fandom.com', 'A & B=C'));
    expect(u.origin).toBe('https://example.fandom.com');
    expect(u.searchParams.get('srsearch')).toBe('A & B=C');
    expect(u.searchParams.get('origin')).toBe('*');
    expect(pageUrl('example.fandom.com', 'Sample Person (x)')).toBe('https://example.fandom.com/wiki/Sample_Person_(x)'.replace('(', '(').replace(')', ')'));
  });
});

describe('reading wiki answers', () => {
  it('search drops sub-pages and reports odd answers plainly', () => {
    expect(parseSearch({ query: { search: [{ title: 'A', wordcount: 3 }, { title: 'A/Synopsis', wordcount: 9 }] } })).toEqual([{ title: 'A', words: 3 }]);
    expect(() => parseSearch({ error: { info: 'bad' } })).toThrow(WikiError);
    expect(() => parseSearch({ nothing: true })).toThrow(/right address/);
  });
  it('finds the wanted sections even with entities and different wording', () => {
    const { sections, revid } = parseSections({ parse: { revid: 5, sections: [{ index: '1', toclevel: 1, line: '<span>Physical Appearance</span>' }, { index: '2', toclevel: 1, line: 'Personality and Relationships' }, { index: '3', toclevel: 2, line: 'Trivia' }] } });
    expect(revid).toBe(5);
    expect(pickSections(sections)).toEqual({ appearance: '1', personality: '2', trivia: '3' });
    expect(pickSections([{ index: '1', level: 1, line: 'Abilities' }])).toEqual({ appearance: null, personality: null, trivia: null });
  });
  it('reads the licence the wiki states, and only keeps web addresses', () => {
    expect(parseRights({ query: { rightsinfo: { text: 'CC-BY-SA', url: 'https://www.fandom.com/licensing' } } })).toEqual({ text: 'CC-BY-SA', url: 'https://www.fandom.com/licensing' });
    expect(parseRights({ query: { rightsinfo: { text: 'X', url: 'javascript:alert(1)' } } }).url).toBeNull();
    expect(parseRights({}).text).toMatch(/not stated/);
  });
});

describe('turning wiki HTML into plain text', () => {
  it('keeps paragraphs, drops references, tables, scripts and edit links', () => {
    const t = htmlToText(APPEARANCE);
    expect(t).toContain('Sample is tall and wears a blindfold. They have pale eyes.');
    expect(t).toContain('Later');
    expect(t).toContain('Their hair is cropped.');
    expect(t).not.toMatch(/table that must not show|alert|\[1\]|edit/);
    expect(t.split('\n\n').length).toBe(3);
  });
  it('drops the wiki\'s own error and reference blocks', () => {
    const html = '<p>Real text.</p><div class="mw-references-wrap"><ol class="references"><li>a note</li></ol></div><p><strong class="error">Cite error: Invalid &lt;ref&gt; tag</strong></p><span class="cite-error">↑ Cite error: Invalid &lt;ref&gt; tag</span>';
    expect(htmlToText(html)).toBe('Real text.');
  });
  it('never returns markup', () => {
    expect(htmlToText('<p>Hello <b>there</b> <img src=x onerror=alert(1)></p>')).toBe('Hello there');
  });
  it('reads infobox rows by their own labels, skipping empty ones and reference marks', () => {
    expect(parseInfobox(INFOBOX)).toEqual([{ k: 'Height', v: '175 cm (5\'9")' }, { k: 'Hair', v: 'White' }]);
  });
});

describe('likes and dislikes are only suggestions', () => {
  it('picks sentences that mention liking or disliking, once each, with where they came from', () => {
    const c = likeCandidates([
      { where: 'Personality', text: 'Sample likes sweet things and hates being told what to do. They are loyal to friends.\n\nSample enjoys teasing others! A calm person otherwise.' },
      { where: 'Trivia', text: 'Their favourite food is something sweet.\n\nSample likes sweet things and hates being told what to do.' }
    ]);
    expect(c.map((x) => x.where)).toEqual(['Personality', 'Personality', 'Trivia']);
    expect(c[0]!.text).toMatch(/^Sample likes sweet things/);
    expect(c.some((x) => /loyal/.test(x.text))).toBe(false);
  });
  it('is limited, and truncates very long sentences', () => {
    const many = Array.from({ length: 30 }, (_, i) => `Person number ${i} likes thing number ${i} very much.`).join(' ');
    expect(likeCandidates([{ where: 'Personality', text: many }]).length).toBe(12);
    const long = 'Sample likes ' + 'x'.repeat(500) + '.';
    expect(likeCandidates([{ where: 'Trivia', text: long }])[0]!.text.length).toBeLessThanOrEqual(300);
  });
});

describe('fetching a character', () => {
  it('records the fetch date as the Paris date, not the UTC one', async () => {
    const { fetcher } = fake();
    const c = await fetchCharacter('example.fandom.com', 'Sample Person', fetcher, new Date('2026-12-11T23:30:00Z'));
    expect(c.fetched).toBe('2026-12-12');
  });

  it('assembles basics, appearance, personality, licence and suggestions, and builds the page address itself', async () => {
    const { fetcher, calls } = fake();
    const hits = await searchWiki('example.fandom.com', 'Sample', fetcher);
    expect(hits.map((h) => h.title)).toEqual(['Sample Person', 'Sample Place']);
    const c = await fetchCharacter('example.fandom.com', 'Sample Person', fetcher, new Date('2026-12-11T10:00:00Z'));
    expect(c).toMatchObject({ host: 'example.fandom.com', title: 'Sample Person', url: 'https://example.fandom.com/wiki/Sample_Person', revid: 777, fetched: '2026-12-11', license: 'CC-BY-SA', licenseUrl: 'https://www.example.org/licensing', missing: [] });
    expect(c.basics.map((b) => b.k)).toEqual(['Height', 'Hair']);
    expect(c.appearance).toMatch(/blindfold/);
    expect(c.personality).toMatch(/sweet things/);
    expect(c.candidates.map((x) => x.where)).toContain('Trivia');
    expect(calls.every((u) => u.startsWith('https://example.fandom.com/api.php?'))).toBe(true);
  });
  it('says what the page lacked instead of failing', async () => {
    const f = (async (url: string) => {
      const q = new URL(url).searchParams;
      const body = q.get('prop') === 'sections|revid' ? { parse: { revid: 1, sections: [{ index: '1', toclevel: 1, line: 'Abilities' }] } } : q.get('meta') ? { query: { rightsinfo: { text: 'CC-BY-SA' } } } : { parse: { text: '<p>Only text</p>' } };
      return new Response(JSON.stringify(body));
    }) as never;
    const c = await fetchCharacter('example.fandom.com', 'Thin Page', f);
    expect(c.missing).toEqual(['an infobox', 'an Appearance section', 'a Personality section']);
    expect(c.basics).toEqual([]);
  });
  it('reports an unreachable wiki in plain words, and a wiki error as such', async () => {
    const down = (async () => { throw new TypeError('Failed to fetch'); }) as never;
    await expect(searchWiki('example.fandom.com', 'x', down)).rejects.toMatchObject({ kind: 'network' });
    const err = (async () => new Response(JSON.stringify({ error: { info: 'nope' } }))) as never;
    await expect(searchWiki('example.fandom.com', 'x', err)).rejects.toMatchObject({ kind: 'response' });
    const bad = (async () => new Response('<html>not json</html>', { status: 200 })) as never;
    await expect(searchWiki('example.fandom.com', 'x', bad)).rejects.toMatchObject({ kind: 'response' });
    const five = (async () => new Response('x', { status: 503 })) as never;
    await expect(searchWiki('example.fandom.com', 'x', five)).rejects.toMatchObject({ kind: 'response' });
  });
});

describe('character records', () => {
  it('accepts a bare original character and fills in sensible defaults', () => {
    expect(validate('character', { project: 'p', name: '  Rose  ' })).toMatchObject({ name: 'Rose', kind: 'original' });
  });
  it('refuses a nameless character and keeps unknown fields', () => {
    expect(() => validate('character', { project: 'p', name: '   ' })).toThrow(/name/);
    expect(validate('character', { project: 'p', name: 'A', later_field: 42 })).toMatchObject({ later_field: 42 });
  });
  it('keeps a wiki snapshot apart and lists with their origin', () => {
    const r = validate('character', { project: 'p', name: 'A', kind: 'canon', likes: [{ t: 'Tea', src: 'wiki' }, { t: 'Rain' }], wiki: { host: 'h.org', title: 'A', url: 'https://h.org/wiki/A', fetched: '2026-12-11' } }) as any;
    expect(r.likes.map((x: any) => x.src)).toEqual(['wiki', 'mine']);
    expect(r.wiki.license).toBe('');
  });
});

describe('infobox values with several entries', () => {
  const MULTI = `<aside>
<div class="pi-item pi-data" data-source="occupation"><h3 class="pi-data-label">Occupation</h3><div class="pi-data-value"><a href="/wiki/A">Sorcerer</a><br />Teacher</div></div>
<div class="pi-item pi-data" data-source="alias"><h3 class="pi-data-label">Alias</h3><div class="pi-data-value">The Strongest<p>Blindfolded <small>(By <a href="/wiki/M">Maki</a>)</small></p></div></div>
<div class="pi-item pi-data" data-source="relatives"><h3 class="pi-data-label">Relatives</h3><div class="pi-data-value"><a href="/wiki/Y">Yuta</a> <small><sub>(Cousin)</sub></small><br /><a href="/wiki/Z">Zed</a> <small><sub>(Ancestor)</sub></small></div></div>
<div class="pi-item pi-data" data-source="age"><h3 class="pi-data-label">Age</h3><div class="pi-data-value">28<sup class="reference">[3]</sup><p>29<sup class="reference">[4]</sup></p></div></div>
<div class="pi-item pi-data" data-source="things"><h3 class="pi-data-label">Things</h3><div class="pi-data-value"><ul><li>One</li><li>Two</li></ul></div></div>
</aside>`;
  it('keeps each value on its own line instead of gluing them together', () => {
    expect(parseInfobox(MULTI)).toEqual([
      { k: 'Occupation', v: 'Sorcerer\nTeacher' },
      { k: 'Alias', v: 'The Strongest\nBlindfolded (By Maki)' },
      { k: 'Relatives', v: 'Yuta (Cousin)\nZed (Ancestor)' },
      { k: 'Age', v: '28\n29' },
      { k: 'Things', v: 'One\nTwo' }
    ]);
  });
});

describe('groupBasics', () => {
  const b = (...ks: string[]) => ks.map((k) => ({ k, v: 'x' }));
  it('separates looks from profile facts and from debut and voice credits', () => {
    const g = groupBasics(b('Kanji', 'Rōmaji', 'Alias', 'Species', 'Birthday', 'Age', 'Gender', 'Height', 'Hair Color', 'Eye Color', 'Status', 'Relatives', 'Occupation', 'Affiliation', 'Grade', 'Manga Debut', 'Anime Debut', 'Japanese Voice', 'English Voice'));
    expect(g.physical.map((x) => x.k)).toEqual(['Height', 'Hair Color', 'Eye Color']);
    expect(g.credits.map((x) => x.k)).toEqual(['Manga Debut', 'Anime Debut', 'Japanese Voice', 'English Voice']);
    expect(g.profile.map((x) => x.k)).toEqual(['Kanji', 'Rōmaji', 'Alias', 'Species', 'Birthday', 'Age', 'Gender', 'Status', 'Relatives', 'Occupation', 'Affiliation', 'Grade']);
  });
  it('puts a label it does not recognise under profile, and loses nothing', () => {
    const all = b('Height', 'Zodiac', 'Played by', 'Blood type', 'Weight');
    const g = groupBasics(all);
    expect(g.profile.map((x) => x.k)).toEqual(['Zodiac', 'Blood type']);
    expect(g.physical.length + g.profile.length + g.credits.length).toBe(all.length);
  });
});

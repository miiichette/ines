// Looking up a canon character on a public MediaWiki site (Fandom and others).
//
// What leaves the browser: only the name the owner typed (search) and the page title they picked (fetch),
// sent to the wiki address the owner typed, exactly as if they had visited it. Nothing else.
// What comes back is turned into plain text; wiki HTML is never put on the page.
// Every function here is a pure helper or takes an injectable `fetcher`, so it can be tested without a network.

import { parisDate } from './dates';

export class WikiError extends Error {
  constructor(public kind: 'host' | 'network' | 'response' | 'missing', message: string) {
    super(message);
  }
}

/** Accept "example.fandom.com" or a pasted address; return the bare host, or null if it is not a plain https wiki host. */
export function normaliseHost(input: string): string | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(s) ? s : `https://${s}`);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return null;
    const h = u.hostname;
    if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h)) return null;
    if (/^\d+(\.\d+){3}$/.test(h)) return null; // an IP address, not a wiki
    if (/\.(local|localhost|internal|lan|home|test)$/.test(h)) return null;
    return h;
  } catch {
    return null;
  }
}

const api = (host: string, params: Record<string, string>) =>
  `https://${host}/api.php?` + new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params }).toString();

export const searchUrl = (host: string, name: string) => api(host, { action: 'query', list: 'search', srsearch: name, srnamespace: '0', srlimit: '8', srprop: 'wordcount' });
export const sectionsUrl = (host: string, title: string) => api(host, { action: 'parse', page: title, prop: 'sections|revid', redirects: '1' });
export const sectionUrl = (host: string, title: string, index: number | string) => api(host, { action: 'parse', page: title, section: String(index), prop: 'text', disablelimitreport: '1', redirects: '1' });
export const rightsUrl = (host: string) => api(host, { action: 'query', meta: 'siteinfo', siprop: 'rightsinfo' });

/** Public address of a page, built from the host and title (never from anything the wiki sent). */
export const pageUrl = (host: string, title: string) => `https://${host}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;

type Json = Record<string, any>;
function apiError(j: Json) {
  if (j && typeof j === 'object' && j.error) throw new WikiError('response', `The wiki answered with an error: ${String(j.error.info ?? j.error.code ?? 'unknown')}`.slice(0, 200));
}

export type SearchHit = { title: string; words: number };
/** Pages that match the name. Sub-pages ("Name/Synopsis") are left out: they are not the character's own page. */
export function parseSearch(j: Json): SearchHit[] {
  apiError(j);
  const list = j?.query?.search;
  if (!Array.isArray(list)) throw new WikiError('response', 'The wiki answered, but not in the way a wiki should. Is that the right address?');
  return list
    .filter((x) => x && typeof x.title === 'string' && !x.title.includes('/'))
    .map((x) => ({ title: x.title as string, words: Number.isFinite(x.wordcount) ? (x.wordcount as number) : 0 }));
}

export type Section = { index: string; level: number; line: string };
const plainLine = (s: string) => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
export function parseSections(j: Json): { revid: number | null; sections: Section[] } {
  apiError(j);
  const p = j?.parse;
  if (!p || !Array.isArray(p.sections)) throw new WikiError('response', 'The wiki answered, but not in the way a wiki should. Is that the right address?');
  return {
    revid: Number.isFinite(p.revid) ? p.revid : null,
    sections: p.sections.map((s: Json) => ({ index: String(s.index), level: Number(s.toclevel ?? s.level) || 1, line: plainLine(String(s.line ?? '')) }))
  };
}

/** Find the sections we care about by their titles. Returns the section index to fetch, or null. */
export function pickSections(sections: Section[]) {
  const find = (re: RegExp) => sections.find((s) => re.test(s.line.toLowerCase()))?.index ?? null;
  return {
    appearance: find(/^(physical )?appearance\b/),
    personality: find(/^personality\b/),
    trivia: find(/^trivia\b/)
  };
}

export function parseHtml(j: Json): string {
  apiError(j);
  const h = j?.parse?.text;
  if (typeof h !== 'string') throw new WikiError('response', 'The wiki answered, but not in the way a wiki should. Is that the right address?');
  return h;
}

export function parseRights(j: Json): { text: string; url: string | null } {
  const r = j?.query?.rightsinfo;
  const text = typeof r?.text === 'string' && r.text.trim() ? r.text.trim().slice(0, 200) : '';
  let url: string | null = null;
  if (typeof r?.url === 'string') { try { const u = new URL(r.url); if (u.protocol === 'https:' || u.protocol === 'http:') url = u.toString(); } catch { /* ignore */ } }
  return { text: text || 'licence not stated by the wiki', url };
}

const clean = (s: string) => s.replace(/\[(?:\d+|citation needed|note \d+)\]/gi, '').replace(/[ \s]+/g, ' ').trim();
const MAX_TEXT = 30000;

/** Wiki HTML to plain paragraphs. Uses the browser's parser on a detached document: nothing runs, nothing loads, nothing is shown as HTML. */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,noscript,.mw-editsection,sup.reference,.reference,.references,.mw-references-wrap,.cite-error,.error,table,figure,aside,.toc,.thumb,.gallery,h2').forEach((e) => e.remove());
  const out: string[] = [];
  doc.body.querySelectorAll('p,li,h3,h4,h5,blockquote').forEach((el) => {
    if (el.tagName === 'BLOCKQUOTE' && el.querySelector('p,li')) return; // its paragraphs are taken on their own
    const t = clean(el.textContent ?? '');
    if (t) out.push(t);
  });
  const text = out.length ? out.join('\n\n') : clean(doc.body.textContent ?? '');
  return text.slice(0, MAX_TEXT);
}

/** Facts from the page's infobox, as the wiki labels them. Works for any Fandom-style infobox, whatever the fandom. */
export function parseInfobox(html: string): { k: string; v: string }[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('sup.reference,.reference,script,style').forEach((e) => e.remove());
  const rows: { k: string; v: string }[] = [];
  doc.querySelectorAll('.pi-item.pi-data').forEach((row) => {
    const k = clean(row.querySelector('.pi-data-label')?.textContent ?? '');
    const v = valueLines(row.querySelector('.pi-data-value'));
    if (k && v && rows.length < 30) rows.push({ k: k.slice(0, 100), v: v.slice(0, 500) });
  });
  return rows;
}

/** An infobox value as separate lines. Wikis put several values in one cell, split by line breaks, paragraphs or list items;
 *  reading the cell as one string would glue them together ("SorcererTeacher"). */
function valueLines(cell: Element | null): string {
  if (!cell) return '';
  const copy = cell.cloneNode(true) as Element;
  copy.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
  copy.querySelectorAll('p,li,div,dd,dt').forEach((b) => { b.prepend('\n'); b.append('\n'); });
  return (copy.textContent ?? '').split('\n').map(clean).filter(Boolean).join('\n');
}

export type BasicsGroups = { physical: { k: string; v: string }[]; profile: { k: string; v: string }[]; credits: { k: string; v: string }[] };
const PHYSICAL_RE = /^(height|weight|hair|eyes?\b|eye\s|skin|build|body|complexion|figure|distinguishing|appearance)/i;
const CREDITS_RE = /(debut|first appearance|appearances?\b|voice|seiyuu|actor|actress|portrayed|played by|performed by|designed by|episode|chapter|volume)/i;
/** Sorts infobox facts for display: what they look like, who they are, and where they appear (debut chapters, voice cast).
 *  Done by label wording only, so it works for any wiki; a label it does not recognise goes under "profile". */
export function groupBasics(basics: { k: string; v: string }[]): BasicsGroups {
  const g: BasicsGroups = { physical: [], profile: [], credits: [] };
  for (const b of basics) (PHYSICAL_RE.test(b.k) ? g.physical : CREDITS_RE.test(b.k) ? g.credits : g.profile).push(b);
  return g;
}

const LIKE_RE = /\b(likes?|dislikes?|hates?|hated|loves?|loved|enjoys?|favou?rites?|fond of|despises?|detests?|can(?:no|')t stand|can't bear|cannot bear)\b/i;
export type Candidate = { text: string; where: string };
/** Sentences that mention liking or disliking something. A keyword match only: it can miss things and include wrong ones, so the owner decides. */
export function likeCandidates(parts: { where: string; text: string }[]): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const { where, text } of parts) {
    const sentences = text.split(/\n+/).flatMap((para) => para.split(/(?<=[.!?])\s+(?=[A-Z"“'‘(])/));
    for (const raw of sentences) {
      const s = raw.trim();
      if (s.length < 12 || !LIKE_RE.test(s)) continue;
      const t = s.length > 300 ? s.slice(0, 297).trimEnd() + '…' : s;
      const key = t.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ text: t, where });
      if (out.length >= 12) return out;
    }
  }
  return out;
}

export type WikiCharacter = {
  host: string; title: string; url: string; revid: number | null; fetched: string;
  license: string; licenseUrl: string | null;
  basics: { k: string; v: string }[]; appearance: string; personality: string; candidates: Candidate[];
  missing: string[];
};
export type Fetcher = (url: string, signal: AbortSignal) => Promise<Response>;
const defaultFetcher: Fetcher = (url, signal) => fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });

async function getJson(fetcher: Fetcher, url: string, ms = 15000): Promise<Json> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetcher(url, ctl.signal);
    if (!r.ok) throw new WikiError('response', `The wiki answered with status ${r.status}.`);
    try { return await r.json(); } catch { throw new WikiError('response', 'The wiki answered, but not in the way a wiki should. Is that the right address?'); }
  } catch (e) {
    if (e instanceof WikiError) throw e;
    throw new WikiError('network', 'Could not reach the wiki. It may be offline, the address may be wrong, or the wiki may not allow other sites to read it. You can still add the character by hand.');
  } finally {
    clearTimeout(timer);
  }
}

export async function searchWiki(host: string, name: string, fetcher: Fetcher = defaultFetcher): Promise<SearchHit[]> {
  return parseSearch(await getJson(fetcher, searchUrl(host, name)));
}

/** Fetch one character page: infobox, Appearance, Personality, and the sentences that may be likes or dislikes. */
export async function fetchCharacter(host: string, title: string, fetcher: Fetcher = defaultFetcher, now = new Date()): Promise<WikiCharacter> {
  const secs = parseSections(await getJson(fetcher, sectionsUrl(host, title)));
  const pick = pickSections(secs.sections);
  const [head, app, pers, triv, rights] = await Promise.all([
    getJson(fetcher, sectionUrl(host, title, 0)),
    pick.appearance ? getJson(fetcher, sectionUrl(host, title, pick.appearance)) : null,
    pick.personality ? getJson(fetcher, sectionUrl(host, title, pick.personality)) : null,
    pick.trivia ? getJson(fetcher, sectionUrl(host, title, pick.trivia)) : null,
    getJson(fetcher, rightsUrl(host)).catch(() => null)
  ]);
  const basics = parseInfobox(parseHtml(head));
  const appearance = app ? htmlToText(parseHtml(app)) : '';
  const personality = pers ? htmlToText(parseHtml(pers)) : '';
  const trivia = triv ? htmlToText(parseHtml(triv)) : '';
  const lic = rights ? parseRights(rights) : { text: 'licence not stated by the wiki', url: null };
  const missing: string[] = [];
  if (!basics.length) missing.push('an infobox');
  if (!pick.appearance) missing.push('an Appearance section');
  if (!pick.personality) missing.push('a Personality section');
  return {
    host, title, url: pageUrl(host, title), revid: secs.revid, fetched: parisDate(now),
    license: lic.text, licenseUrl: lic.url, basics, appearance, personality,
    candidates: likeCandidates([{ where: 'Personality', text: personality }, { where: 'Appearance', text: appearance }, { where: 'Trivia', text: trivia }]),
    missing
  };
}

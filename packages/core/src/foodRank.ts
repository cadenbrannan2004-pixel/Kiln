// Search relevance: filter to items that match every query word (typos tolerated), then rank everyday foods first.
// Same rules for saved foods (offline, instant) and for USDA / Open Food Facts results; exercises share the matcher.
import type { NewFood } from './foods';

export type RankableFood = Pick<NewFood, 'name' | 'brand' | 'source' | 'serving_g'>;

const STOP = new Set(['a', 'an', 'and', 'the', 'of', 'with', 'in', 'or', 'for']);

/** Same stem on both sides so plurals meet: eggs→egg, berries/berry→berrie, peaches→peach, potatoes→potato. */
function stem(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith('ies')) return w.slice(0, -1);
  if (/[^aeiou]y$/.test(w)) return `${w.slice(0, -1)}ie`;
  if (/(ch|sh|x|ss|o)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !/(ss|us)$/.test(w)) return w.slice(0, -1);
  return w;
}

/** Lower case, accents and punctuation dropped (`%` kept for "2%"). */
const tokens = (s: string): string[] =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, ' ')
    .split(' ')
    .filter((w) => w !== '');

/** Tokens with stop words dropped unless `keepStop`, stemmed. */
const words = (s: string, keepStop = false): string[] => tokens(s).filter((w) => keepStop || !STOP.has(w)).map(stem);

/** Last row of the optimal-string-alignment table: entry j is the edits from `a` to `b`'s first j letters (a swap of neighbours is one). */
function alignRow(a: string, b: string): number[] {
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2]! + 1);
      row.push(d);
    }
    before = prev;
    prev = row;
  }
  return prev;
}

/** Damerau-Levenshtein (optimal string alignment) distance: inserts, deletes, substitutions and adjacent swaps cost 1. */
export const editDistance = (a: string, b: string): number => alignRow(a, b).at(-1)!;

/** Fewest edits from `typed` to any start of `word`, so a half-typed word with a typo still meets it ("chike" → chicken: 1). */
export const prefixDistance = (typed: string, word: string): number => Math.min(...alignRow(typed, word));

/** Typos allowed in a query word: none up to 2 letters, 1 up to 5, 2 from 6, so short words don't match junk. */
const budget = (t: string) => (t.length <= 2 ? 0 : t.length <= 5 ? 1 : 2);

/** The word of `ws` a query word meets: 0 edits when one starts with it (the word is then `t`), else the closest within budget. */
function closest(t: string, ws: readonly string[]): { d: number; w: string } | null {
  if (ws.some((w) => w.startsWith(t))) return { d: 0, w: t };
  let best: { d: number; w: string } | null = null;
  for (const w of ws) {
    const d = prefixDistance(t, w);
    if (d <= budget(t) && (!best || d < best.d)) best = { d, w };
  }
  return best;
}

/** Query words: stop words dropped, unless that leaves none (someone still typing "or" → orange). Deduped. */
function queryWords(query: string): string[] {
  const meaningful = words(query);
  return [...new Set(meaningful.length ? meaningful : words(query, true))];
}

/**
 * Keeps and orders items by how well `text(item)` meets the query, typo tolerant. Items matching every query word as typed
 * (whole word or prefix, plurals folded) win outright: when any exist only they are kept. Otherwise items matching every word
 * through typos, else those matching any word. Order: more words matched, then fewer edits, then `score` (given the query with
 * each typo swapped for the word it met), then input order. A blank query keeps every item in order.
 */
export function rankByName<T>(items: readonly T[], query: string, text: (item: T) => string, score: (item: T, q: string[]) => number = () => 0): T[] {
  const q = queryWords(query);
  if (q.length === 0) return [...items];
  const all = items.map((item, i) => {
    const ws = words(text(item));
    const hits = q.map((t) => closest(t, ws));
    return {
      item,
      i,
      n: hits.filter(Boolean).length,
      edits: hits.reduce((sum, h) => sum + (h?.d ?? 0), 0),
      fixed: hits.map((h, k) => h?.w ?? q[k]!),
    };
  });
  const full = all.filter((c) => c.n === q.length);
  const typed = full.filter((c) => c.edits === 0);
  return (typed.length ? typed : full.length ? full : all.filter((c) => c.n > 0))
    .map((c) => ({ ...c, s: score(c.item, c.fixed) }))
    .sort((a, b) => b.n - a.n || a.edits - b.edits || b.s - a.s || a.i - b.i)
    .map((c) => c.item);
}

/**
 * The query with each word that meets nothing in `vocabulary` as typed swapped for the closest vocabulary word (within the
 * typo budget, never a stop word), lower case; null when nothing changes. For asking upstream again when a misspelled query finds nothing.
 */
export function correctQuery(query: string, vocabulary: readonly string[]): string | null {
  const vocab = [...new Set(vocabulary.flatMap(tokens).filter((w) => !STOP.has(w)))];
  const stems = vocab.map(stem);
  let changed = false;
  const out = tokens(query).map((t) => {
    const hit = STOP.has(t) ? null : closest(stem(t), stems);
    if (!hit || hit.d === 0) return t;
    changed = true;
    return vocab[stems.indexOf(hit.w)]!;
  });
  return changed ? out.join(' ') : null;
}

/** Everyday preparations and cuts: a small nudge up. */
const EVERYDAY = new Set(
  ['raw', 'fresh', 'cooked', 'grilled', 'roasted', 'baked', 'boiled', 'plain', 'whole', 'breast', 'fillet', 'lean', 'nonfat', '2%', 'greek', 'unsweetened', 'white', 'brown'].map(stem),
);

/** Baby food, offal, composites, regional and survey entries: pushed below everything ordinary unless typed. */
const NOISE = [
  'babyfood', 'baby food', 'infant', 'formula', 'giblets', 'gizzard', 'liver', 'heart', 'kidney', 'feet', 'neck', 'back',
  'skin only', 'separable fat', 'dehydrated', 'freeze dried', 'pickled', 'candied', 'imitation', 'restaurant', 'fast foods',
  'school lunch', 'usda commodity', 'alaska native', 'american indian', 'navajo', 'apache', 'hopi', 'shoshone', 'mre', 'dried powder',
].map((w) => words(w));

const hasRun = (ws: string[], run: string[]) => ws.some((_, i) => run.every((r, j) => ws[i + j] === r));
const prefixed = (ws: string[], t: string) => ws.some((w) => w.startsWith(t));

function score(item: RankableFood, q: string[], typed: string): number {
  const segs = item.name.split(',').map((seg) => words(seg));
  const name = segs.flat();
  const primary = words(item.name.replace(/,.*/s, ''));

  // Exact: the name, or its leading comma segments ("Banana, raw"; "Yogurt, Greek, …"), is the query.
  const want = new Set(q);
  const lead = new Set<string>();
  const exact = segs.some((seg) => {
    seg.forEach((w) => lead.add(w));
    return lead.size === want.size && [...want].every((w) => lead.has(w));
  });
  const tier = exact ? 100 : q.every((t) => prefixed(primary, t)) ? 60 : q.every((t) => prefixed(name, t)) ? 30 : 0;

  const brevity = -Math.min(25, (segs.length - 1) * 3 + name.length * 0.5);
  const everyday = name.filter((w) => EVERYDAY.has(w)).length * 3;
  const noisy = NOISE.some((p) => hasRun(name, p) && !typed.includes(p.join('')) && !(p[0] === 'kidney' && name.includes('bean')));
  return tier + brevity + everyday - (noisy ? 50 : 0) + (item.source === 'custom' ? 5 : 0);
}

/**
 * `rankByName` over name + brand (typos tolerated, see there), then food rules: exact names first, then the query in the main
 * segment, shorter names, everyday preparations; baby food, offal and the like sink unless typed. Same name + brand: first kept.
 */
export function rankFoodResults<T extends RankableFood>(items: readonly T[], query: string, options: { limit?: number } = {}): T[] {
  const ranked = rankByName(items, query, (item) => `${item.name} ${item.brand ?? ''}`, (item, q) => score(item, q, q.join('')));
  const seen = new Set<string>();
  const out = ranked.filter((item) => {
    const key = `${words(item.name).join(' ')}|${words(item.brand ?? '').join(' ')}`;
    return !seen.has(key) && !!seen.add(key);
  });
  return options.limit === undefined ? out : out.slice(0, options.limit);
}

// Food search relevance: filter to items that match every query word, then rank everyday foods first.
// Same rules for saved foods (offline, instant) and for USDA / Open Food Facts results.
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

/** Lower case, accents and punctuation dropped (`%` kept for "2%"), stop words dropped unless `keepStop`, stemmed. */
const words = (s: string, keepStop = false): string[] =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, ' ')
    .split(' ')
    .filter((w) => w !== '' && (keepStop || !STOP.has(w)))
    .map(stem);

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
 * Keeps items whose name or brand matches every query word (whole word or prefix, plurals folded); if none do, those
 * matching any word. Ranks exact names first, then the query in the main segment, shorter names, everyday preparations;
 * baby food, offal and the like sink unless typed. Ties keep input order (upstream popularity). Same name + brand: first kept.
 */
export function rankFoodResults<T extends RankableFood>(items: readonly T[], query: string, options: { limit?: number } = {}): T[] {
  // A query of only stop words is someone still typing ("or" → orange, "a" → apple): match it as typed.
  const meaningful = words(query);
  const q = [...new Set(meaningful.length ? meaningful : words(query, true))];
  const matches = (item: T) => q.filter((t) => prefixed(words(`${item.name} ${item.brand ?? ''}`), t)).length;

  let ranked: T[];
  if (q.length === 0) ranked = [...items];
  else {
    const counted = items.map((item, i) => ({ item, i, n: matches(item) }));
    const strict = counted.filter((c) => c.n === q.length);
    const typed = q.join('');
    ranked = (strict.length ? strict : counted.filter((c) => c.n > 0))
      .map((c) => ({ ...c, s: score(c.item, q, typed) }))
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .map((c) => c.item);
  }

  const seen = new Set<string>();
  const out = ranked.filter((item) => {
    const key = `${words(item.name).join(' ')}|${words(item.brand ?? '').join(' ')}`;
    return !seen.has(key) && !!seen.add(key);
  });
  return options.limit === undefined ? out : out.slice(0, options.limit);
}

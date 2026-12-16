import { expect, it } from 'vitest';

import { correctQuery, editDistance, prefixDistance, rankByName, type RankableFood, rankFoodResults } from './foodRank';

const f = (name: string, brand: string | null = null, source: RankableFood['source'] = 'usda'): RankableFood => ({
  name,
  brand,
  source,
  serving_g: null,
});
const names = (items: readonly RankableFood[], q: string, limit?: number) => rankFoodResults(items, q, { limit }).map((x) => x.name);

it('chicken: plain cuts first, liver / fast food / baby food last, unrelated dropped', () => {
  const items = [
    f('Chicken, liver, all classes, raw'),
    f('Fast foods, chicken sandwich, breaded'),
    f('Babyfood, dinner, chicken noodle'),
    f('Beef, ground, 90% lean meat / 10% fat, raw'),
    f('Chicken, broilers or fryers, breast, meat only, cooked, roasted'),
    f('Chicken, broilers or fryers, thigh, meat only, cooked, roasted'),
  ];
  const r = names(items, 'chicken');
  expect(r.slice(0, 2)).toEqual([
    'Chicken, broilers or fryers, breast, meat only, cooked, roasted',
    'Chicken, broilers or fryers, thigh, meat only, cooked, roasted',
  ]);
  expect(r).not.toContain('Beef, ground, 90% lean meat / 10% fat, raw');
  expect(r.slice(2)).toEqual(expect.arrayContaining(['Chicken, liver, all classes, raw', 'Babyfood, dinner, chicken noodle']));
});

it('chicken breast: a clean "Chicken breast" beats the long USDA composite; thighs drop out', () => {
  const items = [
    f('Chicken, broilers or fryers, breast, meat only, cooked, roasted'),
    f('Chicken, broilers or fryers, thigh, meat only, cooked, roasted'),
    f('Chicken breast, cooked', null, 'custom'),
    f('Breaded chicken breast nuggets', 'Perdue', 'off'),
  ];
  expect(names(items, 'chicken breast')).toEqual([
    'Chicken breast, cooked',
    'Breaded chicken breast nuggets',
    'Chicken, broilers or fryers, breast, meat only, cooked, roasted',
  ]);
});

it('egg and eggs rank the same: whole egg first, eggplant and baby food after', () => {
  const items = [f('Babyfood, egg yolks'), f('Eggplant, raw'), f('Egg, yolk, raw, fresh'), f('Egg, whole, raw, fresh'), f('Eggnog')];
  const egg = names(items, 'egg');
  expect(egg[0]).toBe('Egg, whole, raw, fresh');
  expect(egg.at(-1)).toBe('Babyfood, egg yolks');
  expect(names(items, 'eggs')).toEqual(egg);
  expect(names(items, '  EGGS! ')).toEqual(egg);
});

it('banana: the raw fruit first, baby food last', () => {
  const items = [f('Babyfood, fruit, bananas, strained'), f('Banana chips'), f('Bananas, raw'), f('Bread, banana, prepared')];
  const r = names(items, 'banana');
  expect(r[0]).toBe('Bananas, raw');
  expect(r.at(-1)).toBe('Babyfood, fruit, bananas, strained');
});

it('rice: cooked white rice before crackers, restaurant dishes demoted', () => {
  const items = [
    f('Restaurant, Chinese, fried rice, without meat'),
    f('Rice crackers'),
    f('Rice, white, long-grain, regular, enriched, cooked'),
    f('Ricotta cheese'),
  ];
  expect(names(items, 'rice')).toEqual(['Rice, white, long-grain, regular, enriched, cooked', 'Rice crackers', 'Restaurant, Chinese, fried rice, without meat']);
});

it('greek yogurt: word order does not matter; plain nonfat beats flavoured', () => {
  const items = [f('Yogurt, Greek, strawberry, nonfat'), f('Frozen yogurt, vanilla'), f('Yogurt, Greek, plain, nonfat'), f('Greek Yogurt', 'Chobani', 'off')];
  const r = names(items, 'greek yogurt');
  expect(r).toEqual(['Greek Yogurt', 'Yogurt, Greek, plain, nonfat', 'Yogurt, Greek, strawberry, nonfat']);
});

it('apple: fresh apples first; pineapple is not an apple', () => {
  const items = [f('Babyfood, apples, strained'), f('Pineapple, raw, all varieties'), f('Apple juice, unsweetened'), f('Apples, raw, with skin')];
  expect(names(items, 'apple')).toEqual(['Apples, raw, with skin', 'Apple juice, unsweetened', 'Babyfood, apples, strained']);
  expect(names(items, 'apples')[0]).toBe('Apples, raw, with skin');
});

it('oatmeal and peanut butter: the plain food beats foods made with it', () => {
  expect(names([f('Cookies, oatmeal, commercially prepared'), f('Oatmeal, cooked')], 'oatmeal')).toEqual(['Oatmeal, cooked', 'Cookies, oatmeal, commercially prepared']);
  const pb = [f('Candies, peanut butter cups'), f('Cookies, peanut butter'), f('Peanut butter, smooth style, with salt'), f('Peanuts, dry-roasted')];
  const r = names(pb, 'peanut butter');
  expect(r[0]).toBe('Peanut butter, smooth style, with salt');
  expect(r).toHaveLength(3); // plain peanuts have no "butter"
});

it('a demoted term the user typed is not demoted: chicken liver keeps (and leads with) liver', () => {
  const items = [f('Chicken, broilers or fryers, breast, meat only, raw'), f('Chicken, liver, all classes, raw'), f('Babyfood, chicken')];
  expect(names(items, 'chicken liver')).toEqual(['Chicken, liver, all classes, raw']);
  expect(names([f('Babyfood, cereal, rice'), f('Rice, white, cooked')], 'babyfood')).toEqual(['Babyfood, cereal, rice']);
});

it('kidney beans are not offal', () => {
  const items = [f('Bean salad, three-bean, canned, drained'), f('Beans, kidney, cooked'), f('Beef, kidney, raw')];
  expect(names(items, 'beans')).toEqual(['Beans, kidney, cooked', 'Bean salad, three-bean, canned, drained']);
  expect(names([f('Beef, kidney, raw'), f('Beef, ground, raw')], 'beef')).toEqual(['Beef, ground, raw', 'Beef, kidney, raw']);
});

it('berries and potatoes match across singular and plural', () => {
  expect(names([f('Strawberries, raw'), f('Blueberries, raw')], 'strawberry')).toEqual(['Strawberries, raw']);
  expect(names([f('Potato, baked'), f('Potatoes, mashed')], 'potatoes')).toEqual(['Potato, baked', 'Potatoes, mashed']);
  expect(names([f('Peach, raw'), f('Peaches, canned')], 'peaches')).toEqual(['Peach, raw', 'Peaches, canned']);
});

it('a brand matches too, ties keep upstream order, and near-duplicates collapse', () => {
  const items = [f('Hazelnut spread', 'Nutella', 'off'), f('Nutella', 'Ferrero', 'off'), f('Nutella', 'Ferrero', 'off'), f('nutella!', 'ferrero', 'off'), f('Nutella', null, 'off')];
  expect(rankFoodResults(items, 'nutella').map((x) => [x.name, x.brand])).toEqual([
    ['Nutella', 'Ferrero'],
    ['Nutella', null],
    ['Hazelnut spread', 'Nutella'],
  ]);
  const ties = [f('Granola bar', 'B', 'off'), f('Granola bar', 'A', 'off'), f('Granola bar', 'C', 'off')];
  expect(rankFoodResults(ties, 'granola').map((x) => x.brand)).toEqual(['B', 'A', 'C']);
});

it('prefixes match as you type, stop words are ignored', () => {
  expect(names([f('Chicken, roasted'), f('Chickpeas, cooked'), f('Beef')], 'chick')).toEqual(['Chicken, roasted', 'Chickpeas, cooked']);
  expect(names([f('Mac and cheese'), f('Cheese, cheddar')], 'mac and cheese')).toEqual(['Mac and cheese']);
});

it('a query of only stop words is still being typed: "or" finds oranges, "a" apples', () => {
  const items = [f('Pear'), f('Oranges, raw'), f('Orange juice'), f('Apple'), f('Almonds')];
  expect(names(items, 'or')).toEqual(['Oranges, raw', 'Orange juice']);
  expect(names(items, 'A')).toEqual(['Apple', 'Almonds']);
  expect(names(items, 'and the')).toEqual([]);
});

it('a custom food beats an equal USDA one', () => {
  expect(rankFoodResults([f('Oats, dry', null, 'usda'), f('Oats, home', null, 'custom')], 'oats').map((x) => x.source)).toEqual(['custom', 'usda']);
});

it('no strict match: fall back to partial matches; nothing at all: empty', () => {
  const items = [f('Chicken, roasted'), f('Rice, cooked'), f('Beef')];
  expect(names(items, 'chicken rice pilaf')).toEqual(['Chicken, roasted', 'Rice, cooked']);
  expect(names(items, 'zzz')).toEqual([]);
});

it('a blank query keeps the order (deduped); limit caps the result', () => {
  const items = [f('B'), f('A'), f('B'), f('C')];
  expect(names(items, '  ')).toEqual(['B', 'A', 'C']);
  expect(names(items, '', 2)).toEqual(['B', 'A']);
  expect(names([f('Rice, white'), f('Rice, brown'), f('Rice crackers')], 'rice', 1)).toEqual(['Rice, white']);
});

it('generic over the item type: extra fields survive', () => {
  const r = rankFoodResults([{ ...f('Banana'), id: 'x' }], 'banana');
  expect(r[0]?.id).toBe('x');
});

it('editDistance counts an adjacent swap as one edit (Damerau, optimal string alignment)', () => {
  expect(editDistance('protien', 'protein')).toBe(1);
  expect(editDistance('bnech', 'bench')).toBe(1);
  expect(editDistance('chiken', 'chicken')).toBe(1);
  expect(editDistance('kitten', 'sitting')).toBe(3);
  expect(editDistance('', 'abc')).toBe(3);
  expect(editDistance('same', 'same')).toBe(0);
});

it('prefixDistance: edits from a typed word to the closest start of a longer word', () => {
  expect(prefixDistance('chike', 'chicken')).toBe(1);
  expect(prefixDistance('avac', 'avocado')).toBe(1);
  expect(prefixDistance('chick', 'chicken')).toBe(0);
  expect(prefixDistance('rice', 'ricotta')).toBe(1);
  expect(prefixDistance('xyz', 'banana')).toBe(3);
});

it('typos find the closest food: chiken, bannana, avacado, yougurt, protien, chese, oatmael, brocoli', () => {
  const items = [
    f('Chicken breast, cooked'), f('Bananas, raw'), f('Avocados, raw'), f('Yogurt, Greek, plain, nonfat'),
    f('Protein bar'), f('Cheese, cheddar'), f('Oatmeal, cooked'), f('Broccoli, raw'), f('Rice, white, cooked'),
  ];
  const cases: [string, string][] = [
    ['chiken', 'Chicken breast, cooked'], ['bannana', 'Bananas, raw'], ['avacado', 'Avocados, raw'], ['yougurt', 'Yogurt, Greek, plain, nonfat'],
    ['protien', 'Protein bar'], ['chese', 'Cheese, cheddar'], ['oatmael', 'Oatmeal, cooked'], ['brocoli', 'Broccoli, raw'],
    ['chike', 'Chicken breast, cooked'], ['avac', 'Avocados, raw'], ['greeek yogurt', 'Yogurt, Greek, plain, nonfat'],
  ];
  for (const [q, want] of cases) expect(names(items, q), q).toEqual([want]);
});

it('edit budget grows with word length: none up to 2 letters, 1 up to 5, 2 from 6', () => {
  expect(names([f('Oats'), f('Ox tail')], 'ix')).toEqual([]);
  expect(names([f('Eggs, whole')], 'ehg')).toEqual(['Eggs, whole']);
  expect(names([f('Bacon')], 'bxcxn')).toEqual([]);
  expect(names([f('Chicken')], 'chxckxn')).toEqual(['Chicken']);
  expect(names([f('Chicken')], 'chxxxen')).toEqual([]);
});

it('prefix matches always beat typos: rice hides ricotta; a typo shows only when nothing matches as typed', () => {
  const items = [f('Ricotta cheese'), f('Rice, white, cooked')];
  expect(names(items, 'rice')).toEqual(['Rice, white, cooked']);
  expect(names(items, 'ricx')).toEqual(['Rice, white, cooked', 'Ricotta cheese']);
});

it('typos: fewer edits first, then the usual ranking (everyday first, noise last)', () => {
  expect(names([f('Chickpeas'), f('Chicken, roasted')], 'chickem')).toEqual(['Chicken, roasted', 'Chickpeas']); // 1 edit, then 2
  const chicken = [f('Babyfood, chicken'), f('Chicken, liver, raw'), f('Chicken, breast, roasted')];
  expect(names(chicken, 'chiken')).toEqual(['Chicken, breast, roasted', 'Chicken, liver, raw', 'Babyfood, chicken']);
  expect(names([f('Beef, liver, raw'), f('Beef, ground'), f('Beef, liver, fried')], 'beef livr')).toEqual(['Beef, liver, raw', 'Beef, liver, fried']);
});

it('more query words matched beats fewer, even through a typo', () => {
  const items = [f('Turkey breast, roasted'), f('Chicken breast, roasted'), f('Chicken thigh')];
  expect(names(items, 'chiken breast')).toEqual(['Chicken breast, roasted']);
  expect(names(items, 'chiken breast pilaf')).toEqual(['Chicken breast, roasted', 'Turkey breast, roasted', 'Chicken thigh']);
});

it('rankByName: exercises find through typos, prefix first, ties keep input order', () => {
  const ex = ['Barbell Bench Press', 'Back Squat', 'Deadlift', 'Dumbbell Bench Press', 'Front Squat', 'Romanian Deadlift'].map((name) => ({ name }));
  const r = (q: string) => rankByName(ex, q, (e) => e.name).map((e) => e.name);
  expect(r('bnech press')).toEqual(['Barbell Bench Press', 'Dumbbell Bench Press']);
  expect(r('sqaut')).toEqual(['Back Squat', 'Front Squat']);
  expect(r('deadlft')).toEqual(['Deadlift', 'Romanian Deadlift']);
  expect(r('squat')).toEqual(['Back Squat', 'Front Squat']);
  expect(r('')).toEqual(ex.map((e) => e.name));
  expect(r('zzzz')).toEqual([]);
});

it('correctQuery: swaps unmatched words for the closest word in the vocabulary, or null when nothing changes', () => {
  const vocab = ['Chicken breast, roasted', 'Yogurt, Greek, plain', 'Bananas, raw'];
  expect(correctQuery('chiken breast', vocab)).toBe('chicken breast');
  expect(correctQuery('greeek yogurt', vocab)).toBe('greek yogurt');
  expect(correctQuery('Bannana', vocab)).toBe('bananas');
  expect(correctQuery('chicken breast', vocab)).toBeNull(); // nothing to fix
  expect(correctQuery('zzzz', vocab)).toBeNull(); // nothing close
  expect(correctQuery('chiken zzzz', vocab)).toBe('chicken zzzz');
  expect(correctQuery('chiken and rice', vocab)).toBe('chicken and rice'); // stop words and unknown words stay
  expect(correctQuery('chickem', ['Chickpeas', 'Chicken'])).toBe('chicken'); // the closest word, not the first in reach
  // Stop words in the vocabulary are never a replacement, and never hide a real typo
  expect(correctQuery('tuna ind', ['Tuna, canned in water'])).toBeNull();
  expect(correctQuery('chiken org', ['Chicken or turkey, the best'])).toBe('chicken org');
  expect(correctQuery('chiken tha', ['Chicken or turkey, the best'])).toBe('chicken tha');
  expect(correctQuery('rice wit', ['Rice, white, with salt'])).toBe('rice white');
  expect(correctQuery('', vocab)).toBeNull();
});

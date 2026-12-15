import { expect, it } from 'vitest';

import { type RankableFood, rankFoodResults } from './foodRank';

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

import { beforeEach, expect, it, vi } from 'vitest';

import { food } from '../db/schema';
import { saveFood } from './foods';
import { clearFoodSearchCache, lookupBarcode, pickRemote, searchFoods } from './foodSearch';
import { type Db } from './rows';
import { testDb } from './test-db';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));
const invoke = vi.hoisted(() => vi.fn());
vi.mock('../db/supabase', () => ({ supabase: { functions: { invoke } } }));

const user = crypto.randomUUID();
const nutriments = { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 };
const offHit = (code: string, product_name: string) => ({ code, product_name, brands: ['xx:Ferrero'], nutriments });
const usdaFood = (fdcId: number, description: string) => ({
  fdcId,
  description,
  foodNutrients: [
    { nutrientNumber: '208', unitName: 'KCAL', value: 120 },
    { nutrientNumber: '203', unitName: 'G', value: 22 },
    { nutrientNumber: '205', unitName: 'G', value: 0 },
    { nutrientNumber: '204', unitName: 'G', value: 2.6 },
  ],
});
const ok = (data: unknown) => Promise.resolve({ data, error: null });

let db: Db;
beforeEach(() => {
  db = testDb();
  invoke.mockReset();
  clearFoodSearchCache();
  vi.useRealTimers();
});

it('searchFoods: local hits, then remote ones not already saved, from one GET', async () => {
  const saved = await saveFood(db, user, { source: 'usda', source_id: '171077', name: 'Chicken breast, roasted', brand: null, serving_g: null, kcal_100g: 165, protein_100g: 31, carbs_100g: 0, fat_100g: 3.6 });
  invoke.mockReturnValue(ok({ usda: { foods: [usdaFood(171077, 'Chicken breast, roasted'), usdaFood(171078, 'Chicken breast, raw')] }, off: { hits: [offHit('123', 'Chicken Breast Fillets'), { junk: true }] } }));

  const r = await searchFoods(db, ' chicken breast ');
  expect(invoke).toHaveBeenCalledWith('food-search?q=chicken+breast', { method: 'GET', timeout: 20000 });
  expect(r.offline).toBe(false);
  expect(r.local.map((f) => f.id)).toEqual([saved.id]);
  expect(r.remote.map((f) => [f.source, f.source_id, f.brand])).toEqual([
    ['usda', '171078', null],
    ['off', '123', 'Ferrero'],
  ]);
});

it('searchFoods: a rejected call or a function error gives offline with the local hits', async () => {
  const saved = await saveFood(db, user, { source: 'custom', source_id: null, name: 'Chicken salad', brand: null, serving_g: null, kcal_100g: 150, protein_100g: 12, carbs_100g: 5, fat_100g: 9 });
  invoke.mockRejectedValueOnce(new TypeError('Network request failed'));
  expect(await searchFoods(db, 'chicken')).toEqual({ local: [saved], remote: [], offline: true });
  invoke.mockResolvedValueOnce({ data: null, error: new Error('401') });
  expect((await searchFoods(db, 'chicken')).offline).toBe(true);
  invoke.mockResolvedValueOnce({ data: 'not json', error: null });
  expect((await searchFoods(db, 'chicken')).offline).toBe(true);
});

it('searchFoods: a null upstream just contributes nothing; too short or long a query stays local', async () => {
  invoke.mockReturnValue(ok({ usda: null, off: { hits: [offHit('123', 'Chicken')] } }));
  expect((await searchFoods(db, 'chicken')).remote).toHaveLength(1);
  invoke.mockClear();
  expect(await searchFoods(db, ' c ')).toEqual({ local: [], remote: [], offline: false });
  expect(await searchFoods(db, 'c'.repeat(101))).toEqual({ local: [], remote: [], offline: false });
  expect(invoke).not.toHaveBeenCalled();
});

it('searchFoods: remote results are ranked (everyday first, baby food last) and drop ones matching a local name + brand', async () => {
  await saveFood(db, user, { source: 'custom', source_id: null, name: 'Bananas, raw', brand: null, serving_g: null, kcal_100g: 89, protein_100g: 1, carbs_100g: 23, fat_100g: 0.3 });
  invoke.mockReturnValue(
    ok({
      usda: { foods: [usdaFood(1, 'Babyfood, fruit, bananas'), usdaFood(2, 'Bananas, raw'), usdaFood(3, 'Bananas, dehydrated, or banana powder'), usdaFood(4, 'Beef, ground')] },
      off: { hits: [offHit('9', 'Banana chips')] },
    }),
  );
  expect((await searchFoods(db, 'banana')).remote.map((f) => f.name)).toEqual(['Banana chips', 'Bananas, dehydrated, or banana powder', 'Babyfood, fruit, bananas']);
});

it('searchFoods: a query asked again (any case or spacing, or while in flight) reuses one request for 5 minutes', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  invoke.mockReturnValue(ok({ usda: { foods: [usdaFood(2, 'Bananas, raw')] }, off: { hits: [] } }));
  const [a, b] = await Promise.all([searchFoods(db, 'banana'), searchFoods(db, 'banana')]);
  expect(await searchFoods(db, ' BANANA ')).toEqual(a);
  expect(b).toEqual(a);
  expect(invoke).toHaveBeenCalledTimes(1);

  vi.setSystemTime(Date.now() + 5 * 60_000);
  await searchFoods(db, 'banana');
  expect(invoke).toHaveBeenCalledTimes(2);
});

it('searchFoods: an offline answer is not cached; the cache keeps the 50 newest queries', async () => {
  invoke.mockRejectedValueOnce(new TypeError('Network request failed'));
  expect((await searchFoods(db, 'banana')).offline).toBe(true);
  invoke.mockReturnValue(ok({ usda: { foods: [] }, off: { hits: [] } }));
  expect((await searchFoods(db, 'banana')).offline).toBe(false);
  expect(invoke).toHaveBeenCalledTimes(2);

  for (let i = 0; i < 50; i++) await searchFoods(db, `food ${i}`);
  expect(invoke).toHaveBeenCalledTimes(52);
  await searchFoods(db, 'food 49'); // still cached
  await searchFoods(db, 'banana'); // evicted: the oldest
  expect(invoke).toHaveBeenCalledTimes(53);
});

it('searchFoods: a typo upstream finds nothing for is asked again with the closest local words', async () => {
  await saveFood(db, user, { source: 'custom', source_id: null, name: 'Chicken breast, roasted', brand: null, serving_g: null, kcal_100g: 165, protein_100g: 31, carbs_100g: 0, fat_100g: 3.6 });
  invoke.mockImplementation((path: string) =>
    ok(path === 'food-search?q=chicken+breast' ? { usda: { foods: [usdaFood(171078, 'Chicken breast, raw')] }, off: { hits: [] } } : { usda: { foods: [] }, off: { hits: [] } }),
  );
  const r = await searchFoods(db, 'Chiken breast');
  expect(r.local.map((f) => f.name)).toEqual(['Chicken breast, roasted']); // local typo match, no wait
  expect(r.remote.map((f) => f.name)).toEqual(['Chicken breast, raw']);
  expect(r.offline).toBe(false);
  expect(invoke.mock.calls.map((c) => c[0])).toEqual(['food-search?q=Chiken+breast', 'food-search?q=chicken+breast']);

  await searchFoods(db, 'chiken breast'); // both answers cached
  expect(invoke).toHaveBeenCalledTimes(2);
});

it('searchFoods: no retry when upstream answered, nothing local is close, or the retry is offline', async () => {
  invoke.mockReturnValue(ok({ usda: { foods: [] }, off: { hits: [] } }));
  expect(await searchFoods(db, 'chiken')).toEqual({ local: [], remote: [], offline: false }); // no local words to correct with
  expect(invoke).toHaveBeenCalledTimes(1);

  await saveFood(db, user, { source: 'custom', source_id: null, name: 'Chicken', brand: null, serving_g: null, kcal_100g: 165, protein_100g: 31, carbs_100g: 0, fat_100g: 3.6 });
  invoke.mockReset();
  invoke.mockReturnValueOnce(ok({ usda: { foods: [] }, off: { hits: [] } })).mockRejectedValueOnce(new TypeError('Network request failed'));
  expect(await searchFoods(db, 'chickn')).toMatchObject({ remote: [], offline: false });
  expect(invoke).toHaveBeenCalledTimes(2);

  invoke.mockReset();
  invoke.mockReturnValue(ok({ usda: { foods: [usdaFood(5, 'Chicken nuggets')] }, off: { hits: [] } }));
  expect((await searchFoods(db, 'chikcen')).remote.map((f) => f.name)).toEqual(['Chicken nuggets']); // upstream fixed it itself
  expect(invoke).toHaveBeenCalledTimes(1);
});

it('lookupBarcode: found → saved, then the second lookup is local with no request', async () => {
  invoke.mockReturnValue(ok({ off: { status: 1, product: { ...offHit('3017624010701', 'Nutella'), brands: 'Ferrero' } } }));
  const first = await lookupBarcode(db, user, '3017624010701');
  expect(invoke).toHaveBeenCalledWith('food-search?barcode=3017624010701', { method: 'GET', timeout: 20000 });
  expect(first).toMatchObject({ offline: false, food: { source: 'off', source_id: '3017624010701', name: 'Nutella', brand: 'Ferrero' } });

  invoke.mockClear();
  const second = await lookupBarcode(db, user, '3017624010701');
  expect(second).toEqual(first);
  expect(invoke).not.toHaveBeenCalled();
  expect(await db.select().from(food)).toHaveLength(1);
  expect(await lookupBarcode(db, user, ' 3017624010701 ')).toEqual(first); // padded manual entry still hits the local row
  expect(invoke).not.toHaveBeenCalled();
});

it('lookupBarcode: a UPC-A matches its saved 12- or 13-digit form with no request', async () => {
  const off = { source: 'off' as const, name: 'Cola', brand: null, serving_g: null, kcal_100g: 42, protein_100g: 0, carbs_100g: 10.6, fat_100g: 0 };
  const thirteen = await saveFood(db, user, { ...off, source_id: '0049000028911' });
  const twelve = await saveFood(db, user, { ...off, source_id: '614141000036' });
  expect(await lookupBarcode(db, user, '049000028911')).toEqual({ food: thirteen, offline: false });
  expect(await lookupBarcode(db, user, '0614141000036')).toEqual({ food: twelve, offline: false });
  expect(invoke).not.toHaveBeenCalled();
});

it('lookupBarcode: a custom food saved with the barcode answers with no request', async () => {
  const mine = await saveFood(db, user, {
    source: 'custom',
    source_id: '20012345',
    name: 'Corner shop bar',
    brand: null,
    serving_g: 40,
    kcal_100g: 450,
    protein_100g: 8,
    carbs_100g: 55,
    fat_100g: 21,
  });
  expect(await lookupBarcode(db, user, '20012345')).toEqual({ food: mine, offline: false });
  expect(invoke).not.toHaveBeenCalled();
});

it('lookupBarcode: a code that is not 8-14 digits is "not found" with no request', async () => {
  for (const code of ['1234', '12ab5678', '', '123456789012345']) {
    expect(await lookupBarcode(db, user, code)).toEqual({ food: null, offline: false });
  }
  expect(invoke).not.toHaveBeenCalled();
});

it('lookupBarcode: not found → offline false; rejected or failed call → offline true', async () => {
  invoke.mockReturnValueOnce(ok({ off: { status: 0, status_verbose: 'product not found' } }));
  expect(await lookupBarcode(db, user, '3017624010799')).toEqual({ food: null, offline: false });
  invoke.mockRejectedValueOnce(new TypeError('Network request failed'));
  expect(await lookupBarcode(db, user, '3017624010799')).toEqual({ food: null, offline: true });
  invoke.mockResolvedValueOnce({ data: null, error: new Error('502') });
  expect(await lookupBarcode(db, user, '3017624010799')).toEqual({ food: null, offline: true });
  expect(await db.select().from(food)).toEqual([]);
});

it('pickRemote saves a remote result once', async () => {
  const f = { source: 'off' as const, source_id: '123', name: 'Chicken', brand: null, serving_g: null, kcal_100g: 110, protein_100g: 22, carbs_100g: 0, fat_100g: 2 };
  const a = await pickRemote(db, user, f);
  expect((await pickRemote(db, user, f)).id).toBe(a.id);
});

import { describe, expect, it } from 'vitest';

import { parseOffBarcode, parseOffProduct, parseOffSearch, parseUsdaFood, parseUsdaSearch } from './foods';

// Trimmed from real responses (OFF /api/v2/product/3017624010701, USDA /fdc/v1/foods/search).
const nutella = {
  code: '3017624010701',
  product_name: 'Nutella',
  brands: 'Ferrero',
  nutriments: { 'energy-kcal_100g': 539, 'energy-kj_100g': 2228, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 },
};
const off = (over: Record<string, unknown> = {}, nutriments: Record<string, unknown> = {}) => ({
  ...nutella,
  ...over,
  nutriments: { ...nutella.nutriments, ...nutriments },
});

const nutrient = (nutrientNumber: string, value: number, unitName = 'G') => ({ nutrientNumber, unitName, value });
const banana = {
  fdcId: 173944,
  description: 'Bananas, raw',
  dataType: 'SR Legacy',
  foodNutrients: [nutrient('205', 22.8), nutrient('208', 89, 'KCAL'), nutrient('203', 1.09), nutrient('204', 0.33)],
};
const chicken = (carbs: number) => ({
  fdcId: 2646170,
  description: 'Chicken, breast, boneless, skinless, raw',
  foodNutrients: [nutrient('204', 1.93), nutrient('203', 22.5), nutrient('205', carbs), nutrient('957', 106, 'KCAL'), nutrient('958', 112, 'KCAL')],
});

describe('parseOffProduct', () => {
  it('maps a real product', () => {
    expect(parseOffProduct(nutella)).toEqual({
      source: 'off', source_id: '3017624010701', name: 'Nutella', brand: 'Ferrero', serving_g: null,
      kcal_100g: 539, protein_100g: 6.3, carbs_100g: 57.5, fat_100g: 30.9,
    });
  });

  it('falls back to kJ, accepts numeric strings, takes the first brand', () => {
    const { 'energy-kcal_100g': _, ...noKcal } = nutella.nutriments;
    const f = parseOffProduct({ ...nutella, brands: 'A, B', nutriments: { ...noKcal, 'energy-kj_100g': 418.4, proteins_100g: '12.5' } });
    expect(f).toMatchObject({ protein_100g: 12.5, brand: 'A' });
    expect(f?.kcal_100g).toBeCloseTo(100, 10);
  });

  it('keeps a serving size only inside (0, 5000]', () => {
    expect(parseOffProduct(off({ serving_quantity: 160 }))?.serving_g).toBe(160);
    expect(parseOffProduct(off({ serving_quantity: '30' }))?.serving_g).toBe(30);
    expect(parseOffProduct(off({ serving_quantity: 0 }))?.serving_g).toBeNull();
    expect(parseOffProduct(off({ serving_quantity: 6000 }))?.serving_g).toBeNull();
    expect(parseOffProduct(off({ serving_quantity: 'one jar' }))?.serving_g).toBeNull();
  });

  it('gives a null brand when brands is empty or missing', () => {
    expect(parseOffProduct(off({ brands: ' ' }))?.brand).toBeNull();
    expect(parseOffProduct(off({ brands: undefined }))?.brand).toBeNull();
  });

  it('cuts names to 200 characters', () => {
    expect(parseOffProduct(off({ product_name: 'x'.repeat(250) }))?.name).toHaveLength(200);
  });

  it('drops a product missing a macro, a name, a code or any energy', () => {
    expect(parseOffProduct(off({}, { fat_100g: undefined }))).toBeNull();
    expect(parseOffProduct(off({ product_name: '' }))).toBeNull();
    expect(parseOffProduct(off({ code: undefined }))).toBeNull();
    expect(parseOffProduct(off({}, { 'energy-kcal_100g': undefined, 'energy-kj_100g': undefined }))).toBeNull();
    expect(parseOffProduct(off({}, { proteins_100g: 'n/a' }))).toBeNull();
  });

  it('drops a product outside the DB bounds', () => {
    expect(parseOffProduct(off({}, { proteins_100g: 120 }))).toBeNull();
    expect(parseOffProduct(off({}, { 'energy-kcal_100g': 1200 }))).toBeNull();
    expect(parseOffProduct(off({}, { fat_100g: -1 }))).toBeNull();
  });

  it('never throws on junk', () => {
    for (const junk of [null, undefined, 42, 'x', [], { nutriments: 'x' }]) expect(parseOffProduct(junk)).toBeNull();
  });
});

describe('parseOffBarcode', () => {
  it('unwraps a found product', () => {
    expect(parseOffBarcode({ status: 1, code: '3017624010701', product: nutella })?.name).toBe('Nutella');
  });

  it('is null when the product is not found or the envelope is junk', () => {
    expect(parseOffBarcode({ status: 0, status_verbose: 'product not found' })).toBeNull();
    expect(parseOffBarcode(null)).toBeNull();
  });
});

describe('parseOffSearch', () => {
  it('keeps the usable hits', () => {
    expect(parseOffSearch({ count: 2, hits: [nutella, off({}, { fat_100g: undefined })] })).toHaveLength(1);
  });

  it('reads search-API brand tags: first tag, language prefix dropped', () => {
    const [f] = parseOffSearch({ hits: [off({ brands: ['xx:Chobani', 'xx:Other'] })] });
    expect(f?.brand).toBe('Chobani');
    expect(parseOffSearch({ hits: [off({ brands: [] })] })[0]?.brand).toBeNull();
    expect(parseOffSearch({ hits: [off({ brands: [7] })] })[0]?.brand).toBeNull();
  });

  it('is empty for junk', () => {
    expect(parseOffSearch({ hits: 'x' })).toEqual([]);
    expect(parseOffSearch({ products: [nutella] })).toEqual([]);
    expect(parseOffSearch(null)).toEqual([]);
  });
});

describe('parseUsdaFood', () => {
  it('maps an SR Legacy food by nutrient number', () => {
    expect(parseUsdaFood(banana)).toEqual({
      source: 'usda', source_id: '173944', name: 'Bananas, raw', brand: null, serving_g: null,
      kcal_100g: 89, protein_100g: 1.09, carbs_100g: 22.8, fat_100g: 0.33,
    });
  });

  it('uses Atwater specific (958) energy when 208 is missing, then general (957)', () => {
    expect(parseUsdaFood(chicken(0))?.kcal_100g).toBe(112);
    const generalOnly = { ...chicken(0), foodNutrients: chicken(0).foodNutrients.filter((n) => n.nutrientNumber !== '958') };
    expect(parseUsdaFood(generalOnly)?.kcal_100g).toBe(106);
  });

  it('ignores an energy entry reported in kJ', () => {
    const kj = { ...banana, foodNutrients: [...banana.foodNutrients.filter((n) => n.nutrientNumber !== '208'), nutrient('208', 372, 'kJ')] };
    expect(parseUsdaFood(kj)).toBeNull();
  });

  it('rounds tiny negative carbs to 0 and drops real negatives', () => {
    expect(parseUsdaFood(chicken(-0.428))?.carbs_100g).toBe(0);
    expect(parseUsdaFood(chicken(-5))).toBeNull();
  });

  it('drops a food missing a macro, a name or an id', () => {
    expect(parseUsdaFood({ ...banana, foodNutrients: banana.foodNutrients.slice(1) })).toBeNull();
    expect(parseUsdaFood({ ...banana, description: '' })).toBeNull();
    expect(parseUsdaFood({ ...banana, fdcId: undefined })).toBeNull();
  });

  it('skips nutrient entries without a value', () => {
    const f = { ...banana, foodNutrients: [{ nutrientNumber: '203', unitName: 'G' }, ...banana.foodNutrients] };
    expect(parseUsdaFood(f)?.protein_100g).toBe(1.09);
  });

  it('never throws on junk', () => {
    for (const junk of [null, 'x', { fdcId: 1, description: 'a', foodNutrients: 'x' }]) expect(parseUsdaFood(junk)).toBeNull();
  });
});

describe('parseUsdaSearch', () => {
  it('keeps the usable foods', () => {
    expect(parseUsdaSearch({ totalHits: 3, foods: [banana, chicken(-0.428), chicken(-5)] })).toHaveLength(2);
  });

  it('is empty for junk', () => {
    expect(parseUsdaSearch({ foods: null })).toEqual([]);
    expect(parseUsdaSearch(undefined)).toEqual([]);
  });
});

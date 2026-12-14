import { describe, expect, it } from 'vitest';

import { convertBasis, type FoodText, per100, readFoodForm, textFromFood } from './foodValues';

const base: FoodText = { name: 'Oat bar', brand: '', serving: '', kcal: '380', protein: '10', carbs: '60', fat: '12' };

describe('per100', () => {
  it('turns a per-serving value into per 100 g', () => {
    expect(per100(120, 30)).toBe(400);
    expect(per100(10, 30)).toBe(33.33); // rounded to 0.01
  });
});

describe('readFoodForm', () => {
  it('reads per-100 g values as they are', () => {
    expect(readFoodForm(base, '100g')).toEqual({
      errors: {},
      values: { name: 'Oat bar', brand: null, serving_g: null, kcal_100g: 380, protein_100g: 10, carbs_100g: 60, fat_100g: 12 },
    });
  });

  it('converts per-serving values with the serving size', () => {
    const r = readFoodForm({ ...base, brand: ' Acme ', serving: '30', kcal: '120', protein: '3', carbs: '18', fat: '3.6' }, 'serving');
    expect(r.errors).toEqual({});
    expect(r.values).toEqual({ name: 'Oat bar', brand: 'Acme', serving_g: 30, kcal_100g: 400, protein_100g: 10, carbs_100g: 60, fat_100g: 12 });
  });

  it('needs a name, and a serving size for per-serving values', () => {
    const r = readFoodForm({ ...base, name: '   ' }, '100g');
    expect(r.values).toBeUndefined();
    expect(r.errors).toEqual({ name: 'Enter a name.' });
    expect(readFoodForm(base, 'serving').errors).toEqual({ serving: 'Enter the serving size to use per-serving values.' });
  });

  it('flags values over the per-100 g bounds, in the basis they were typed in', () => {
    expect(readFoodForm({ ...base, protein: '120' }, '100g').errors).toEqual({ protein: 'Enter 0 to 100 g.' });
    expect(readFoodForm({ ...base, serving: '30', kcal: '400', protein: '3', carbs: '18', fat: '3.6' }, 'serving').errors).toEqual({
      kcal: 'That is more than 1,000 kcal per 100 g.',
    });
  });

  it('flags blank, negative and non-numeric values, and a bad serving', () => {
    expect(readFoodForm({ ...base, kcal: '', fat: '-1', carbs: 'abc', serving: '0' }, '100g').errors).toEqual({
      kcal: 'Enter a number, 0 or more.',
      carbs: 'Enter a number, 0 or more.',
      fat: 'Enter a number, 0 or more.',
      serving: 'Enter a serving above 0, up to 5,000 g.',
    });
  });

  it('caps name and brand at 200 characters', () => {
    const long = 'x'.repeat(201);
    expect(readFoodForm({ ...base, name: long, brand: long }, '100g').errors).toEqual({
      name: 'Use 200 characters or fewer.',
      brand: 'Use 200 characters or fewer.',
    });
  });
});

describe('convertBasis', () => {
  it('converts the typed values when the serving size is valid, and leaves the rest', () => {
    const t = { ...base, serving: '30', fat: '' };
    expect(convertBasis(t, '100g', 'serving')).toEqual({ ...t, kcal: '114', protein: '3', carbs: '18', fat: '' });
    expect(convertBasis({ ...t, kcal: '114' }, 'serving', '100g').kcal).toBe('380');
    expect(convertBasis(base, '100g', 'serving')).toBe(base); // no serving size: nothing to convert with
  });
});

describe('textFromFood', () => {
  it('fills the form from a saved food without rounding', () => {
    expect(
      textFromFood({ name: 'Rice', brand: null, serving_g: 150, kcal_100g: 130, protein_100g: 2.69, carbs_100g: 28.17, fat_100g: 0.28 }),
    ).toEqual({ name: 'Rice', brand: '', serving: '150', kcal: '130', protein: '2.69', carbs: '28.17', fat: '0.28' });
  });
});

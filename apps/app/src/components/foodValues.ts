import { type Food, foodSchema } from '@kiln/core';

/** What the four value fields mean: per 100 g (as stored) or per serving (converted with the serving size). */
export type Basis = '100g' | 'serving';

/** The food form as typed. */
export type FoodText = { name: string; brand: string; serving: string; kcal: string; protein: string; carbs: string; fat: string };
export type FoodErrors = Partial<Record<keyof FoodText, string>>;
export type FoodValues = Pick<Food, 'name' | 'brand' | 'serving_g' | 'kcal_100g' | 'protein_100g' | 'carbs_100g' | 'fat_100g'>;

type ValueKey = 'kcal' | 'protein' | 'carbs' | 'fat';
const VALUES: { key: ValueKey; field: 'kcal_100g' | 'protein_100g' | 'carbs_100g' | 'fat_100g'; max: string; unit: string }[] = [
  { key: 'kcal', field: 'kcal_100g', max: '1,000', unit: 'kcal' },
  { key: 'protein', field: 'protein_100g', max: '100', unit: 'g' },
  { key: 'carbs', field: 'carbs_100g', max: '100', unit: 'g' },
  { key: 'fat', field: 'fat_100g', max: '100', unit: 'g' },
];

const round2 = (n: number) => Math.round(n * 100) / 100;
/** Empty text is NaN, not 0, so a blank field fails its check. */
const num = (text: string) => (text.trim() === '' ? NaN : Number(text.trim()));

/** A per-serving value as per 100 g: `value × 100 / serving_g`, rounded to 0.01. */
export const per100 = (value: number, servingG: number) => round2((value * 100) / servingG);
const perServing = (value100: number, servingG: number) => round2((value100 * servingG) / 100);

/** Checks the form against `foodSchema` and returns per-100 g values, or the errors to show by field. */
export function readFoodForm(t: FoodText, basis: Basis): { values?: FoodValues; errors: FoodErrors } {
  const errors: FoodErrors = {};
  const name = t.name.trim();
  const brand = t.brand.trim() || null;
  if (name === '') errors.name = 'Enter a name.';
  else if (!foodSchema.shape.name.safeParse(name).success) errors.name = 'Use 200 characters or fewer.';
  if (!foodSchema.shape.brand.safeParse(brand).success) errors.brand = 'Use 200 characters or fewer.';

  const serving = t.serving.trim() === '' ? null : num(t.serving);
  if (!foodSchema.shape.serving_g.safeParse(serving).success) errors.serving = 'Enter a serving above 0, up to 5,000 g.';
  else if (basis === 'serving' && serving === null) errors.serving = 'Enter the serving size to use per-serving values.';

  const values: Partial<FoodValues> = { name, brand, serving_g: serving };
  for (const v of VALUES) {
    const typed = num(t[v.key]);
    if (!(typed >= 0)) {
      errors[v.key] = 'Enter a number, 0 or more.';
      continue;
    }
    if (basis === 'serving' && errors.serving) continue; // can't convert yet; the serving field says why
    const stored = basis === 'serving' ? per100(typed, serving as number) : typed;
    if (!foodSchema.shape[v.field].safeParse(stored).success) {
      errors[v.key] = basis === 'serving' ? `That is more than ${v.max} ${v.unit} per 100 g.` : `Enter 0 to ${v.max} ${v.unit}.`;
    }
    values[v.field] = stored;
  }
  return Object.keys(errors).length ? { errors } : { errors, values: values as FoodValues };
}

/** Re-expresses the typed values when the basis switches; with no valid serving size there is nothing to convert with. */
export function convertBasis(t: FoodText, from: Basis, to: Basis): FoodText {
  const serving = num(t.serving);
  if (from === to || !foodSchema.shape.serving_g.safeParse(serving).success) return t;
  const next = { ...t };
  for (const v of VALUES) {
    const n = num(t[v.key]);
    if (n >= 0) next[v.key] = String(to === 'serving' ? perServing(n, serving) : per100(n, serving));
  }
  return next;
}

/** A saved food as form text, per 100 g, unrounded so an untouched field saves back unchanged. */
export function textFromFood(f: FoodValues): FoodText {
  return {
    name: f.name,
    brand: f.brand ?? '',
    serving: f.serving_g === null ? '' : String(f.serving_g),
    kcal: String(f.kcal_100g),
    protein: String(f.protein_100g),
    carbs: String(f.carbs_100g),
    fat: String(f.fat_100g),
  };
}

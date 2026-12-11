// Open Food Facts and USDA FoodData Central → food rows (without sync fields).
// Parse only the fields we read; an item that doesn't fit foodSchema's bounds is dropped, never guessed.
import { z } from 'zod';

import { foodSchema } from './schemas';

export const newFoodSchema = foodSchema.omit({ id: true, user_id: true, updated_at: true, deleted_at: true });
export type NewFood = z.infer<typeof newFoodSchema>;

/** Number or numeric string (OFF sends both); anything else becomes undefined. */
const num = z.union([z.number(), z.string().trim().min(1).pipe(z.coerce.number())]).optional().catch(undefined);

const finish = (f: Record<string, unknown>): NewFood | null => newFoodSchema.safeParse(f).data ?? null;

const offProduct = z.object({
  code: z.string().min(1),
  product_name: z.string().trim().min(1),
  // Product API: comma list ("Ferrero, Nutella"). Search API: taxonomy tags (["xx:Chobani"]), language prefix dropped.
  brands: z.union([z.string(), z.array(z.string()).transform((a) => (a[0] ?? '').replace(/^[a-z]{2}:/, ''))]).optional().catch(undefined),
  serving_quantity: num,
  nutriments: z.object({
    'energy-kcal_100g': num,
    'energy-kj_100g': num,
    proteins_100g: num,
    carbohydrates_100g: num,
    fat_100g: num,
  }),
});

export function parseOffProduct(raw: unknown): NewFood | null {
  const p = offProduct.safeParse(raw).data;
  if (!p) return null;
  const n = p.nutriments;
  const kj = n['energy-kj_100g'];
  const serving = p.serving_quantity;
  return finish({
    source: 'off',
    source_id: p.code,
    name: p.product_name.slice(0, 200),
    brand: p.brands?.split(',')[0]?.trim() || null,
    serving_g: serving !== undefined && serving > 0 && serving <= 5000 ? serving : null,
    kcal_100g: n['energy-kcal_100g'] ?? (kj === undefined ? undefined : kj / 4.184),
    protein_100g: n.proteins_100g,
    carbs_100g: n.carbohydrates_100g,
    fat_100g: n.fat_100g,
  });
}

/** `/api/v2/product/{code}` envelope; status 0 = not found. */
export function parseOffBarcode(raw: unknown): NewFood | null {
  const env = z.object({ status: z.literal(1), product: z.unknown() }).safeParse(raw).data;
  return env ? parseOffProduct(env.product) : null;
}

/** `search.openfoodfacts.org/search` response (`cgi/search.pl` now requires an OFF account). */
export function parseOffSearch(raw: unknown): NewFood[] {
  const hits = z.object({ hits: z.array(z.unknown()) }).safeParse(raw).data?.hits ?? [];
  return hits.map(parseOffProduct).filter((f) => f !== null);
}

const usdaFood = z.object({
  fdcId: z.number().int(),
  description: z.string().trim().min(1),
  foodNutrients: z.array(
    z.object({ nutrientNumber: z.string(), unitName: z.string(), value: z.number() }).optional().catch(undefined),
  ),
});

/** One `foods[]` item of `/fdc/v1/foods/search` (Foundation, SR Legacy). */
export function parseUsdaFood(raw: unknown): NewFood | null {
  const f = usdaFood.safeParse(raw).data;
  if (!f) return null;
  const value = (nutrientNumber: string, unit = 'G') =>
    f.foodNutrients.find((n) => n?.nutrientNumber === nutrientNumber && n.unitName.toUpperCase() === unit)?.value;
  // 208 = Energy; Foundation foods only carry Atwater specific (958) / general (957) factors.
  const kcal = value('208', 'KCAL') ?? value('958', 'KCAL') ?? value('957', 'KCAL');
  const carbs = value('205');
  return finish({
    source: 'usda',
    source_id: String(f.fdcId),
    name: f.description.slice(0, 200),
    brand: null,
    serving_g: null,
    kcal_100g: kcal,
    protein_100g: value('203'),
    // "Carbohydrate, by difference" comes out slightly negative for near-zero foods.
    carbs_100g: carbs !== undefined && carbs < 0 && carbs >= -1 ? 0 : carbs,
    fat_100g: value('204'),
  });
}

export function parseUsdaSearch(raw: unknown): NewFood[] {
  const foods = z.object({ foods: z.array(z.unknown()) }).safeParse(raw).data?.foods ?? [];
  return foods.map(parseUsdaFood).filter((f) => f !== null);
}

# 017 · Food normalizers (Open Food Facts + USDA)
Owner: claude   Branch: task/017-food-normalizers   Depends: —
Contract: pure functions in `packages/core/src/foods.ts`. They take the raw upstream JSON (`unknown`), zod-parse only the fields we read, and return `NewFood = Omit<Food, 'id' | 'user_id' | 'updated_at' | 'deleted_at'>`. Every result goes through `foodSchema` (minus sync fields), so a returned food always fits the DB bounds (card 014); an item that doesn't fit is dropped, never clamped up or guessed. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must), risk row "Food database gaps" in [§7](../PDR.md#7-risks).
- `parseOffProduct(raw)` → `NewFood | null`: `source: 'off'`, `source_id` = `code`, `name` = `product_name`, `brand` = first comma-separated `brands` entry (trimmed, `null` if empty), `serving_g` = `serving_quantity` when it is a number in (0, 5000], else `null`. Per 100 g: `energy-kcal_100g`, else `energy-kj_100g / 4.184`; `proteins_100g`, `carbohydrates_100g`, `fat_100g`. OFF sends numbers or numeric strings: accept both.
- `parseOffBarcode(raw)` → `NewFood | null`: the `/api/v2/product/{code}` envelope; `status !== 1` → `null`.
- `parseOffSearch(raw)` → `NewFood[]`: `products[]` from `cgi/search.pl?json=1`, unusable items dropped.
- `parseUsdaFood(raw)` → `NewFood | null`: one `foods[]` item from `/fdc/v1/foods/search` (Foundation, SR Legacy). `source: 'usda'`, `source_id` = `String(fdcId)`, `name` = `description`, `brand: null`, `serving_g: null`. Nutrients by `nutrientNumber`: kcal `208` (unit `KCAL`), else `958`, else `957`; protein `203`, carbs `205`, fat `204`. USDA reports tiny negative carbs ("by difference"): values in [−1, 0) become 0.
- `parseUsdaSearch(raw)` → `NewFood[]`: `foods[]`, unusable items dropped.
- Unusable = missing name or code/fdcId, any of kcal/protein/carbs/fat missing, or outside the `foodSchema` bounds. Names over 200 characters are cut to 200, not dropped.
Files to touch: `packages/core/src/foods.ts` (new), `packages/core/src/foods.test.ts` (new), `packages/core/src/index.ts` (one `export *` line)
Do not touch: other `packages/core/src/*.ts`, `apps/**`, `supabase/**`
Acceptance:
- [x] OFF Nutella (`3017624010701`: 539 kcal, 6.3 p, 57.5 c, 30.9 f, brands "Ferrero", no `serving_quantity`) → those values, `brand: 'Ferrero'`, `serving_g: null`
- [x] OFF item with only `energy-kj_100g: 418.4` → `kcal_100g: 100`; string `"12.5"` protein → 12.5; `brands: "A, B"` → `'A'`; `serving_quantity: 160` → 160, `0` or `6000` → `null`
- [x] OFF item missing `fat_100g`, or with `proteins_100g: 120`, → `null`; a search with one good and one bad product returns one food
- [x] `parseOffBarcode` with `status: 0` (product not found) → `null`
- [x] USDA "Bananas, raw" (fdcId 173944: 208 = 89, 203 = 1.09, 205 = 22.8, 204 = 0.33) → those values, `source_id: '173944'`
- [x] USDA Foundation chicken breast with no `208` but `957` = 106 and `958` = 112 → `kcal_100g: 112`; carbs `-0.428` → 0; carbs `-5` → `null`
- [x] Non-object input, `null`, or a wrong-type `foods`/`products` returns `null`/`[]`, never throws
- [x] Branch coverage stays ≥ 95%; `pnpm check` green
Live check (fresh responses, 2026-12-11): OFF search "greek yogurt" 25/25 parsed, USDA "chicken breast" (Foundation + SR Legacy) 25/25 parsed, barcode 3017624010701 → Nutella 539/6.3/57.5/30.9. Core coverage 100% branches.

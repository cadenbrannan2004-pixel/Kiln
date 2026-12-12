import {
  entryMacros,
  type Food,
  type FoodLog,
  foodLogSchema,
  type Macros,
  type MealTemplate,
  type MealTemplateItem,
  mealTemplateItemSchema,
  type Meal,
  mealTemplateSchema,
} from '@kiln/core';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';

import { food, food_log, meal_template, meal_template_item } from '../db/schema';
import { insertLogs, type MealTarget, resolveMeal } from './log';
import { type Db, newSyncFields, now } from './rows';

// No db.transaction(): the expo driver's is sync-only and can't wrap awaited queries. Every row is
// zod-parsed before the first write, and each multi-row INSERT is one atomic SQLite statement.

export type TemplateItemInput = { food_id: string; grams: number };
export type MealTemplateView = { template: MealTemplate; items: { item: MealTemplateItem; food: Food }[]; macros: Macros };

function templateName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('a meal template needs a name');
  return trimmed;
}

export async function saveMealTemplate(db: Db, userId: string, name: string, items: TemplateItemInput[]): Promise<string> {
  if (items.length === 0) throw new Error('a meal template needs at least one item');
  const template = mealTemplateSchema.parse({ ...newSyncFields(userId), name: templateName(name) });
  const rows = items.map((i) => mealTemplateItemSchema.parse({ ...newSyncFields(userId), template_id: template.id, ...i }));
  // ponytail: two statements; a crash between them leaves an empty template, which list/log treat as "no items".
  await db.insert(meal_template).values(template);
  await db.insert(meal_template_item).values(rows);
  return template.id;
}

async function getTemplate(db: Db, id: string) {
  const [t] = await db.select().from(meal_template).where(and(eq(meal_template.id, id), isNull(meal_template.deleted_at))).limit(1);
  if (!t) throw new Error(`meal_template ${id} not found`);
  return t;
}

export async function renameMealTemplate(db: Db, id: string, name: string): Promise<MealTemplate> {
  const row = mealTemplateSchema.parse({ ...(await getTemplate(db, id)), name: templateName(name), updated_at: now() });
  await db.update(meal_template).set(row).where(eq(meal_template.id, id));
  return row;
}

/** Soft-deletes the template and its items. */
export async function deleteMealTemplate(db: Db, id: string): Promise<void> {
  const t = now();
  await db.update(meal_template).set({ deleted_at: t, updated_at: t }).where(eq(meal_template.id, id));
  await db
    .update(meal_template_item)
    .set({ deleted_at: t, updated_at: t })
    .where(and(eq(meal_template_item.template_id, id), isNull(meal_template_item.deleted_at)));
}

const itemsWithFood = (db: Db, templateIds: string[]) =>
  db
    .select({ item: meal_template_item, food })
    .from(meal_template_item)
    .leftJoin(food, eq(food.id, meal_template_item.food_id)) // deleted foods included, like the log
    .where(and(inArray(meal_template_item.template_id, templateIds), isNull(meal_template_item.deleted_at)));

/** Non-deleted templates by name, each with its items and summed macros. */
export async function listMealTemplates(db: Db): Promise<MealTemplateView[]> {
  const templates = await db.select().from(meal_template).where(isNull(meal_template.deleted_at)).orderBy(asc(meal_template.name));
  if (templates.length === 0) return [];
  const rows = await itemsWithFood(db, templates.map((t) => t.id));
  return templates.map((template) => {
    const items = rows
      .filter((r) => r.item.template_id === template.id)
      .map((r) => {
        if (!r.food) throw new Error(`meal_template_item ${r.item.id} references missing food ${r.item.food_id}`);
        return { item: r.item, food: r.food as Food };
      });
    const macros = items.reduce(
      (sum, { item, food: f }) => {
        const m = entryMacros(f, item.grams);
        return { kcal: sum.kcal + m.kcal, protein_g: sum.protein_g + m.protein_g, carbs_g: sum.carbs_g + m.carbs_g, fat_g: sum.fat_g + m.fat_g };
      },
      { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
    );
    return { template, items, macros };
  });
}

/** One food_log row per non-deleted item, into the target meal (new or existing). A template with no items throws. */
export async function logMealTemplate(
  db: Db,
  userId: string,
  templateId: string,
  target: MealTarget,
): Promise<{ logs: FoodLog[]; meal: Meal }> {
  await getTemplate(db, templateId);
  const items = await db
    .select()
    .from(meal_template_item)
    .where(and(eq(meal_template_item.template_id, templateId), isNull(meal_template_item.deleted_at)));
  if (items.length === 0) throw new Error(`meal_template ${templateId} has no items`);
  const m = await resolveMeal(db, userId, target);
  const logs = items.map((i) =>
    foodLogSchema.parse({ ...newSyncFields(userId), date: m.meal.date, meal_id: m.meal.id, food_id: i.food_id, grams: i.grams }),
  );
  await insertLogs(db, m, logs);
  return { logs, meal: m.meal };
}

/** Saves a meal's current entries (oldest first) as a template ("my usual breakfast"). Throws on an empty meal. */
export async function templateFromMeal(db: Db, userId: string, name: string, mealId: string): Promise<string> {
  const logs = await db
    .select()
    .from(food_log)
    .where(and(eq(food_log.meal_id, mealId), isNull(food_log.deleted_at)))
    .orderBy(asc(food_log.updated_at), asc(food_log.id));
  if (logs.length === 0) throw new Error(`meal ${mealId} has no entries`);
  return saveMealTemplate(db, userId, name, logs.map((l) => ({ food_id: l.food_id, grams: l.grams })));
}

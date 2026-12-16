import { e1rm } from './lifts';
import type { DatedSession } from './progress';
import type { Bodyweight, Exercise, Food, FoodLog, Meal } from './schemas';
import { formatClock, summarizeDay } from './totals';
import { kgToLb } from './units';

export type CsvCell = string | number | boolean | null | undefined;

/** A spreadsheet runs a cell starting with one of these as a formula (PDR §7). */
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(v: CsvCell): string {
  if (v === null || v === undefined) return '';
  // A finite number or a boolean can't be a formula; only text is neutralized.
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if (typeof v === 'boolean') return String(v);
  const s = FORMULA_START.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** RFC 4180: CRLF after every record, fields with `,` `"` CR or LF quoted, `"` doubled. */
export function toCsv(header: readonly string[], rows: readonly (readonly CsvCell[])[]): string {
  return [header, ...rows].map((r) => r.map(cell).join(',') + '\r\n').join('');
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** One row per live entry, by date then meal (numbered like Today); a soft-deleted food still counts. */
export function buildNutritionCsv({ meals, logs, foods }: { meals: Meal[]; logs: FoodLog[]; foods: Map<string, Food> }): string {
  const dates = [...new Set(logs.filter((l) => l.deleted_at === null).map((l) => l.date))].sort();
  const rows = dates.flatMap((date) =>
    summarizeDay(meals, logs, foods, date).meals.flatMap((m) =>
      m.entries.map((e) => [
        date, m.number, formatClock(m.meal.minute_of_day), e.food.name, e.food.brand, r2(e.log.grams),
        r2(e.macros.kcal), r2(e.macros.protein_g), r2(e.macros.carbs_g), r2(e.macros.fat_g),
      ]),
    ),
  );
  return toCsv(['date', 'meal_number', 'meal_time', 'food_name', 'brand', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g'], rows);
}

export function buildBodyweightCsv(rows: Bodyweight[]): string {
  const live = rows.filter((r) => r.deleted_at === null).sort((a, b) => a.date.localeCompare(b.date) || Date.parse(a.updated_at) - Date.parse(b.updated_at));
  return toCsv(['date', 'kg', 'lb'], live.map((r) => [r.date, r2(r.kg), r2(kgToLb(r.kg))]));
}

/** Every live set of every live session (finished or not), by session start then set order; notes are the session's. */
export function buildWorkoutsCsv(sessions: DatedSession[], exercisesById: Map<string, Exercise>): string {
  const rows = sessions
    .filter((s) => s.session.deleted_at === null)
    .sort((a, b) => Date.parse(a.session.started_at) - Date.parse(b.session.started_at))
    .flatMap((s) =>
      s.sets
        .filter((x) => x.deleted_at === null)
        .sort((a, b) => a.position - b.position)
        .map((x, i) => {
          const ex = exercisesById.get(x.exercise_id);
          if (!ex) throw new Error(`workout_set ${x.id} references missing exercise ${x.exercise_id}`);
          return [
            s.date, s.session.id, ex.name, ex.primary_muscle, ex.equipment, i + 1, x.reps, r2(x.kg), r2(kgToLb(x.kg)),
            x.rpe, x.is_warmup, r2(e1rm(x.kg, x.reps)), s.session.notes,
          ];
        }),
    );
  return toCsv(
    ['date', 'session_id', 'exercise', 'primary_muscle', 'equipment', 'set_order', 'reps', 'kg', 'lb', 'rpe', 'is_warmup', 'e1rm_kg', 'notes'],
    rows,
  );
}

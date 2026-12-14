import type { Sex, Targets } from './schemas';

/** Mifflin-St Jeor resting energy, kcal/day. */
export function bmr({ sex, kg, heightCm, age }: { sex: Sex; kg: number; heightCm: number; age: number }): number {
  return 10 * kg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

// ponytail: only birth_year is stored, so this can be a year high before the birthday; store a birth date if it matters.
export function ageFromBirthYear(birthYear: number, today: string): number {
  return Number(today.slice(0, 4)) - birthYear;
}

/** The inverse of ageFromBirthYear: the birth year stored for someone `age` years old on `today`. */
export function birthYearFromAge(age: number, today: string): number {
  return Number(today.slice(0, 4)) - age;
}

export function tdee(bmrKcal: number, activityFactor: number): number {
  return bmrKcal * activityFactor;
}

/** Default split: protein 2.0 g/kg, fat 25% of kcal, carbs take the rest (never negative). */
export function macroSplit(kcal: number, kg: number): { protein_g: number; fat_g: number; carbs_g: number } {
  const protein = 2 * kg;
  const fatKcal = kcal * 0.25;
  const carbs = Math.max(0, (kcal - protein * 4 - fatKcal) / 4);
  return { protein_g: Math.round(protein), fat_g: Math.round(fatKcal / 9), carbs_g: Math.round(carbs) };
}

/** The target row in effect on `date`: latest effective_from ≤ date, tie → later updated_at. */
export function targetsForDate(rows: Targets[], date: string): Targets | undefined {
  let best: Targets | undefined;
  for (const row of rows) {
    if (row.deleted_at !== null || row.effective_from > date) continue;
    if (
      !best ||
      row.effective_from > best.effective_from ||
      (row.effective_from === best.effective_from && Date.parse(row.updated_at) > Date.parse(best.updated_at))
    ) {
      best = row;
    }
  }
  return best;
}

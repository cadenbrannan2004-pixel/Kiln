import { kgToLb, lbToKg, type UnitPref } from '@kiln/core';

/** A stored kg value in the user's unit, to two decimals so 1.25 kg steps survive ("225", "102.5", "11.25"). */
export const showWeight = (kg: number, unit: UnitPref) => String(Math.round((unit === 'lb' ? kgToLb(kg) : kg) * 100) / 100);

/** Text typed in the user's unit → kg. '' is null; undefined when it isn't a number in 0–2000 kg. */
export function parseWeight(text: string, unit: UnitPref): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  const kg = unit === 'lb' ? lbToKg(n) : n;
  return kg >= 0 && kg <= 2000 ? kg : undefined; // NaN fails both
}

/** The 2000 kg limit in the user's unit, for messages. */
export const weightLimit = (unit: UnitPref) => (unit === 'lb' ? '4409 lb' : '2000 kg');

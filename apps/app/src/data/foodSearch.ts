import { type Food, type NewFood, parseOffBarcode, parseOffSearch, parseUsdaSearch } from '@kiln/core';

import { supabase } from '../db/supabase';
import { findFoodBySource, saveFood, searchLocalFoods } from './foods';
import type { Db } from './rows';

// The food-search Edge Function returns raw upstream JSON; the core zod parsers normalize it here.
// Any network or function error (offline, 401, 5xx) is reported as `offline` and never thrown.

async function callFunction(query: string): Promise<{ usda?: unknown; off?: unknown } | null> {
  const { data, error } = await supabase.functions
    .invoke(`food-search?${query}`, { method: 'GET', timeout: 20000 })
    .catch(() => ({ data: null, error: true }));
  return error || data === null || typeof data !== 'object' ? null : data;
}

/** Local matches first, then remote ones not already saved locally. Remote needs 2–100 characters. */
export async function searchFoods(db: Db, q: string): Promise<{ local: Food[]; remote: NewFood[]; offline: boolean }> {
  const local = await searchLocalFoods(db, q);
  const term = q.trim();
  if (term.length < 2 || term.length > 100) return { local, remote: [], offline: false };

  const res = await callFunction(new URLSearchParams({ q: term }).toString());
  if (!res) return { local, remote: [], offline: true };
  const remote: NewFood[] = [];
  for (const f of [...parseUsdaSearch(res.usda), ...parseOffSearch(res.off)]) {
    if (f.source_id === null || !(await findFoodBySource(db, f.source, f.source_id))) remote.push(f);
  }
  return { local, remote, offline: false };
}

/** A UPC-A is 12 digits or the same code as an EAN-13 with a leading 0; scanners and OFF disagree on which. */
const barcodeForms = (code: string) =>
  code.length === 12 ? [code, `0${code}`] : code.length === 13 && code.startsWith('0') ? [code, code.slice(1)] : [code];

// ponytail: a UPC-E (8 digits) isn't expanded to its UPC-A, so it only matches a row saved under the same 8 digits.
/** A saved barcode (OFF, or a custom food made for it) answers offline with no request; otherwise fetch, save and return it. Not 8–14 digits → not found. */
export async function lookupBarcode(db: Db, userId: string, code: string): Promise<{ food: Food | null; offline: boolean }> {
  const barcode = code.trim();
  if (!/^\d{8,14}$/.test(barcode)) return { food: null, offline: false };
  for (const form of barcodeForms(barcode)) {
    const saved = (await findFoodBySource(db, 'off', form)) ?? (await findFoodBySource(db, 'custom', form));
    if (saved) return { food: saved, offline: false };
  }
  const res = await callFunction(new URLSearchParams({ barcode }).toString());
  if (!res) return { food: null, offline: true };
  const found = parseOffBarcode(res.off);
  return { food: found && (await saveFood(db, userId, found)), offline: false };
}

/** Saves a remote search result so it can be logged (and found offline next time). */
export const pickRemote = (db: Db, userId: string, f: NewFood): Promise<Food> => saveFood(db, userId, f);

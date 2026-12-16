import { correctQuery, type Food, type NewFood, parseOffBarcode, parseOffSearch, parseUsdaSearch, rankFoodResults } from '@kiln/core';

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

// Upstream results per query, so retyping or backspacing costs no request (OFF allows 10 searches a minute).
// The promise is stored, so a debounced search and an Enter for the same query share one request. Offline isn't kept.
const CACHE_MS = 5 * 60_000;
const CACHE_MAX = 50;
const cache = new Map<string, { at: number; remote: Promise<NewFood[] | null> }>();

export const clearFoodSearchCache = () => cache.clear();

function fetchRemote(term: string): Promise<NewFood[] | null> {
  const key = term.toLowerCase().replace(/\s+/g, ' ');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.remote;
  const remote = callFunction(new URLSearchParams({ q: term }).toString()).then((res) => {
    if (!res) cache.delete(key);
    return res && rankFoodResults([...parseUsdaSearch(res.usda), ...parseOffSearch(res.off)], term);
  });
  cache.delete(key); // re-insert at the end: Map order is age order
  cache.set(key, { at: Date.now(), remote });
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return remote;
}

const sameFood = (f: NewFood) => `${f.name.trim().toLowerCase()}|${(f.brand ?? '').trim().toLowerCase()}`;

/**
 * Local matches (typos tolerated), then ranked remote ones not already saved (same source id, or same name and brand).
 * Remote needs 2–100 characters. When upstream has nothing for a typo ("chiken breast"), it is asked once more with the
 * query spelled like the closest local foods; that second answer is cached under its own spelling.
 */
export async function searchFoods(db: Db, q: string): Promise<{ local: Food[]; remote: NewFood[]; offline: boolean }> {
  const local = await searchLocalFoods(db, q);
  const term = q.trim();
  if (term.length < 2 || term.length > 100) return { local, remote: [], offline: false };

  let found = await fetchRemote(term);
  if (!found) return { local, remote: [], offline: true };
  const fixed = found.length ? null : correctQuery(term, local.map((f) => f.name));
  if (fixed) found = (await fetchRemote(fixed)) ?? [];
  const shown = new Set(local.map(sameFood));
  const remote: NewFood[] = [];
  for (const f of found) {
    if (shown.has(sameFood(f)) || (f.source_id !== null && (await findFoodBySource(db, f.source, f.source_id)))) continue;
    remote.push(f);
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

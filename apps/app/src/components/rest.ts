/** Rest timer state. Time left always comes from the stored end instant, never a counter. */
export type Rest = { endAt: number; durationMs: number };

export const REST_PRESETS = [60, 90, 120, 180] as const;
export const DEFAULT_REST = 90;

export const startRest = (now: number, seconds: number): Rest => ({ endAt: now + seconds * 1000, durationMs: seconds * 1000 });

export const restLeft = (r: Rest, now: number) => Math.max(0, r.endAt - now);

/** The ring's fill, 1 at the start and 0 at the end. */
export const restRatio = (r: Rest, now: number) => (r.durationMs > 0 ? restLeft(r, now) / r.durationMs : 0);

/** Moves the end by `seconds` (±15); never before now. A finished rest that gets +15 s starts a fresh 15 s ring. */
export function adjustRest(r: Rest, now: number, seconds: number): Rest {
  const before = restLeft(r, now);
  const left = Math.max(0, before + seconds * 1000);
  return { endAt: now + left, durationMs: before > 0 ? Math.max(left, r.durationMs + seconds * 1000) : left };
}

/** mm:ss, rounding up so it shows 00:00 only once the rest is over. */
export function formatRest(ms: number) {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

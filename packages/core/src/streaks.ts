import { z } from 'zod';

// Dates are local calendar days as `YYYY-MM-DD`. `Date.parse` reads that form as UTC midnight, so the
// arithmetic below runs on whole UTC day numbers: no time zone or DST can shift a day.
const isoDate = z.iso.date();
const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const dayNumber = (date: string) => Date.parse(isoDate.parse(date)) / DAY_MS;
const fromDayNumber = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);
/** 0 = Monday … 6 = Sunday. */
const weekday = (n: number) => (new Date(n * DAY_MS).getUTCDay() + 6) % 7;

/** The calendar date `days` after `date` (negative goes back). */
export function addDays(date: string, days: number): string {
  return fromDayNumber(dayNumber(date) + days);
}

export type Streak = { current: number; longest: number; activeToday: boolean };

/**
 * Consecutive active days. `current` ends today, or yesterday while today isn't logged yet (a morning
 * check-in doesn't read 0), and is 0 once both are empty. Duplicates, malformed and future dates are ignored.
 */
export function computeStreak(activeDates: readonly string[], today: string): Streak {
  const t = dayNumber(today);
  const days = new Set(activeDates.filter((d) => isoDate.safeParse(d).success).map(dayNumber).filter((n) => n <= t));
  const activeToday = days.has(t);
  let current = 0;
  for (let n = activeToday ? t : t - 1; days.has(n); n--) current++;
  let longest = 0;
  let run = 0;
  let prev = Number.NaN;
  for (const n of [...days].sort((a, b) => a - b)) {
    run = n === prev + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = n;
  }
  return { current, longest, activeToday };
}

export type ConsistencyMode = 'month' | 'year';
export type DayCell = { date: string; count: number; level: 0 | 1 | 2 | 3; inRange: boolean };
export type ConsistencyGrid = {
  mode: ConsistencyMode;
  /** Mon–Sun weeks, oldest first. */
  weeks: DayCell[][];
  /** The week each month label sits over: the one holding the 1st (month mode: one label, week 0). */
  months: { week: number; label: string }[];
  /** Cells in range (this month, or the 52 weeks, up to today), how many are active, and their count sum. */
  days: number;
  activeDays: number;
  total: number;
};

const firstAndLast = (today: string) => {
  const [y, m] = today.split('-').map(Number) as [number, number];
  return { y, m, first: Date.UTC(y, m - 1, 1) / DAY_MS, last: Date.UTC(y, m, 0) / DAY_MS };
};

/**
 * The first (a Monday) and last (a Sunday) date the grid shows: month covers today's calendar month;
 * year is the 52 weeks ending with this one.
 */
export function gridRange(today: string, mode: ConsistencyMode): { from: string; to: string } {
  const t = dayNumber(today);
  if (mode === 'year') {
    const end = t + 6 - weekday(t);
    return { from: fromDayNumber(end - 52 * 7 + 1), to: fromDayNumber(end) };
  }
  const { first, last } = firstAndLast(today);
  return { from: fromDayNumber(first - weekday(first)), to: fromDayNumber(last + 6 - weekday(last)) };
}

const posInt = z.int().positive();
const thresholdsSchema = z.tuple([posInt, posInt, posInt]).refine(([a, b, c]) => a <= b && b <= c, 'thresholds must ascend');

/**
 * Day cells for the month or year view. A count reaches level 1, 2, 3 at `thresholds` (default 1, 2, 3:
 * meals a day). Days outside the range (another month, after today) keep count 0 and level 0.
 */
export function buildConsistencyGrid(
  countsByDate: Readonly<Record<string, number>>,
  today: string,
  mode: ConsistencyMode,
  thresholds: readonly [number, number, number] = [1, 2, 3],
): ConsistencyGrid {
  const [t1, t2, t3] = thresholdsSchema.parse(thresholds);
  const t = dayNumber(today);
  const { from, to } = gridRange(today, mode);
  const { y, m, first } = firstAndLast(today);
  const start = mode === 'month' ? first : dayNumber(from);

  const weeks: DayCell[][] = [];
  const months: ConsistencyGrid['months'] = mode === 'month' ? [{ week: 0, label: `${MONTHS[m - 1]} ${y}` }] : [];
  let days = 0;
  let activeDays = 0;
  let total = 0;
  for (let n = dayNumber(from), end = dayNumber(to); n <= end; n++) {
    const date = fromDayNumber(n);
    const inRange = n >= start && n <= t;
    const raw = countsByDate[date] ?? 0;
    const count = inRange && Number.isFinite(raw) && raw > 0 ? raw : 0;
    const level = count >= t3 ? 3 : count >= t2 ? 2 : count >= t1 ? 1 : 0;
    if (weekday(n) === 0) weeks.push([]);
    weeks.at(-1)!.push({ date, count, level, inRange });
    if (mode === 'year' && date.endsWith('-01')) months.push({ week: weeks.length - 1, label: MONTHS[Number(date.slice(5, 7)) - 1]! });
    days += inRange ? 1 : 0;
    activeDays += count > 0 ? 1 : 0;
    total += count;
  }
  return { mode, weeks, months, days, activeDays, total };
}

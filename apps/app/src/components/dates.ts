import { parseClock } from '@kiln/core';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

/** Shift a YYYY-MM-DD local calendar date by `deltaDays` without UTC drift. */
export function shiftDate(isoDate: string, deltaDays: number): string {
  const d = parseLocalDate(isoDate);
  d.setDate(d.getDate() + deltaDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDayHeading(isoDate: string, today: string): { title: string; subtitle: string } {
  const d = parseLocalDate(isoDate);
  const short = `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
  const long = `${WEEKDAYS_LONG[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
  if (isoDate === today) return { title: 'Today', subtitle: long };
  if (isoDate === shiftDate(today, -1)) return { title: 'Yesterday', subtitle: long };
  if (isoDate === shiftDate(today, 1)) return { title: 'Tomorrow', subtitle: long };
  return { title: short, subtitle: String(d.getFullYear()) };
}

/** Whole number with thousands separators, for display only ("1,042"). */
export function formatInt(value: number): string {
  return (Math.round(value) || 0).toLocaleString('en-US'); // || 0 drops -0
}

/** Display helper for remaining kcal/grams (negative values render as "over"). */
export function formatRemaining(value: number, unit: string): { text: string; over: boolean } {
  const rounded = Math.round(value);
  if (rounded < 0) return { text: `${formatInt(-rounded)}${unit} over`, over: true };
  return { text: `${formatInt(rounded)}${unit} left`, over: false };
}

/** "6:42 PM" for a minute of the day (0–1439). */
export function formatClock12(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Reads "18:30", "6:30 pm" or "7am" into a minute of the day; null when it isn't a real time. */
export function parseTimeInput(text: string): number | null {
  const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(text.trim());
  if (!match || (match[2] === undefined && !match[3])) return null;
  let h = Number(match[1]);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (meridiem === 'pm' ? 12 : 0);
  }
  try {
    return parseClock(`${String(h).padStart(2, '0')}:${match[2] ?? '00'}`);
  } catch {
    return null;
  }
}

/** The Monday-to-Sunday week that holds `isoDate`. */
export function weekOf(isoDate: string): string[] {
  const monday = shiftDate(isoDate, -((parseLocalDate(isoDate).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => shiftDate(monday, i));
}

/** A month (`month` 0–11) as Monday-first weeks of dates, padded with null. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const pad = (n: number) => String(n).padStart(2, '0');
  const first = `${year}-${pad(month + 1)}-01`;
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: days }, (_, i) => shiftDate(first, i)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** A day total in a narrow label: "—", "850", "1.2k". */
export function formatKcalShort(kcal: number): string {
  const k = Math.round(kcal);
  if (k <= 0) return '—';
  return k < 1000 ? String(k) : `${(k / 1000).toFixed(1)}k`;
}

export { parseLocalDate, MONTHS, WEEKDAYS };

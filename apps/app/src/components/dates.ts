const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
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
  if (isoDate === today) return { title: 'Today', subtitle: short };
  if (isoDate === shiftDate(today, -1)) return { title: 'Yesterday', subtitle: short };
  if (isoDate === shiftDate(today, 1)) return { title: 'Tomorrow', subtitle: short };
  return { title: short, subtitle: String(d.getFullYear()) };
}

/** Display helper for remaining kcal/grams (negative values render as "over"). */
export function formatRemaining(value: number, unit: string): { text: string; over: boolean } {
  const rounded = Math.round(value);
  if (rounded < 0) return { text: `${Math.abs(rounded)}${unit} over`, over: true };
  return { text: `${rounded}${unit} left`, over: false };
}

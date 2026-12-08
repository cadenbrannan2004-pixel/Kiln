import type { Bodyweight } from './schemas';

// `YYYY-MM-DD` parses as UTC midnight, so this is a whole UTC day number.
const dayNumber = (date: string) => Date.parse(date) / 86_400_000;

/**
 * One point per distinct entry date (ascending): the mean of every non-deleted entry
 * within the `days` calendar days ending on that date.
 */
export function movingAverage(rows: Bodyweight[], days = 7): { date: string; kg: number }[] {
  const live = rows.filter((r) => r.deleted_at === null);
  const dates = [...new Set(live.map((r) => r.date))].sort();
  // ponytail: O(dates × rows) scan; fine for one person's weigh-ins, use a sliding window if it ever shows in a profile.
  return dates.map((date) => {
    const end = dayNumber(date);
    const inWindow = live.filter((r) => dayNumber(r.date) > end - days && dayNumber(r.date) <= end);
    return { date, kg: inWindow.reduce((sum, r) => sum + r.kg, 0) / inWindow.length };
  });
}

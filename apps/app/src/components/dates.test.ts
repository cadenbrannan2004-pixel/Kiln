import { describe, expect, it } from 'vitest';

import {
  formatClock12,
  formatDayHeading,
  formatInt,
  formatKcalShort,
  formatRemaining,
  monthGrid,
  parseTimeInput,
  shiftDate,
  weekOf,
} from './dates';

describe('shiftDate', () => {
  it('shifts across month, year, and leap-day boundaries', () => {
    expect(shiftDate('2026-12-11', -1)).toBe('2026-12-10');
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftDate('2024-02-28', 1)).toBe('2024-02-29');
    expect(shiftDate('2024-03-01', -1)).toBe('2024-02-29');
  });
});

describe('formatDayHeading', () => {
  it('labels today, yesterday, tomorrow, and arbitrary dates', () => {
    expect(formatDayHeading('2026-12-11', '2026-12-11')).toEqual({ title: 'Today', subtitle: 'Friday, Dec 11' });
    expect(formatDayHeading('2026-12-10', '2026-12-11')).toEqual({ title: 'Yesterday', subtitle: 'Thursday, Dec 10' });
    expect(formatDayHeading('2026-12-12', '2026-12-11')).toEqual({ title: 'Tomorrow', subtitle: 'Saturday, Dec 12' });
    expect(formatDayHeading('2026-12-08', '2026-12-11')).toEqual({ title: 'Tue, Dec 8', subtitle: '2026' });
  });
});

describe('formatRemaining', () => {
  it('rounds to whole units and shows negative values as over', () => {
    expect(formatRemaining(420.4, ' kcal')).toEqual({ text: '420 kcal left', over: false });
    expect(formatRemaining(0, 'g')).toEqual({ text: '0g left', over: false });
    expect(formatRemaining(-0.2, 'g')).toEqual({ text: '0g left', over: false });
    expect(formatRemaining(-14.6, 'g')).toEqual({ text: '15g over', over: true });
    expect(formatRemaining(-120, ' kcal')).toEqual({ text: '120 kcal over', over: true });
  });
});

describe('formatInt', () => {
  it('rounds, groups thousands, and never shows -0', () => {
    expect(formatInt(1041.6)).toBe('1,042');
    expect(formatInt(-0.2)).toBe('0');
    expect(formatInt(-1240)).toBe('-1,240');
  });
});

describe('formatClock12', () => {
  it('shows a minute of the day as a 12-hour time', () => {
    expect(formatClock12(0)).toBe('12:00 AM');
    expect(formatClock12(7 * 60 + 5)).toBe('7:05 AM');
    expect(formatClock12(12 * 60)).toBe('12:00 PM');
    expect(formatClock12(18 * 60 + 42)).toBe('6:42 PM');
    expect(formatClock12(1439)).toBe('11:59 PM');
  });
});

describe('parseTimeInput', () => {
  it('reads 24-hour and 12-hour times into a minute of the day', () => {
    expect(parseTimeInput('18:30')).toBe(18 * 60 + 30);
    expect(parseTimeInput('0:05')).toBe(5);
    expect(parseTimeInput('6:30 pm')).toBe(18 * 60 + 30);
    expect(parseTimeInput(' 6:30PM ')).toBe(18 * 60 + 30);
    expect(parseTimeInput('12:15 am')).toBe(15);
    expect(parseTimeInput('12 pm')).toBe(12 * 60);
    expect(parseTimeInput('7am')).toBe(7 * 60);
  });

  it('rejects anything that is not a real time', () => {
    for (const bad of ['', '24:00', '7:60', '13 pm', '0 am', 'noon', '7:5', '18']) {
      expect(parseTimeInput(bad)).toBeNull();
    }
  });
});

describe('weekOf', () => {
  it('returns Monday to Sunday around a date, across a month edge', () => {
    expect(weekOf('2026-12-11')).toEqual([
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13',
    ]);
    expect(weekOf('2026-11-01')[0]).toBe('2026-10-26'); // a Sunday belongs to the week before
    expect(weekOf('2026-11-30')[6]).toBe('2026-12-06');
  });
});

describe('monthGrid', () => {
  it('lays a month out in Monday-first weeks, padding with null', () => {
    const dec = monthGrid(2026, 11);
    expect(dec[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(dec[dec.length - 1]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
    expect(dec.flat().filter(Boolean)).toHaveLength(31);
    expect(monthGrid(2027, 1).flat().filter(Boolean)).toHaveLength(28);
  });
});

describe('formatKcalShort', () => {
  it('fits a day total into a narrow label', () => {
    expect(formatKcalShort(0)).toBe('—');
    expect(formatKcalShort(850.4)).toBe('850');
    expect(formatKcalShort(1158)).toBe('1.2k');
    expect(formatKcalShort(2049)).toBe('2.0k');
  });
});

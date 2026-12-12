import { describe, expect, it } from 'vitest';

import { formatDayHeading, formatRemaining, shiftDate } from './dates';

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
    expect(formatDayHeading('2026-12-11', '2026-12-11')).toEqual({ title: 'Today', subtitle: 'Fri, Dec 11' });
    expect(formatDayHeading('2026-12-10', '2026-12-11')).toEqual({ title: 'Yesterday', subtitle: 'Thu, Dec 10' });
    expect(formatDayHeading('2026-12-12', '2026-12-11')).toEqual({ title: 'Tomorrow', subtitle: 'Sat, Dec 12' });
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

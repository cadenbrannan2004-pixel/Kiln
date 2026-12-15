import { lbToKg } from '@kiln/core';
import { expect, it } from 'vitest';

import { parseWeight, showWeight } from './weight';

it('showWeight keeps quarter-kilo steps and clean whole numbers', () => {
  expect(showWeight(11.25, 'kg')).toBe('11.25');
  expect(showWeight(1.25, 'kg')).toBe('1.25');
  expect(showWeight(102.5, 'kg')).toBe('102.5');
  expect(showWeight(100, 'kg')).toBe('100');
  expect(showWeight(lbToKg(52.5), 'lb')).toBe('52.5');
});

it('225 lb round-trips through kg', () => {
  const kg = parseWeight('225', 'lb')!;
  expect(kg).toBeCloseTo(102.058, 3);
  expect(showWeight(kg, 'lb')).toBe('225');
});

it('parseWeight: blank is null; out of range or not a number is undefined', () => {
  expect(parseWeight(' ', 'kg')).toBeNull();
  expect(parseWeight('11,25', 'kg')).toBe(11.25);
  expect(parseWeight('2000.01', 'kg')).toBeUndefined();
  expect(parseWeight('4410', 'lb')).toBeUndefined();
  expect(parseWeight('-1', 'kg')).toBeUndefined();
  expect(parseWeight('abc', 'kg')).toBeUndefined();
});

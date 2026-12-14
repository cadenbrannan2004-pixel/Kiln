import { describe, expect, it } from 'vitest';

import { cmToFtIn, ftInToCm, kgToLb, lbToKg } from './units';

describe('kg ↔ lb', () => {
  it('uses the exact international pound', () => {
    expect(lbToKg(1)).toBe(0.45359237);
    expect(kgToLb(0.45359237)).toBe(1);
    expect(kgToLb(100)).toBeCloseTo(220.462, 3);
  });
  it('round-trips', () => {
    expect(lbToKg(kgToLb(82.5))).toBeCloseTo(82.5, 10);
  });
});

describe('cm ↔ ft/in', () => {
  it('splits into whole feet and whole inches', () => {
    expect(cmToFtIn(180)).toEqual({ ft: 5, in: 11 });
    expect(cmToFtIn(152.4)).toEqual({ ft: 5, in: 0 });
  });
  it('carries 12 rounded inches into the next foot', () => {
    expect(cmToFtIn(182.8)).toEqual({ ft: 6, in: 0 });
  });
  it('joins feet and inches into cm', () => {
    expect(ftInToCm(5, 11)).toBeCloseTo(180.34, 10);
    expect(ftInToCm(6, 0)).toBeCloseTo(182.88, 10);
    expect(ftInToCm(5, 10.5)).toBeCloseTo(179.07, 10);
  });
});

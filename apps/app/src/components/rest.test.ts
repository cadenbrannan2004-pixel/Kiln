import { expect, it } from 'vitest';

import { adjustRest, DEFAULT_REST, formatRest, restLeft, restRatio, startRest } from './rest';

const T0 = 1_000_000;

it('time left comes from the end instant and never goes below 0', () => {
  const r = startRest(T0, DEFAULT_REST);
  expect(restLeft(r, T0)).toBe(90_000);
  expect(restLeft(r, T0 + 30_000)).toBe(60_000);
  expect(restLeft(r, T0 + 600_000)).toBe(0); // backgrounded long past the end
  expect(restRatio(r, T0)).toBe(1);
  expect(restRatio(r, T0 + 45_000)).toBe(0.5);
  expect(restRatio(r, T0 + 600_000)).toBe(0);
});

it('±15 s moves the end; −15 s floors at now', () => {
  const r = startRest(T0, 60);
  const plus = adjustRest(r, T0 + 10_000, 15);
  expect(restLeft(plus, T0 + 10_000)).toBe(65_000);
  expect(plus.durationMs).toBe(75_000);

  const minus = adjustRest(r, T0 + 50_000, -15); // 10 s left
  expect(restLeft(minus, T0 + 50_000)).toBe(0);
  expect(minus.endAt).toBe(T0 + 50_000);
  expect(restRatio(minus, T0 + 50_000)).toBe(0);
});

it('+15 s after the rest ended starts a fresh 15 s ring', () => {
  const r = adjustRest(startRest(T0, 60), T0 + 120_000, 15);
  expect(restLeft(r, T0 + 120_000)).toBe(15_000);
  expect(restRatio(r, T0 + 120_000)).toBe(1);
});

it('restarting replaces the end instant with the preset', () => {
  const first = startRest(T0, 90);
  const next = startRest(T0 + 40_000, 120);
  expect(restLeft(next, T0 + 40_000)).toBe(120_000);
  expect(next.endAt).toBeGreaterThan(first.endAt);
});

it('formatRest shows mm:ss, rounding up', () => {
  expect(formatRest(90_000)).toBe('01:30');
  expect(formatRest(180_000)).toBe('03:00');
  expect(formatRest(59_001)).toBe('01:00');
  expect(formatRest(100)).toBe('00:01');
  expect(formatRest(0)).toBe('00:00');
  expect(formatRest(-5)).toBe('00:00');
});

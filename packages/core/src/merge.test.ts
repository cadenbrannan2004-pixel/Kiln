import { describe, expect, it } from 'vitest';

import { mergeRow, mergeRows } from './merge';

type Row = { id: string; updated_at: string; deleted_at: string | null; kg: number };
const row = (id: string, updated_at: string, kg = 80, deleted_at: string | null = null): Row => ({ id, updated_at, deleted_at, kg });

const T1 = '2026-12-07T10:00:00Z';
const T1_PG = '2026-12-07T10:00:00+00:00';
const T2 = '2026-12-07T11:00:00Z';

describe('mergeRow', () => {
  it('picks the later updated_at, comparing instants, with ties going to remote', () => {
    const a = row('a', T1);
    const b = row('a', T2, 81);
    expect(mergeRow(a, b)).toBe(b);
    expect(mergeRow(b, a)).toBe(b);
    const local = row('a', T1, 80);
    const remote = row('a', T1_PG, 82);
    expect(mergeRow(local, remote)).toBe(remote);
    // '+01:00' sorts after 'Z' as a string but is an hour earlier as an instant.
    expect(mergeRow(row('a', '2026-12-07T10:30:00+01:00'), a)).toBe(a);
  });
});

describe('mergeRows', () => {
  it('pushes a newer local row and writes a newer remote row locally', () => {
    const newerLocal = row('a', T2, 81);
    const newerRemote = row('b', T2, 90);
    const r = mergeRows([newerLocal, row('b', T1)], [row('a', T1), newerRemote]);
    expect(r).toEqual({ writeLocal: [newerRemote], push: [newerLocal] });
  });

  it('a tie where another field differs writes remote locally', () => {
    const remote = row('a', T1_PG, 82);
    expect(mergeRows([row('a', T1, 80)], [remote])).toEqual({ writeLocal: [remote], push: [] });
  });

  it('the same row in Z and +00:00 with equal fields produces nothing', () => {
    expect(mergeRows([row('a', T1)], [row('a', T1_PG)])).toEqual({ writeLocal: [], push: [] });
  });

  it('a synced tombstone and other timestamps in Z vs +00:00 produce nothing', () => {
    type Session = Row & { ended_at: string | null };
    const local: Session = { ...row('a', T1, 80, T1), ended_at: T2 };
    const remote: Session = { ...row('a', T1_PG, 80, T1_PG), ended_at: '2026-12-07T11:00:00.000+00:00' };
    expect(mergeRows([local], [remote])).toEqual({ writeLocal: [], push: [] });
  });

  it('a field that differs only in a non-timestamp string is not identical', () => {
    const remote = { ...row('a', T1), note: '1' }; // Date.parse('1') === Date.parse('01')
    expect(mergeRows([{ ...row('a', T1), note: '01' }], [remote])).toEqual({ writeLocal: [remote], push: [] });
  });

  it('a newer tombstone beats an older edit, and a newer edit beats an older tombstone', () => {
    const tombstone = row('a', T2, 80, T2);
    expect(mergeRows([row('a', T1, 85)], [tombstone])).toEqual({ writeLocal: [tombstone], push: [] });
    const edit = row('b', T2, 85);
    expect(mergeRows([edit], [row('b', T1, 80, T1)])).toEqual({ writeLocal: [], push: [edit] });
  });

  it('rows on one side only go to the other side; identical rows produce nothing', () => {
    const onlyLocal = row('a', T1);
    const onlyRemote = row('b', T1);
    const same = row('c', T1);
    expect(mergeRows([onlyLocal, same], [onlyRemote, { ...same }])).toEqual({ writeLocal: [onlyRemote], push: [onlyLocal] });
    expect(mergeRows([], [])).toEqual({ writeLocal: [], push: [] });
  });
});

import { describe, expect, it } from 'vitest';
import {
  addConsumptionEntry,
  compareYearData,
  getMonthlyStats,
  getYearlyStats,
  monthPctChange,
  parseConsumption,
  sameDayLastYear,
  toggleCompareYear,
  updateConsumptionEntry,
  withDeltas,
} from './consumption.js';

describe('sameDayLastYear', () => {
  it('returns the same calendar day one year earlier', () => {
    expect(sameDayLastYear('2026-10-08')).toBe('2025-10-08');
    expect(sameDayLastYear('2026-01-01')).toBe('2025-01-01');
  });

  it('maps Feb 29 to a non-existent date so no entry matches', () => {
    expect(sameDayLastYear('2024-02-29')).toBe('2023-02-29');
  });
});

const csv = [
  'created,Gas[title:Gas;unit:m3]',
  '2025-01-01,0',
  '2025-01-31,30',
  '2025-02-01,31',
  '2025-02-28,59',
  '2026-01-01,100',
  '2026-01-31,160',
].join('\n');

describe('monthly comparison helpers', () => {
  const { data } = parseConsumption(csv);
  const stats = getMonthlyStats(data);

  it('compares a month with the same month a year earlier', () => {
    const jan26 = monthPctChange(stats, 2026, 1, 'Gas');
    const jan25 = stats.find((s) => s.year === 2025 && s.month === 1)?.avgPerDayByKey.Gas ?? 0;
    const jan26avg = stats.find((s) => s.year === 2026 && s.month === 1)?.avgPerDayByKey.Gas ?? 0;
    expect(jan26).toBeCloseTo(((jan26avg - jan25) / jan25) * 100);
    expect(monthPctChange(stats, 2025, 1, 'Gas')).toBeNull();
  });

  it('builds twelve values per year, cumulative or average', () => {
    const [y25, y26] = compareYearData(stats, [2025, 2026], 'Gas', 'cumulative');
    expect(y25).toHaveLength(12);
    expect(y26?.[11]).toBeNull();
    const jan = y25?.[0] ?? 0;
    expect(y25?.[1]).toBeGreaterThan(jan);
    expect(y26?.[0]).toBeGreaterThan(0);
    const [avg25] = compareYearData(stats, [2025], 'Gas', 'avg');
    expect(avg25?.[0]).toBeGreaterThan(0);
  });

  it('toggles years like the web legend', () => {
    const years = [2024, 2025, 2026];
    const all = new Set(years);
    expect([...toggleCompareYear(all, years, 2025)]).toEqual([2025]);
    expect([...toggleCompareYear(new Set([2025]), years, 2025)]).toEqual(years);
    expect([...toggleCompareYear(new Set([2025]), years, 2026)].sort()).toEqual([2025, 2026]);
    expect(toggleCompareYear(new Set([2025, 2026]), years, 2025).has(2025)).toBe(false);
  });
});

describe('meter reset', () => {
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

  it('counts the new reading as usage when a reading drops mid-series', () => {
    const { data } = parseConsumption(
      ['created,Gas[unit:m3]', '2025-01-01,100', '2025-01-02,110', '2025-01-03,4'].join('\n'),
    );
    expect(data.entries.map((e) => e.deltas.Gas)).toEqual([0, 10, 4]);
  });

  it('spreads the new meter from 0 over an interpolated gap containing a reset', () => {
    const { data } = parseConsumption(
      ['created,Gas[unit:m3]', '2025-01-01,100', '2025-01-05,8'].join('\n'),
    );
    const deltas = data.entries.slice(1).map((e) => e.deltas.Gas as number);
    expect(deltas).toHaveLength(4);
    expect(deltas.every((d) => d > 0)).toBe(true);
    expect(sum(deltas)).toBeCloseTo(8);
  });

  it('addConsumptionEntry counts the new reading after a reset', () => {
    const { data } = parseConsumption(
      ['created,Gas[unit:m3]', '2025-01-01,100', '2025-01-02,110'].join('\n'),
    );
    const next = addConsumptionEntry(data, '2025-01-03', { Gas: 3 });
    expect(next.entries.at(-1)?.deltas.Gas).toBe(3);
  });

  const gas = (rows: string[]) =>
    parseConsumption(['created,Gas[unit:m3]', ...rows].join('\n')).data;
  const d = (data: ReturnType<typeof gas>) => data.entries.map((e) => e.deltas.Gas);

  it('handles multiple resets', () => {
    const data = gas([
      '2025-01-01,100',
      '2025-01-02,110',
      '2025-01-03,5',
      '2025-01-04,9',
      '2025-01-05,2',
    ]);
    expect(d(data)).toEqual([0, 10, 5, 4, 2]);
  });

  it('uses the last finite reading across blank cells (reset behind a gap of blanks)', () => {
    const data = gas([
      '2025-01-01,100',
      '2025-01-02,',
      '2025-01-03,',
      '2025-01-04,7',
      '2025-01-05,9',
    ]);
    expect(d(data)).toEqual([0, 0, 0, 7, 2]);
    const cont = gas(['2025-01-01,100', '2025-01-02,', '2025-01-03,130']);
    expect(d(cont)).toEqual([0, 0, 30]);
  });

  it('feeds monthly, yearly and compare totals from reset-aware deltas', () => {
    const data = gas(['2025-01-30,100', '2025-01-31,110', '2025-02-01,4', '2025-02-02,10']);
    const m = getMonthlyStats(data);
    expect(m.map((s) => s.totalByKey.Gas)).toEqual([10, 10]);
    expect(getYearlyStats(data)[0]?.totalByKey.Gas).toBe(20);
    expect(compareYearData(m, [2025], 'Gas', 'cumulative')[0]?.slice(0, 2)).toEqual([10, 20]);
  });

  it('addConsumptionEntry looks past blank previous cells', () => {
    const data = gas(['2025-01-01,100', '2025-01-02,']);
    expect(addConsumptionEntry(data, '2025-01-03', { Gas: 3 }).entries.at(-1)?.deltas.Gas).toBe(3);
  });

  it('addConsumptionEntry recomputes the following entry when inserting mid-series', () => {
    const full = gas(['2025-01-01,100', '2025-01-02,110', '2025-01-03,120']);
    const hole = { ...full, entries: full.entries.filter((e) => e.date !== '2025-01-02') };
    const ins = addConsumptionEntry(hole, '2025-01-02', { Gas: 5 });
    expect(d(ins)).toEqual([0, 5, 115]);
  });

  it('updateConsumptionEntry creates and removes a drop, fixing the next entry too', () => {
    const data = gas(['2025-01-01,100', '2025-01-02,110', '2025-01-03,120']);
    const dropped = updateConsumptionEntry(data, '2025-01-02', { Gas: 4 });
    expect(d(dropped)).toEqual([0, 4, 116]);
    const restored = updateConsumptionEntry(dropped, '2025-01-02', { Gas: 110 });
    expect(d(restored)).toEqual([0, 10, 10]);
    expect(updateConsumptionEntry(data, '2030-01-01', { Gas: 1 })).toBe(data);
  });

  it('withDeltas is the shared rule', () => {
    const cols = gas([]).columns;
    const out = withDeltas(cols, [
      { date: '2025-01-01', readings: { Gas: 50 }, interpolated: false },
      { date: '2025-01-02', readings: { Gas: 1 }, interpolated: false },
    ]);
    expect(out.map((e) => e.deltas.Gas)).toEqual([0, 1]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  addConsumptionReading,
  compareSeries,
  consumptionModel,
  consumptionView,
  formatReading,
  hiddenRecentMeters,
  monthRows,
  recentDays,
  removeConsumptionMeter,
  yearFraction,
} from './consumption-tile.js';

const CSV = [
  'created,Gas[title:Gas;unit:m³;yearlyTarget:1200],Power[unit:kWh;higherIsBetter:true]',
  '2025-01-01,0,0',
  '2025-01-31,60,30',
  '2025-02-28,100,50',
  '2026-01-01,200,"100,5"',
  '2026-01-31,230,140',
].join('\n');

describe('monthly rows', () => {
  const model = consumptionModel(CSV);

  it('lists twelve months with totals, averages and the change against last year', () => {
    const rows = monthRows(model, 2026, 'Gas');
    expect(rows).toHaveLength(12);
    const jan = rows[0];
    expect(jan?.total).toBeGreaterThan(0);
    expect(jan?.days).toBeGreaterThan(0);
    expect(jan?.change).not.toBeNull();
    expect(rows[11]?.total).toBeNull();
    expect(rows[11]?.change).toBeNull();
  });

  it('judges a change by higherIsBetter', () => {
    const gas = monthRows(model, 2026, 'Gas')[0];
    const power = monthRows(model, 2026, 'Power')[0];
    if (gas?.change == null || power?.change == null) throw new Error('expected changes');
    expect(gas.good).toBe(gas.change < 0);
    expect(power.good).toBe(power.change > 0);
  });
});

describe('compare series', () => {
  it('returns one 12-slot series per year, cumulative or average', () => {
    const model = consumptionModel(CSV);
    expect(model.years).toEqual([2025, 2026]);
    const cum = compareSeries(model, 'Gas', 'cumulative');
    expect(cum.map((s) => s.year)).toEqual([2025, 2026]);
    expect(cum[0]?.values).toHaveLength(12);
    const jan = cum[0]?.values[0] ?? 0;
    expect(cum[0]?.values[1] ?? 0).toBeGreaterThan(jan);
    expect(compareSeries(model, 'Gas', 'avg')[0]?.values[0]).toBeGreaterThan(0);
  });
});

describe('formatReading', () => {
  it('prints whole numbers plain and others with two decimals', () => {
    expect(formatReading(12)).toBe('12');
    expect(formatReading(12.345)).toBe('12.35');
    expect(formatReading(Number.NaN)).toBe('–');
  });
});

describe('removeConsumptionMeter', () => {
  it('drops the column from the header and every row, keeping quoted cells intact', () => {
    const r = removeConsumptionMeter(CSV, 'Gas');
    expect(r).toEqual({
      ok: true,
      content: [
        'created,Power[unit:kWh;higherIsBetter:true]',
        '2025-01-01,0',
        '2025-01-31,30',
        '2025-02-28,50',
        '2026-01-01,"100,5"',
        '2026-01-31,140',
      ].join('\n'),
    });
    if (r.ok) {
      expect(consumptionView(r.content, new Date(2026, 1, 1)).meters.map((m) => m.key)).toEqual([
        'Power',
      ]);
    }
  });

  it('removes the last column, keeps CRLF and a trailing newline', () => {
    const r = removeConsumptionMeter('created,A,B\r\n2025-01-01,1,2\r\n', 'B');
    expect(r).toEqual({ ok: true, content: 'created,A\r\n2025-01-01,1\r\n' });
  });

  it('rejects unknown meters and never touches the date column', () => {
    expect(removeConsumptionMeter(CSV, 'Water')).toEqual({ ok: false, error: 'Meter not found.' });
    expect(removeConsumptionMeter(CSV, 'created').ok).toBe(false);
    expect(removeConsumptionMeter('', 'Gas').ok).toBe(false);
  });
});

describe('meter reset', () => {
  it('reports the new reading as last period use, never a negative diff', () => {
    const csv = ['created,Gas[unit:m³]', '2026-01-01,100', '2026-01-02,110', '2026-01-03,4'].join(
      '\n',
    );
    const view = consumptionView(csv, new Date('2026-01-03'));
    expect(view.meters[0]?.lastPeriodUse).toBe(4);
  });

  const RESET = ['created,Gas[unit:m³]', '2026-01-01,100', '2026-01-02,110', '2026-01-03,4'].join(
    '\n',
  );

  it('accepts a lower reading on entry as a meter reset', () => {
    const base = ['created,Gas[unit:m³]', '2026-01-01,100', '2026-01-02,110'].join('\n');
    const res = addConsumptionReading(base, '2026-01-03', { Gas: '4' }, new Date('2026-01-03'));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.content).toContain('2026-01-03,4');
  });

  it('counts the new reading as usage in recent days and year totals', () => {
    const view = consumptionView(RESET, new Date('2026-01-03'));
    expect(view.recent[0]?.use.Gas).toBe(4);
    expect(view.years[0]?.total.Gas).toBe(14);
    expect(consumptionModel(RESET).monthly.every((m) => (m.totalByKey.Gas ?? 0) >= 0)).toBe(true);
  });
});

describe('recent days', () => {
  const DAILY = [
    'created,Power[unit:kWh],Water[unit:m³],Solar[unit:kWh;higherIsBetter:true]',
    '2025-12-27,0,0,',
    '2025-12-28,8,1,',
    '2025-12-29,9,1.5,',
    '2026-12-26,100,10,5',
    '2026-12-27,104,10.5,',
    '2026-12-28,108,10.5,',
    '2026-12-29,120,11.5,',
  ].join('\n');
  const now = new Date(2026, 11, 29, 8, 0);
  const days = recentDays(consumptionView(DAILY, now), now, 4);

  it('labels today and yesterday, then weekday and date', () => {
    expect(days.map((d) => d.label)).toEqual(['Today', 'Yesterday', 'Sun 27 Dec', 'Sat 26 Dec']);
    expect(days[0]?.dateLabel).toBe('Tue 29 Dec');
    const older = recentDays(consumptionView(DAILY, now), now, 5).at(-1);
    expect(older?.label).toBe('29 Dec 2025');
  });

  it('drops a meter with no use on any shown day', () => {
    expect(days[0]?.cells.map((c) => c.key)).toEqual(['Power', 'Water']);
    expect(hiddenRecentMeters(consumptionView(DAILY, now), days)).toEqual(['Solar']);
  });

  it('compares with the same day last year and judges it', () => {
    const power = days[1]?.cells[0];
    expect(power?.use).toBe(4);
    expect(power?.lastYear).toBe(8);
    expect(power?.diff).toBe(-4);
    expect(power?.good).toBe(true);
    expect(days[0]?.cells[0]?.good).toBe(false);
  });

  it('scales bars to the largest use or last-year value per meter', () => {
    const power = days.map((d) => d.cells[0]);
    expect(power[0]?.share).toBe(1);
    expect(power[1]?.share).toBeCloseTo(4 / 12);
    expect(power[1]?.lastYearShare).toBeCloseTo(8 / 12);
    expect(days[1]?.cells[1]?.use).toBeNull();
    expect(days[1]?.cells[1]?.share).toBe(0);
  });
});

describe('year fraction', () => {
  it('is the share of the calendar year that has passed', () => {
    expect(yearFraction(new Date(2026, 0, 1))).toBeCloseTo(1 / 365, 3);
    expect(yearFraction(new Date(2026, 11, 31))).toBe(1);
  });
});

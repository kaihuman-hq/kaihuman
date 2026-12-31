import { describe, expect, it } from 'vitest';
import {
  avgChangeAbs,
  axisLabels,
  BAR_LIMIT,
  barGroups,
  changeValues,
  forecastChart,
  forecastRows,
  periodRows,
  stocksView,
} from './stocks-tile.js';

const NOW = new Date(2026, 5, 15, 12, 0, 0);
const FILE = [
  'timestamp,current value,invest',
  '2026-01-10,1000,1000',
  '2026-02-10,1100,',
  '2026-03-10,1300,200',
  '2026-04-10,1400,',
  '2026-05-10,1600,100',
].join('\n');

describe('stocks forecast', () => {
  const view = stocksView(FILE, NOW);

  it('projects the rest of the year per period from a linear trend', () => {
    const f = view?.forecasts.monthly;
    expect(f?.forecastPoints.map((p) => p.relativeLabel)).toEqual([
      'M7/2026',
      'M8/2026',
      'M9/2026',
      'M10/2026',
      'M11/2026',
      'M12/2026',
    ]);
    expect(f?.yearEndValue).toBeGreaterThan(view?.latestValue ?? 0);
    expect(f?.periodsRemaining).toBe(6);
    expect(f?.r2).toBeGreaterThan(0.9);
    // Only one year of data: the yearly view has no trend to fit.
    expect(view?.forecasts.yearly).toBeNull();
  });

  it('needs two periods before forecasting', () => {
    expect(
      stocksView('timestamp,current value,invest\n2026-01-10,1000,1000', NOW)?.forecasts,
    ).toEqual({
      weekly: null,
      monthly: null,
      yearly: null,
    });
  });
});

describe('chart series', () => {
  const view = stocksView(FILE, NOW);
  const points = view?.periods.monthly ?? [];

  it('groups invested, value and non-negative profit for the bar chart', () => {
    const groups = barGroups(points);
    expect(groups).toHaveLength(5);
    expect(groups[0]).toEqual({ label: '01', values: [1000, 1000, 0] });
    expect(groups[4]?.values).toEqual([1300, 1600, 300]);
  });

  it('shows only the latest periods in the bar chart', () => {
    const many = Array.from({ length: BAR_LIMIT + 6 }, (_, i) => ({
      label: String(i),
      relativeLabel: String(i),
      value: 1,
      invest: 1,
      profit: 0,
      profitPct: null,
    }));
    const groups = barGroups(many);
    expect(groups).toHaveLength(BAR_LIMIT);
    expect(groups[0]?.label).toBe('6');
  });

  it('plots the change versus the previous period, zero for the first', () => {
    const change = changeValues(points);
    expect(change[0]).toBe(0);
    expect(change[1]).toBeCloseTo(10);
  });

  it('averages the absolute change per period over the same pairs as the growth percent', () => {
    // values 1000,1100,1300,1400,1600 → deltas 100,200,100,200
    expect(avgChangeAbs(points, 'monthly')).toBeCloseTo(150);
    expect(avgChangeAbs(points.slice(0, 1), 'monthly')).toBe(0);
  });

  it('joins history and projection at the last observed value', () => {
    const forecast = view?.forecasts.monthly ?? null;
    const data = forecastChart(points, forecast);
    expect(data.history).toHaveLength(11);
    expect(data.history[4]).toBe(1600);
    expect(data.history[5]).toBeNull();
    expect(data.projected.slice(0, 4)).toEqual([null, null, null, null]);
    expect(data.projected[4]).toBe(1600);
    expect(data.projected[5]).toBe(forecast?.forecastPoints[0]?.value);
    expect(data.labels.slice(-1)).toEqual(['12']);
    expect(forecastChart(points, null).projected).toEqual([]);
  });

  it('tabulates projections against the current value and the invested total', () => {
    const rows = forecastRows(view?.forecasts.monthly ?? null, 1600, 1300);
    expect(rows).toHaveLength(6);
    expect(rows[0]?.vsCurrent).toBeCloseTo((rows[0]?.value ?? 0) - 1600);
    expect(rows[0]?.profit).toBeCloseTo((rows[0]?.value ?? 0) - 1300);
    expect(forecastRows(null, 1, 1)).toEqual([]);
  });

  it('thins axis labels but keeps the last', () => {
    const labels = axisLabels(Array.from({ length: 30 }, (_, i) => String(i)));
    expect(labels.filter(Boolean).length).toBeLessThanOrEqual(11);
    expect(labels[29]).toBe('29');
    expect(labels[1]).toBe('');
  });
});

describe('stocks period rows', () => {
  const view = stocksView(FILE, NOW);

  it('lists periods newest first with the change against the previous one', () => {
    const rows = periodRows(view?.periods.monthly ?? []);
    expect(rows.map((r) => r.label)).toEqual([
      'May 2026',
      'Apr 2026',
      'Mar 2026',
      'Feb 2026',
      'Jan 2026',
    ]);
    expect(rows[0]).toMatchObject({ value: 1600, invest: 1300, profit: 300, change: 200 });
    expect(rows[0]?.changePct).toBeCloseTo(14.29, 2);
    expect(rows[2]).toMatchObject({ change: 200 });
  });

  it('gives the oldest period no change', () => {
    const rows = periodRows(view?.periods.monthly ?? []);
    expect(rows.at(-1)).toMatchObject({ change: null, changePct: null });
  });
});

import { describe, expect, it } from 'vitest';
import { bestStreak, habitMonths } from './habit-tile.js';

const csv = (...dates: string[]) =>
  ['iso date;goal reached', ...dates.map((d) => `${d};x`)].join('\n');
const range = (from: string, days: number): string[] => {
  const [y = 0, m = 1, d = 1] = from.split('-').map(Number);
  return Array.from({ length: days }, (_, i) => {
    const at = new Date(y, m - 1, d + i);
    return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  });
};

describe('bestStreak', () => {
  it('finds the longest run, across a month end', () => {
    expect(bestStreak(csv('2026-10-30', '2026-10-31', '2026-11-01', '2026-11-05'), 1)).toBe(3);
  });
  it('is never below the live streak', () => {
    expect(bestStreak(csv(), 4)).toBe(4);
  });
});

describe('habitMonths', () => {
  const now = new Date(2026, 11, 10, 9, 0);

  it('gives the share of days reached per month, newest first, with the change', () => {
    const content = csv(
      ...range('2026-10-01', 31),
      ...range('2026-11-01', 15),
      ...range('2026-12-01', 5),
    );
    const months = habitMonths(content, now);
    expect(months.map((m) => [m.label, m.done, m.days, m.change])).toEqual([
      ['December', 5, 10, 0],
      ['November', 15, 30, -50],
      ['October', 31, 31, null],
    ]);
    expect(months[0]?.isCurrent).toBe(true);
  });

  it('counts the first month from the first check-in and names other years', () => {
    const months = habitMonths(csv(...range('2025-12-20', 12)), new Date(2026, 0, 31), 6);
    expect(months.map((m) => [m.label, m.done, m.days])).toEqual([
      ['January', 0, 31],
      ['December 2025', 12, 12],
    ]);
  });
});

/** Month summary and best streak for `.habit.csv`, beside `habitView`. `now` is always injected. */
import { localDate, parseHabitData } from '@kaihuman/formats';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const reachedDays = (content: string): string[] =>
  [
    ...new Set(
      parseHabitData(content)
        .entries.filter((e) => e.reached)
        .map((e) => e.date),
    ),
  ].sort();

const dayNumber = (iso: string): number => {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** Longest run of consecutive reached days in the whole file, at least the live streak. */
export const bestStreak = (content: string, current: number): number => {
  let best = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of reachedDays(content)) {
    const at = dayNumber(d);
    run = prev !== null && at - prev === 1 ? run + 1 : 1;
    prev = at;
    best = Math.max(best, run);
  }
  return Math.max(best, current);
};

export interface HabitMonth {
  /** `YYYY-MM`. */
  key: string;
  /** "December", with the year when it is not the current one: "December 2025". */
  label: string;
  done: number;
  /** Days that count: the whole month, or up to today for the current one. */
  days: number;
  /** `done / days`, 0..1. */
  rate: number;
  /** Change in rate against the month before, in percentage points; null for the first month. */
  change: number | null;
  isCurrent: boolean;
}

/**
 * The last `count` months, newest first, from the month of the first check-in on. A rate rather
 * than a count, so the current part month and short months compare fairly.
 */
export const habitMonths = (content: string, now: Date, count = 6): HabitMonth[] => {
  const days = reachedDays(content);
  const first = days[0];
  if (!first) return [];
  const today = localDate(now);
  const perMonth = new Map<string, number>();
  for (const d of days) {
    if (d > today) continue;
    const key = d.slice(0, 7);
    perMonth.set(key, (perMonth.get(key) ?? 0) + 1);
  }
  const firstKey = first.slice(0, 7);
  const months: HabitMonth[] = [];
  for (let back = 0; months.length < count + 1; back++) {
    const at = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const key = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}`;
    if (key < firstKey) break;
    const isCurrent = back === 0;
    const length = new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate();
    // The first month starts on the first check-in, so a mid-month start isn't a poor month.
    const startDay = key === firstKey ? Number(first.slice(8, 10)) : 1;
    const endDay = isCurrent ? now.getDate() : length;
    const span = Math.max(1, endDay - startDay + 1);
    const done = perMonth.get(key) ?? 0;
    const name = MONTH_NAMES[at.getMonth()] ?? '';
    months.push({
      key,
      label: at.getFullYear() === now.getFullYear() ? name : `${name} ${at.getFullYear()}`,
      done,
      days: span,
      rate: Math.min(1, done / span),
      change: null,
      isCurrent,
    });
  }
  for (let i = 0; i < months.length - 1; i++) {
    const m = months[i] as HabitMonth;
    const prev = months[i + 1] as HabitMonth;
    m.change = Math.round((m.rate - prev.rate) * 100);
  }
  return months.slice(0, count);
};

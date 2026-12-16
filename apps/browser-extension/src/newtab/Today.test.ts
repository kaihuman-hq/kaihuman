import { describe, expect, it } from 'vitest';
import type { TodaySummary } from '../background/today';
import { dateLine, isoWeek, upcomingOf } from './Today';

describe('isoWeek', () => {
  it('counts weeks from the one holding the year’s first Thursday', () => {
    expect(isoWeek(new Date(2026, 8, 30))).toBe(40);
    expect(isoWeek(new Date(2026, 0, 1))).toBe(1);
    // 2026 starts on a Thursday, so it has 53 weeks and 2027's first days still belong to it.
    expect(isoWeek(new Date(2026, 11, 31))).toBe(53);
    expect(isoWeek(new Date(2027, 0, 3))).toBe(53);
    expect(isoWeek(new Date(2027, 0, 4))).toBe(1);
    // A Monday late in December can already be week 1 of the next year.
    expect(isoWeek(new Date(2024, 11, 30))).toBe(1);
  });
});

describe('dateLine', () => {
  it('names the day and the week', () => {
    expect(dateLine(new Date(2026, 8, 30, 10, 0))).toMatch(/^Wed 30 Sept? · W40$/);
    expect(dateLine(new Date(2027, 0, 3))).toMatch(/^Sun 3 Jan · W53$/);
  });
});

describe('upcomingOf', () => {
  const event = (name: string, daysUntil: number) => ({
    name,
    type: 'event' as const,
    date: '2026-12-22',
    daysUntil,
    path: `${name}.md`,
  });
  const milestone = {
    name: 'v2 launch',
    dueDate: '2026-12-20',
    daysUntil: 4,
    open: 7,
    path: 'm.md',
  };

  it('puts a milestone between the events it falls between', () => {
    const today = {
      events: [event('Design review', 0), event('Offsite', 6)],
      milestone,
    } as TodaySummary;
    expect(upcomingOf(today).map((i) => i.daysUntil)).toEqual([0, 4, 6]);
    expect(upcomingOf(today)[1]?.kind).toBe('milestone');
  });

  it('keeps events ahead of a milestone on the same day', () => {
    const today = { events: [event('Offsite', 4)], milestone } as TodaySummary;
    expect(upcomingOf(today).map((i) => i.kind)).toEqual(['event', 'milestone']);
  });
});

import { describe, expect, it } from 'vitest';
import {
  dateTimeText,
  dayRangeText,
  dayText,
  figure,
  plainFigure,
  signedFigure,
} from './format.js';

const now = new Date(2026, 11, 31);

describe('figures', () => {
  it('groups thousands and keeps the decimals asked for', () => {
    expect(figure(22591)).toBe('22,591.00');
    expect(figure(1234.5, 0)).toBe('1,235');
    expect(plainFigure(79.5)).toBe('79.5');
    expect(plainFigure(12000)).toBe('12,000');
  });

  it('marks a gain with a plus, a loss with its minus and zero with nothing', () => {
    expect(signedFigure(1500)).toBe('+1,500.00');
    expect(signedFigure(-3.25, 1)).toBe('-3.3');
    expect(signedFigure(0)).toBe('0.00');
  });
});

describe('dates', () => {
  it('leaves the year out only in the current year', () => {
    expect(dayText('2026-11-06', now)).toBe('6 Nov');
    expect(dayText('2027-01-02', now)).toBe('2 Jan 2027');
    expect(dayText('2026-11-06T10:00:00Z', now)).toBe('6 Nov');
  });

  it('passes text that is not a date through', () => {
    expect(dayText('someday', now)).toBe('someday');
    expect(dayText('2026-13-01', now)).toBe('2026-13-01');
  });

  it('says a shared month or year once', () => {
    expect(dayRangeText('2026-11-16', '2026-11-21', now)).toBe('16 – 21 Nov');
    expect(dayRangeText('2026-11-28', '2026-12-03', now)).toBe('28 Nov – 3 Dec');
    expect(dayRangeText('2026-12-28', '2027-01-03', now)).toBe('28 Dec 2026 – 3 Jan 2027');
    expect(dayRangeText('2027-05-01', '2027-05-04', now)).toBe('1 – 4 May 2027');
    expect(dayRangeText('2026-11-16', '2026-11-16', now)).toBe('16 Nov');
  });
});

describe('dateTimeText', () => {
  it('shows the short day and the time, and passes other text through', () => {
    const now = new Date(2026, 10, 20);
    expect(dateTimeText(new Date(2026, 10, 16, 9, 5).toISOString(), now)).toBe('16 Nov, 09:05');
    expect(dateTimeText('soon', now)).toBe('soon');
  });
});

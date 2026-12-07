import { describe, expect, it } from 'vitest';
import { colLetters, visibleRange } from './viewport';

const widths = Array.from({ length: 10 }, () => 100);

describe('visibleRange', () => {
  it('computes rows and cols without overscan', () => {
    expect(visibleRange(240, 250, 120, 300, 24, widths, 0)).toEqual({
      r0: 10,
      r1: 15,
      c0: 2,
      c1: 6,
    });
  });
  it('applies overscan and clamps at the origin and column count', () => {
    expect(visibleRange(0, 0, 100, 150, 24, widths, 4)).toEqual({ r0: 0, r1: 9, c0: 0, c1: 6 });
    expect(visibleRange(0, 5000, 100, 400, 24, widths, 4).c1).toBe(10);
  });
  it('handles variable widths', () => {
    expect(visibleRange(0, 130, 24, 10, 24, [50, 100, 40, 200], 0)).toMatchObject({ c0: 1, c1: 2 });
  });
});

describe('colLetters', () => {
  it('maps indices', () => {
    expect([0, 25, 26, 701].map(colLetters)).toEqual(['A', 'Z', 'AA', 'ZZ']);
  });
});

import { describe, expect, it } from 'vitest';
import { hueOf } from './Chip';

describe('hueOf', () => {
  it('is stable per label and within 0..359', () => {
    for (const label of ['work', 'home', '', 'a very long tag name 123']) {
      const h = hueOf(label);
      expect(hueOf(label)).toBe(h);
      expect(Number.isInteger(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(360);
    }
  });
});

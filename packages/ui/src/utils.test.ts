// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cn } from './utils.js';

describe('cn', () => {
  it('keeps a brand type-scale size next to a text colour', () => {
    expect(cn('text-k-chip', 'text-[var(--los-muted)]').split(' ')).toEqual([
      'text-k-chip',
      'text-[var(--los-muted)]',
    ]);
  });

  it('lets a later brand size replace an earlier size', () => {
    expect(cn('text-sm', 'text-k-meta')).toBe('text-k-meta');
    expect(cn('text-k-body', 'text-k-row')).toBe('text-k-row');
  });
});

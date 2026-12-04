import { getCoreStorage } from '@kaihuman/core';
import { describe, expect, it } from 'vitest';
import {
  bumpUsage,
  parseUsage,
  recordTemplateUse,
  sortByUsage,
  templateUsage,
  usageKey,
} from './template-usage.js';

describe('template usage', () => {
  it('keys by file path and title', () => {
    expect(usageKey('Prompts.md', 'Review')).toBe('Prompts.md#Review');
    expect(usageKey(undefined, 'Review')).toBe('#Review');
  });

  it('parses stored counts and drops junk', () => {
    expect(parseUsage(null)).toEqual({});
    expect(parseUsage('not json')).toEqual({});
    expect(parseUsage('[1]')).toEqual({});
    expect(parseUsage('{"a":2,"b":"x","c":-1,"d":1.5}')).toEqual({ a: 2 });
  });

  it('increments without mutating', () => {
    const before = { a: 1 };
    expect(bumpUsage(before, 'a')).toEqual({ a: 2 });
    expect(bumpUsage(before, 'b')).toEqual({ a: 1, b: 1 });
    expect(before).toEqual({ a: 1 });
  });

  it('sorts by count desc and keeps original order on ties', () => {
    const rows = ['a', 'b', 'c', 'd'];
    expect(sortByUsage(rows, { c: 3, b: 1, d: 1 }, (r) => r)).toEqual(['c', 'b', 'd', 'a']);
    expect(rows).toEqual(['a', 'b', 'c', 'd']);
  });

  it('persists recorded uses', () => {
    recordTemplateUse('P.md#X');
    recordTemplateUse('P.md#X');
    expect(templateUsage.value['P.md#X']).toBe(2);
    expect(parseUsage(getCoreStorage().getItem('kh.mobile.template-usage'))['P.md#X']).toBe(2);
  });
});

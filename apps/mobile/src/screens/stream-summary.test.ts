import { parseTodos } from '@kaihuman/formats';
import { describe, expect, it } from 'vitest';
import { checkTarget, STREAM_PREVIEW, streamSummary, visibleRows } from './stream-summary.js';

describe('streamSummary', () => {
  it('counts open, in progress and done, leaving rejected out of the progress', () => {
    const data = parseTodos('- [ ] a\n- [>] b\n- [x] c\n- [x] d\n- [-] e\n');
    expect(streamSummary(data)).toEqual({ open: 2, active: 1, done: 2, total: 4, progress: 0.5 });
  });

  it('reports no progress for an empty list', () => {
    expect(streamSummary(parseTodos('')).progress).toBe(0);
  });
});

describe('checkTarget', () => {
  it('finishes open items and reopens closed ones', () => {
    expect(checkTarget('backlog')).toBe('done');
    expect(checkTarget('in-progress')).toBe('done');
    expect(checkTarget('done')).toBe('backlog');
    expect(checkTarget('rejected')).toBe('backlog');
  });
});

describe('visibleRows', () => {
  const rows = Array.from({ length: STREAM_PREVIEW + 3 }, (_, i) => i);
  it('shows a preview until expanded', () => {
    expect(visibleRows(rows, false)).toEqual({ shown: rows.slice(0, STREAM_PREVIEW), hidden: 3 });
    expect(visibleRows(rows, true)).toEqual({ shown: rows, hidden: 0 });
  });

  it('does not hide a single row behind a "show all"', () => {
    const six = rows.slice(0, STREAM_PREVIEW + 1);
    expect(visibleRows(six, false)).toEqual({ shown: six, hidden: 0 });
  });
});

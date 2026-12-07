import { describe, expect, it } from 'vitest';
import { parseTsv, selectionToTsv } from './clipboard';
import { createFakeSheet } from './fake-sheet';

describe('parseTsv', () => {
  it('splits rows and cells, ignoring one trailing newline', () => {
    expect(parseTsv('a\tb\r\nc\td\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });
  it('handles quoted multiline and escaped quotes', () => {
    expect(parseTsv('"x\ny"\t"say ""hi"""\nz')).toEqual([['x\ny', 'say "hi"'], ['z']]);
  });
  it('keeps empty cells and returns [] for empty input', () => {
    expect(parseTsv('a\t\tb')).toEqual([['a', '', 'b']]);
    expect(parseTsv('')).toEqual([]);
  });
});

describe('selectionToTsv', () => {
  it('quotes cells that need it', () => {
    const m = createFakeSheet([
      ['a', 'b\tc'],
      ['d', 'e'],
    ]);
    expect(selectionToTsv(m, { anchor: { row: 0, col: 0 }, focus: { row: 1, col: 1 } })).toBe(
      'a\t"b\tc"\nd\te',
    );
  });
});

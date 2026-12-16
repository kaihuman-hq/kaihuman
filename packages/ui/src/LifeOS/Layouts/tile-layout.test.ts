import { describe, expect, it } from 'vitest';
import { tileSpan, tileTitle } from './tile-layout';

describe('tileTitle', () => {
  it('splits name, kind and folder', () => {
    expect(tileTitle('Areas/Habits/quit-smoking.habit.csv')).toEqual({
      title: 'quit-smoking',
      subtitle: 'Habit · Areas/Habits',
      kind: 'habit',
    });
    expect(tileTitle('.kh/projects.todos.md')).toEqual({
      title: 'projects',
      subtitle: 'Todos · .kh',
      kind: 'todos',
    });
  });

  it('has no kind for a plain file in the root', () => {
    expect(tileTitle('notes.md')).toEqual({ title: 'notes', subtitle: '', kind: '' });
  });

  it('keeps dots that belong to the name', () => {
    expect(tileTitle('a/v1.2.plan.md').title).toBe('v1.2');
  });

  it('never gives an empty title', () => {
    for (const path of ['a/.hidden', '.env', 'README', 'a/', '', '.', 'a/..', 'x/.md']) {
      expect(tileTitle(path).title, path).not.toBe('');
    }
    expect(tileTitle('a/.hidden').title).toBe('.hidden');
    expect(tileTitle('a/').title).toBe('a');
  });

  it('ignores a trailing .enc', () => {
    expect(tileTitle('b/x.habit.csv.enc')).toMatchObject({ title: 'x', kind: 'habit' });
  });

  it('shows a multi-word kind in sentence case', () => {
    expect(tileTitle('o.board-overview.json').subtitle).toBe('Board overview');
  });
});

describe('tileSpan', () => {
  it('sizes by kind', () => {
    expect(tileSpan('board-overview', false)).toEqual({ cols: 1, rows: 1 });
    expect(tileSpan('countdown', false)).toEqual({ cols: 1, rows: 1 });
    expect(tileSpan('budget', false)).toEqual({ cols: 2, rows: 2 });
    expect(tileSpan('stocks', false)).toEqual({ cols: 2, rows: 2 });
    expect(tileSpan('todos', false)).toEqual({ cols: 1, rows: 2 });
    expect(tileSpan('', false)).toEqual({ cols: 1, rows: 2 });
  });

  it('expands to the next size', () => {
    expect(tileSpan('countdown', true)).toEqual({ cols: 1, rows: 2 });
    expect(tileSpan('todos', true)).toEqual({ cols: 2, rows: 2 });
    expect(tileSpan('budget', true)).toEqual({ cols: 2, rows: 3 });
  });

  it('keeps XL as the largest', () => {
    expect(tileSpan('budget', true)).toEqual(tileSpan('stocks', true));
  });

  it('an expanded tile is always bigger than its default, except XL', () => {
    const area = (k: string, e: boolean) => {
      const s = tileSpan(k, e);
      return s.cols * s.rows;
    };
    for (const k of [
      '',
      'todos',
      'habit',
      'countdown',
      'board-overview',
      'timetracking',
      'sheet',
    ]) {
      expect(area(k, true), k).toBeGreaterThan(area(k, false));
    }
  });
});

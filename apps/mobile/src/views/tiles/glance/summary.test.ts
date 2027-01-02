import { describe, expect, it } from 'vitest';
import { dashboardSummary } from './summary.js';
import type { Glance } from './types.js';

const base: Glance = { title: 'X', icon: 'todo', hero: '1', label: '' };
const todos = (overdue: number): Glance => ({
  ...base,
  hero: '',
  counts: [
    { value: 4, label: 'open', tone: 'label' },
    { value: overdue, label: 'overdue', tone: 'warning' },
  ],
});

describe('dashboardSummary', () => {
  it('adds up what is overdue across the todo tiles', () => {
    expect(dashboardSummary([todos(1), todos(0)], 2)).toBe('1 todo overdue.');
    expect(dashboardSummary([todos(2), todos(3)], 2)).toBe('5 todos overdue.');
  });

  it('names habits behind and a running timer in one sentence', () => {
    const habit: Glance = { ...base, attention: true };
    const timer: Glance = { ...base, live: true };
    expect(dashboardSummary([habit], 1)).toBe('1 habit behind.');
    expect(dashboardSummary([timer], 1)).toBe('A timer running.');
    expect(dashboardSummary([todos(2), habit, timer], 3)).toBe(
      '2 todos overdue, 1 habit behind and a timer running.',
    );
  });

  it('says nothing is overdue only when the page has todos', () => {
    expect(dashboardSummary([todos(0), base], 2)).toBe('Nothing overdue.');
    expect(dashboardSummary([base], 1)).toBe('1 tile');
    expect(dashboardSummary([], 4)).toBe('4 tiles');
  });
});

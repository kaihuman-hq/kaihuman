import type { WidgetTodoItem } from '@kaihuman/core';
import { describe, expect, it, vi } from 'vitest';
import { applyBadge, dueTodoCount } from './badge.js';

const item = (dueDate: string | undefined, status: WidgetTodoItem['status'] = 'backlog') =>
  ({
    id: `${dueDate}-${status}`,
    filePath: 'a.md',
    indexInFile: 0,
    text: 't',
    status,
    tags: [],
    dueDate,
  }) as WidgetTodoItem;

// 2026-12-14 10:00 in Berlin.
const NOW = Date.UTC(2026, 11, 14, 9);
const snap = (items: WidgetTodoItem[], timeZone = 'Europe/Berlin') => ({ items, timeZone });

describe('dueTodoCount', () => {
  it('counts open items due today or overdue only', () => {
    const items = [
      item('2026-12-14'),
      item('2026-12-01', 'in-progress'),
      item('2026-12-15'),
      item(undefined),
      item(undefined, 'in-progress'),
      item('2026-12-10', 'done'),
      item('2026-12-10', 'rejected'),
    ];
    expect(dueTodoCount(snap(items), NOW)).toBe(2);
  });
  it('uses the snapshot time zone for today', () => {
    // 09:00 UTC is still 2026-12-13 in Honolulu.
    expect(dueTodoCount(snap([item('2026-12-14')], 'Pacific/Honolulu'), NOW)).toBe(0);
  });
  it('is 0 without a snapshot', () => {
    expect(dueTodoCount(undefined, NOW)).toBe(0);
  });
});

describe('applyBadge', () => {
  it('sets the count', async () => {
    const set = vi.fn(async () => true);
    await applyBadge(set, snap([item('2026-12-14'), item('2026-12-13')]), NOW);
    expect(set).toHaveBeenCalledWith(2);
  });
  it('clears when nothing is due', async () => {
    const set = vi.fn(async () => true);
    await applyBadge(set, snap([item('2027-01-01')]), NOW);
    expect(set).toHaveBeenCalledWith(0);
  });
  it('swallows platform failures', async () => {
    await expect(
      applyBadge(async () => {
        throw new Error('unsupported');
      }, undefined),
    ).resolves.toBeUndefined();
  });
});

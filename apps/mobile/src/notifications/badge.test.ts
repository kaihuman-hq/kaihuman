import { describe, expect, it, vi } from 'vitest';
import { applyBadge, openTodoCount } from './badge.js';

const counts = (inbox: number, inProgress: number, backlog: number) => ({
  inbox,
  inProgress,
  backlog,
});

describe('openTodoCount', () => {
  it('sums inbox, in-progress and backlog', () => {
    expect(openTodoCount({ counts: counts(2, 1, 4) })).toBe(7);
  });
  it('is 0 without a snapshot', () => {
    expect(openTodoCount(undefined)).toBe(0);
  });
});

describe('applyBadge', () => {
  it('sets the count', async () => {
    const set = vi.fn(async () => true);
    await applyBadge(set, { counts: counts(1, 1, 1) });
    expect(set).toHaveBeenCalledWith(3);
  });
  it('clears when none are open', async () => {
    const set = vi.fn(async () => true);
    await applyBadge(set, { counts: counts(0, 0, 0) });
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

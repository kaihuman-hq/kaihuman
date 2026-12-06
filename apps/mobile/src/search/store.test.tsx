import { getCoreStorage, githubFileStore } from '@kaihuman/core';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { syncRevision } from '../sync/status.js';
import {
  recentSearches,
  rememberSearch,
  removeRecentSearch,
  resetWarmState,
  useSearchIndex,
  warmSearchContent,
} from './store.js';

const entry = (path: string) => ({ path, sha: 's', type: 'blob' }) as never;
const tree = (...paths: string[]) => paths.map(entry);

let open: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  resetWarmState();
  githubFileStore.openFiles.value = {};
  githubFileStore.loadedRepo.value = 'o/a';
  githubFileStore.tree.value = tree('a.md', 'b.md');
  open = vi.spyOn(githubFileStore, 'openFile').mockResolvedValue(undefined as never);
});

afterEach(() => {
  cleanup();
  open.mockRestore();
});

describe('warmSearchContent', () => {
  it('does not refetch paths already tried, and fetches only new ones after a tree change', async () => {
    await warmSearchContent(() => true, vi.fn());
    expect(open).toHaveBeenCalledTimes(2);
    await warmSearchContent(() => true, vi.fn());
    expect(open).toHaveBeenCalledTimes(2);
    githubFileStore.tree.value = tree('a.md', 'b.md', 'c.md');
    await warmSearchContent(() => true, vi.fn());
    expect(open).toHaveBeenCalledTimes(3);
    expect(open).toHaveBeenLastCalledWith('c.md');
  });

  it('warms again after a repo switch', async () => {
    await warmSearchContent(() => true, vi.fn());
    githubFileStore.loadedRepo.value = 'o/b';
    await warmSearchContent(() => true, vi.fn());
    expect(open).toHaveBeenCalledTimes(4);
  });

  it('stops at the first failure and retries those paths later', async () => {
    githubFileStore.tree.value = tree('a.md', 'b.md', 'c.md', 'd.md', 'e.md');
    open.mockRejectedValueOnce(new Error('offline'));
    await warmSearchContent(() => true, vi.fn());
    expect(open).toHaveBeenCalledTimes(4);
    await warmSearchContent(() => true, vi.fn());
    expect(open).toHaveBeenCalledTimes(9);
  });
});

describe('useSearchIndex', () => {
  it('warms once across sync revision bumps', async () => {
    renderHook(() => useSearchIndex());
    await waitFor(() => expect(open).toHaveBeenCalledTimes(2));
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        syncRevision.value += 1;
      });
    }
    await new Promise((r) => setTimeout(r, 50));
    expect(open).toHaveBeenCalledTimes(2);
  });
});

describe('removeRecentSearch', () => {
  it('drops one recent and persists the rest', () => {
    recentSearches.value = [];
    rememberSearch('alpha');
    rememberSearch('beta');
    removeRecentSearch('alpha');
    expect(recentSearches.value).toEqual(['beta']);
    expect(getCoreStorage().getItem('kh.mobile.recent-searches')).toBe('["beta"]');
  });
});

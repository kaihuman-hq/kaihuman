import { describe, expect, it, vi } from 'vitest';
import { type CacheReadStore, createCacheFirstReader } from './cache-read.js';
import { canServeFromCache, shouldFullLoad } from './revalidate.js';

describe('canServeFromCache', () => {
  it('needs an open copy', () => {
    expect(canServeFromCache(undefined, { sha: 'a' }, false)).toBe(false);
    expect(canServeFromCache(undefined, undefined, true)).toBe(false);
  });
  it('serves when the tree sha matches', () => {
    expect(canServeFromCache({ sha: 'a' }, { sha: 'a' }, false)).toBe(true);
  });
  it('refetches when the tree sha differs', () => {
    expect(canServeFromCache({ sha: 'a' }, { sha: 'b' }, false)).toBe(false);
  });
  it('serves dirty copies whatever the tree says', () => {
    expect(canServeFromCache({ sha: 'a' }, { sha: 'b' }, true)).toBe(true);
  });
  it('serves when the tree has no entry or an unknown sha', () => {
    expect(canServeFromCache({ sha: 'a' }, undefined, false)).toBe(true);
    expect(canServeFromCache({ sha: 'a' }, { sha: '' }, false)).toBe(true);
  });
});

describe('shouldFullLoad', () => {
  it('loads when no repo has been loaded or the repo changed', () => {
    expect(shouldFullLoad(null, 'o/r', 3)).toBe(true);
    expect(shouldFullLoad('o/a', 'o/r', 3)).toBe(true);
  });
  it('loads when the tree is empty', () => {
    expect(shouldFullLoad('o/r', 'o/r', 0)).toBe(true);
  });
  it('syncs otherwise', () => {
    expect(shouldFullLoad('o/r', 'o/r', 3)).toBe(false);
  });
  it('loads when there is no current repo (the store decides what to do)', () => {
    expect(shouldFullLoad(null, null, 0)).toBe(true);
  });
});

describe('createCacheFirstReader revalidation', () => {
  const setup = (fetched: string) => {
    let open: Record<string, { content: string; sha: string }> = {
      'a.md': { content: 'shown', sha: '1' },
    };
    const store: CacheReadStore = {
      openFiles: { peek: () => open },
      tree: { peek: () => [{ path: 'a.md', sha: '2' }] },
      dirtyFiles: { peek: () => new Set<string>() },
      openFile: async () => {
        open = { 'a.md': { content: fetched, sha: '2' } };
      },
      restoreCached: async () => false,
    };
    const onRevalidated = vi.fn();
    return { reader: createCacheFirstReader(store, onRevalidated), onRevalidated };
  };

  it('does not notify when the refetched text equals what was shown', async () => {
    const t = setup('shown');
    await t.reader.read('a.md');
    await vi.waitFor(() => expect(t.onRevalidated).not.toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(t.onRevalidated).not.toHaveBeenCalled();
  });

  it('notifies once when the text differs', async () => {
    const t = setup('new');
    await t.reader.read('a.md');
    await vi.waitFor(() => expect(t.onRevalidated).toHaveBeenCalledTimes(1));
  });
});

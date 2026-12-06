import { getCoreStorage, githubFileStore } from '@kaihuman/core';
import { signal } from '@preact/signals';
import { useEffect, useState } from 'react';
import { useSyncRevision } from '../sync/index.js';
import { useSignalValue } from '../views/use-signal.js';
import { parseRecentSearches, withoutRecentSearch, withRecentSearch } from './search.js';
import { cachedRead, refreshSearchIndex, searchIndex } from './shared-index.js';
import { pickWarmPaths } from './warm.js';

export { cachedRead, refreshSearchIndex, searchIndex } from './shared-index.js';

const RECENTS_KEY = 'kh.mobile.recent-searches';

const loadRecents = (): string[] => {
  try {
    return parseRecentSearches(getCoreStorage().getItem(RECENTS_KEY));
  } catch {
    return [];
  }
};

const saveRecents = (list: string[]) => {
  try {
    getCoreStorage().setItem(RECENTS_KEY, JSON.stringify(list));
  } catch {
    // History is a convenience; a failed write must not break opening a result.
  }
};

export const recentSearches = signal<string[]>(loadRecents());

export function rememberSearch(query: string): void {
  recentSearches.value = withRecentSearch(recentSearches.value, query);
  saveRecents(recentSearches.value);
}

export function removeRecentSearch(query: string): void {
  recentSearches.value = withoutRecentSearch(recentSearches.value, query);
  saveRecents(recentSearches.value);
}

export function clearRecentSearches(): void {
  recentSearches.value = [];
  saveRecents([]);
}

const WARM_LIMIT = 300;
const WARM_BATCH = 4;

// Paths already fetched for the repo this process warmed last: a sync or tree change must not
// refetch them, and a repo switch starts over.
let warmedRepo: string | null = null;
let warmedPaths = new Set<string>();

/** For tests: forgets which repo and paths were warmed. */
export function resetWarmState(): void {
  warmedRepo = null;
  warmedPaths = new Set();
}

/**
 * Fetches content of files not opened yet, a few at a time, so content search covers the repo.
 * Skips paths this process already tried for the repo. Stops at the first failure (offline) or
 * when `isLive` turns false; the cache serves it later.
 */
export async function warmSearchContent(isLive: () => boolean, onBatch: () => void): Promise<void> {
  const repo = githubFileStore.loadedRepo.peek();
  if (!repo) return;
  if (repo !== warmedRepo) {
    warmedRepo = repo;
    warmedPaths = new Set();
  }
  const tried = warmedPaths;
  const paths = pickWarmPaths(
    githubFileStore.tree.peek(),
    (p) => tried.has(p) || cachedRead(p) !== null,
    WARM_LIMIT,
  );
  for (let i = 0; i < paths.length && isLive(); i += WARM_BATCH) {
    const batch = paths.slice(i, i + WARM_BATCH);
    try {
      await Promise.all(batch.map((p) => githubFileStore.openFile(p)));
    } catch {
      return;
    }
    for (const p of batch) tried.add(p);
    if (isLive()) onBatch();
  }
}

/**
 * Keeps the index current while a screen is mounted and returns a number that changes when it
 * does, so the screen queries again.
 */
export function useSearchIndex(): number {
  const rev = useSyncRevision();
  const tree = useSignalValue(githubFileStore.tree);
  const [version, setVersion] = useState(searchIndex.version);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `rev` and `tree` are the triggers
  useEffect(() => {
    let live = true;
    void refreshSearchIndex().then(() => {
      if (live) setVersion(searchIndex.version);
    });
    return () => {
      live = false;
    };
  }, [rev, tree]);
  // Warming is deferred past the push animation and keyed on the tree only, so sync bumps never
  // restart it; `warmSearchContent` skips what it already tried.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `tree` is the trigger
  useEffect(() => {
    let live = true;
    // InteractionManager is gone from react-native 0.88; an idle callback also runs after the
    // push animation. Hermes provides it; the timer covers jsdom.
    const idle = (globalThis as { requestIdleCallback?: (cb: () => void) => number })
      .requestIdleCallback;
    const cancelIdle = (globalThis as { cancelIdleCallback?: (id: number) => void })
      .cancelIdleCallback;
    const start = () => {
      void warmSearchContent(
        () => live,
        () =>
          void refreshSearchIndex().then(() => {
            if (live) setVersion(searchIndex.version);
          }),
      );
    };
    const handle = idle ? idle(start) : setTimeout(start, 0);
    return () => {
      live = false;
      if (idle) cancelIdle?.(handle as number);
      else clearTimeout(handle as ReturnType<typeof setTimeout>);
    };
  }, [tree]);
  return version;
}

import { useLocalSearchParams, useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SearchDoc } from '../search/documents.js';
import { openTarget } from '../search/open.js';
import {
  clearRecentSearches,
  recentSearches,
  rememberSearch,
  removeRecentSearch,
  searchIndex,
  useSearchIndex,
} from '../search/store.js';
import { SearchView } from '../views/search-view.js';
import { useSignalValue } from '../views/use-signal.js';

const DEBOUNCE_MS = 120;

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

export function SearchScreen() {
  const router = useRouter();
  const { q } = useLocalSearchParams<{ q?: string | string[] }>();
  const initial = (Array.isArray(q) ? q[0] : q) ?? '';
  const [query, setQuery] = useState(initial);
  const version = useSearchIndex();
  const recents = useSignalValue(recentSearches);
  const debounced = useDebounced(query, DEBOUNCE_MS);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` signals a changed index
  const groups = useMemo(() => searchIndex.search(debounced), [debounced, version]);

  const pickRecent = useCallback((recent: string) => {
    // Re-picking moves it to the top, like opening a result does.
    rememberSearch(recent);
    setQuery(recent);
  }, []);

  const open = useCallback(
    (doc: SearchDoc) => {
      rememberSearch(query);
      openTarget(doc.target, {
        push: (href) => router.push(href as never),
        openUrl: (url) => void openBrowserAsync(url),
      });
    },
    [query, router],
  );

  return (
    <SearchView
      query={query}
      onQueryChange={setQuery}
      groups={groups}
      recents={recents}
      onOpen={open}
      onPickRecent={pickRecent}
      onClearRecents={clearRecentSearches}
      onRemoveRecent={removeRecentSearch}
      onSubmit={rememberSearch}
    />
  );
}

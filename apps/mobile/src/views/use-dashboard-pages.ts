import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type DashboardPage, takeLatest } from '../screens/dashboards.js';
import { setLoadedTiles } from '../screens/loaded-tiles.js';

interface Loaded {
  pages: DashboardPage[];
  defaulted: boolean;
}

// Pages of the last load, so coming back to the tab paints them at once and revalidates behind.
let snapshot: (Loaded & { key: string }) | null = null;

export const resetDashboardSnapshot = (): void => {
  snapshot = null;
};

const samePages = (a: readonly DashboardPage[], b: readonly DashboardPage[]): boolean =>
  a.length === b.length &&
  a.every((p, i) => {
    const q = b[i] as DashboardPage;
    return (
      p.id === q.id &&
      p.name === q.name &&
      p.files.length === q.files.length &&
      p.files.every((f, j) => f.path === q.files[j]?.path && f.content === q.files[j]?.content)
    );
  });

const MINUTE_MS = 60_000;
/** Tiles show minute-level time, so a newer `Date` inside the same minute is not a change. */
export const sameMinute = (a: Date, b: Date): boolean =>
  Math.floor(a.getTime() / MINUTE_MS) === Math.floor(b.getTime() / MINUTE_MS);

/**
 * Dashboard pages with stale-while-revalidate: state starts from the last load for the same
 * repo, and a reload that read identical content changes nothing (no re-render of the pager).
 */
export function useDashboardPages({
  load,
  rev,
  cacheKey,
}: {
  load: () => Promise<Loaded>;
  rev: number;
  cacheKey: string;
}) {
  const cached = snapshot?.key === cacheKey ? snapshot : null;
  const [pages, setPages] = useState<DashboardPage[]>(() => cached?.pages ?? []);
  const [defaulted, setDefaulted] = useState(() => cached?.defaulted ?? false);
  const [loading, setLoading] = useState(!cached);
  const [now, setNow] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const current = useRef(pages);
  current.current = pages;
  const loadRef = useRef(load);
  loadRef.current = load;

  const loadLatest = useMemo(() => takeLatest(() => loadRef.current()), []);

  /** Moves `now` only across a minute boundary; the same `Date` keeps the state (and render) as is. */
  const touchNow = useCallback(
    () => setNow((prev) => (sameMinute(prev, new Date()) ? prev : new Date())),
    [],
  );

  const reload = useCallback(async () => {
    const result = await loadLatest();
    if (!result) return;
    setDefaulted(result.defaulted);
    if (!samePages(current.current, result.pages)) {
      setPages(result.pages);
      // The ＋ menu builds its Track entries from these.
      setLoadedTiles(result.pages.flatMap((p) => p.files));
    }
    touchNow();
  }, [loadLatest, touchNow]);

  const run = useCallback(async () => {
    try {
      await reload();
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check your connection and try again.');
    }
  }, [reload]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `rev` re-reads after a sync
  useEffect(() => {
    run().finally(() => setLoading(false));
  }, [run, rev]);

  useEffect(() => {
    if (!loading) snapshot = { key: cacheKey, pages, defaulted };
  }, [cacheKey, pages, defaulted, loading]);

  return { pages, setPages, defaulted, loading, error, now, touchNow, reload, run };
}

/** Same page object when it does not own `path`, so memoised pages skip the re-render. */
export const patchFile =
  (path: string, content: string) =>
  (p: DashboardPage): DashboardPage =>
    p.files.some((f) => f.path === path)
      ? { ...p, files: p.files.map((f) => (f.path === path ? { path, content } : f)) }
      : p;

import { githubProfileStore } from '@kaihuman/core';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { nextDashboardId, saveDashboardEdits } from '../../../src/screens/dashboard-edit.js';
import { type DashboardPage, loadDashboards } from '../../../src/screens/dashboards.js';
import { githubContentFiles } from '../../../src/screens/file-editor-screen.js';
import { tileWrite } from '../../../src/screens/loaded-tiles.js';
import { useFocusRefresh, useSyncRevision } from '../../../src/sync/hooks.js';
import { optimisticWrite } from '../../../src/sync/optimistic.js';
import { refreshAll } from '../../../src/sync/runtime.js';
import type { DashboardEditor } from '../../../src/views/dashboard-editor.js';
import { DashboardPager } from '../../../src/views/dashboard-pager.js';
import { useDashboardPages } from '../../../src/views/use-dashboard-pages.js';
import { useSignalValue } from '../../../src/views/use-signal.js';

const patchFile =
  (path: string, content: string) =>
  (p: DashboardPage): DashboardPage => ({
    ...p,
    files: p.files.map((f) => (f.path === path ? { path, content } : f)),
  });

export default function Dashboard() {
  const router = useRouter();
  // Sync is automatic (launch, foreground, focus, poll, write); `rev` re-reads after one.
  const rev = useSyncRevision();
  useFocusRefresh();
  const retry = useCallback(() => void refreshAll({ reason: 'pull' }), []);

  const load = useCallback(async () => {
    await githubContentFiles.refresh();
    return loadDashboards(githubContentFiles);
  }, []);
  const { pages, setPages, defaulted, loading, error, now, touchNow, reload } = useDashboardPages({
    load,
    rev,
    cacheKey: githubProfileStore.currentRepo.peek()?.full_name ?? '',
  });

  // Edits re-read the config and save through the sync engine's normal write path. The tree only
  // changes with a sync or an edit, so the editor keeps its identity in between.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `rev` marks a sync; `pages` an edit
  const tree = useMemo(
    () =>
      githubContentFiles
        .tree()
        .filter((i) => i.type !== 'tree')
        .map((i) => i.path),
    [rev, pages],
  );
  const editor: DashboardEditor = useMemo(
    () => ({
      tree,
      onEdit: async (edits) => {
        const fallback = defaulted
          ? { shown: pages[0]?.files.map((f) => f.path) ?? [] }
          : undefined;
        await saveDashboardEdits(githubContentFiles, edits, fallback);
        await reload();
      },
      onCreateFile: (path, content) => githubContentFiles.create(path, content),
      newDashboardId: () => nextDashboardId(githubContentFiles),
    }),
    [tree, defaulted, pages, reload],
  );

  // A ＋ menu or quick-entry write shows on the tiles without waiting for a sync.
  const written = useSignalValue(tileWrite);
  useEffect(() => {
    if (!written) return;
    setPages((prev) => prev.map(patchFile(written.path, written.content)));
    touchNow();
  }, [written, setPages, touchNow]);

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <DashboardPager
        pages={pages}
        defaulted={defaulted}
        now={now}
        loading={loading}
        error={error}
        onRefresh={retry}
        editor={editor}
        onNavigate={(href) => router.push(href as never)}
        onCreateFile={(path, content) => githubContentFiles.create(path, content)}
        onWrite={(path, content) =>
          optimisticWrite({
            apply: () => {
              const before = pages.flatMap((p) => p.files).find((f) => f.path === path)?.content;
              setPages((prev) => prev.map(patchFile(path, content)));
              touchNow();
              return before;
            },
            write: () => githubContentFiles.write(path, content),
            rollback: (before) => {
              if (before !== undefined) setPages((prev) => prev.map(patchFile(path, before)));
            },
          })
        }
      />
    </>
  );
}

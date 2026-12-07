import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { githubContentFiles } from '../screens/file-editor-screen.js';
import { updateLoadedTile, useLoadedTiles } from '../screens/loaded-tiles.js';
import {
  CAPTURE_ACTIONS,
  lastAction,
  loadUsage,
  performQuickAction,
  type QuickMenuAction,
  type QuickUsage,
  recordUse,
  saveUsage,
  trackActions,
  usageCaption,
  usesToday,
} from '../screens/quick-menu.js';
import { haptics } from '../ui/index.js';
import { glanceForFile } from './glance-for-file.js';
import type { QuickMenuProps } from './quick-menu.js';

/** State and actions behind the ＋ tab and its menu; `navigate` is the router push. */
export function useQuickMenu(navigate: (href: string) => void) {
  const files = useLoadedTiles();
  const usageRef = useRef<QuickUsage | null>(null);
  const [open, setOpen] = useState(false);
  // Storage and glances are skipped until the menu is first used: this hook mounts under every
  // pushed screen, and most never open it.
  const [usage, setUsage] = useState<QuickUsage | null>(null);
  // Glances depend on the clock (habit done today, timer running); re-read on each open.
  const [openedAt, setOpenedAt] = useState<Date | null>(null);

  const track = useMemo(
    () => (openedAt ? trackActions(files, (f) => glanceForFile(f, openedAt)) : []),
    [files, openedAt],
  );
  const last = usage ? lastAction(usage, [...CAPTURE_ACTIONS, ...track]) : null;

  const run = useCallback(
    async (action: QuickMenuAction) => {
      setOpen(false);
      const now = new Date();
      const outcome = await performQuickAction(action, {
        navigate,
        files: githubContentFiles,
        glanceFor: (f) => glanceForFile(f, now),
        now,
      });
      if (outcome.kind === 'failed') {
        haptics.error();
        Alert.alert(`Could not run “${action.label}”`, outcome.error);
        return;
      }
      if (outcome.kind === 'written') {
        updateLoadedTile(outcome.path, outcome.content);
        haptics.success();
      }
      // An updater must stay pure (Strict Mode double-invokes it), so the write lives here.
      const next = recordUse(usageRef.current ?? loadUsage(now), action.id, now);
      usageRef.current = next;
      saveUsage(next);
      setUsage(next);
    },
    [navigate],
  );

  /** Loads usage and glances on first use; later calls only refresh the clock. */
  const arm = useCallback(() => {
    const now = new Date();
    setOpenedAt(now);
    if (!usageRef.current) {
      usageRef.current = loadUsage(now);
      setUsage(usageRef.current);
    }
  }, []);
  const toggle = useCallback(() => {
    if (!open) arm();
    setOpen(!open);
  }, [open, arm]);
  const close = useCallback(() => setOpen(false), []);
  /** Long-press ＋: the last action, or the menu when there is none yet. */
  const repeatLast = useCallback(() => {
    // Not armed yet: long-press must still repeat the last action, so resolve it from storage now.
    const target =
      last ??
      (usageRef.current
        ? null
        : lastAction(loadUsage(new Date()), [
            ...CAPTURE_ACTIONS,
            ...trackActions(files, (f) => glanceForFile(f, new Date())),
          ]));
    if (target) {
      arm();
      void run(target);
    } else {
      arm();
      setOpen(true);
    }
  }, [last, run, arm, files]);

  const menu: Omit<QuickMenuProps, 'bottomOffset' | 'progress'> = {
    open,
    capture: CAPTURE_ACTIONS,
    track,
    last:
      last && usage
        ? { action: last, caption: usageCaption(usesToday(usage, last.id, new Date())) }
        : null,
    onRun: (a) => void run(a),
    onClose: close,
  };
  return { open, toggle, close, repeatLast, menu };
}

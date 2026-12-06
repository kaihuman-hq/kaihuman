import { Logger } from '@kaihuman/core';
import { effect } from '@preact/signals';
import { type AuthRecovery, isAuthFailure } from './auth-recovery.js';
import { shouldFullLoad } from './revalidate.js';
import { type SyncStatus, type SyncTrigger, syncRevision, syncStatus } from './status.js';

const logger = new Logger('Sync');

interface Readable<T> {
  peek(): T;
  readonly value: T;
}

/** The part of `githubFileStore` a run uses; injected so the engine is tested with fakes. */
export interface SyncStoreSlice {
  loadedRepo: Readable<string | null>;
  tree: Readable<readonly { path: string; sha?: string }[]>;
  openFiles: Readable<Readonly<Record<string, { content: string }>>>;
  dirtyFiles: Readable<ReadonlySet<string>>;
  fileConflicts: Readable<Readonly<Record<string, unknown>>>;
  error: Readable<string | null>;
  loadTree(): Promise<unknown>;
  syncNow(): Promise<unknown>;
  flushOutbox(): Promise<void>;
  flushPendingWrites(): Promise<void>;
  resolveConflict(path: string, resolution: 'keep_local' | 'use_remote'): void;
}

export interface SyncEngineDeps {
  store: SyncStoreSlice;
  /** Full name of the selected repository, or null. */
  currentRepo(): string | null;
  /** `load` opens every todo file so the snapshot `sync` writes is complete (widget-bridge.ts). */
  widgets: { load(): Promise<unknown>; reconcile(): Promise<unknown>; sync(): Promise<unknown> };
  reschedule(): Promise<void> | void;
  isOnline(): boolean;
  /** Asks the scheduler for a debounced 'write' run (used after a conflict decision). */
  requestWrite(): void;
  /** Called when a run fails with a 401: checks, replaces or ends the session (auth-recovery.ts). */
  recoverAuth?: () => Promise<AuthRecovery>;
  now?: () => number;
}

export interface SyncEngine {
  run(trigger: SyncTrigger): Promise<boolean>;
  resolveConflict(path: string, choice: 'keep_local' | 'use_remote'): void;
  dispose(): void;
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function createSyncEngine(deps: SyncEngineDeps): SyncEngine {
  const { store } = deps;
  const now = deps.now ?? Date.now;

  const patch = (next: Partial<SyncStatus>) => {
    syncStatus.value = { ...syncStatus.peek(), ...next };
  };

  // Pending and conflicts must follow edits made between runs, not only the run's own result.
  const stopTracking = effect(() => {
    const pending = store.dirtyFiles.value.size;
    const conflicts = Object.keys(store.fileConflicts.value);
    const prev = syncStatus.peek();
    if (
      prev.pending === pending &&
      prev.conflicts.length === conflicts.length &&
      prev.conflicts.every((c, i) => c === conflicts[i])
    ) {
      return;
    }
    patch({ pending, conflicts });
  });

  // Widget and notification work must not stop the data sync that precedes it.
  const bestEffort = async (label: string, work: () => Promise<unknown> | unknown) => {
    try {
      await work();
    } catch (err) {
      logger.error(`Sync: ${label} failed`, err);
    }
  };

  // What screens render, reduced to what a reload could show differently. Pending edits are
  // left out on purpose: they reach the UI through `syncStatus`, and our own push keeps the
  // content reference of an open file, so it must not look like a remote change.
  const fingerprint = () => {
    const tree = new Map(store.tree.peek().map((t) => [t.path, t.sha]));
    return {
      tree,
      open: store.openFiles.peek(),
      conflicts: Object.keys(store.fileConflicts.peek()).sort().join('\0'),
    };
  };

  const screensChanged = (before: ReturnType<typeof fingerprint>) => {
    const after = fingerprint();
    if (before.conflicts !== after.conflicts) return true;
    if (before.tree.size !== after.tree.size) return true;
    for (const [path, sha] of after.tree) {
      if (!before.tree.has(path)) return true;
      const wasOpen = before.open[path];
      const isOpen = after.open[path];
      if (wasOpen && isOpen) {
        if (wasOpen.content !== isOpen.content) return true;
      } else if (before.tree.get(path) !== sha) return true;
    }
    for (const [path, file] of Object.entries(after.open)) {
      const prev = before.open[path];
      if (prev && prev.content !== file.content) return true;
    }
    return false;
  };

  /** 'synced' when the remote side may have changed what screens show; 'skipped' pulled nothing. */
  async function pull(): Promise<'synced' | 'unchanged' | 'skipped'> {
    if (shouldFullLoad(store.loadedRepo.peek(), deps.currentRepo(), store.tree.peek().length)) {
      await store.loadTree();
      // loadTree reports failures through `error` instead of throwing.
      const error = store.error.peek();
      if (error) throw new Error(error);
      return 'synced';
    }
    const outcome = await store.syncNow();
    return outcome === 'synced' || outcome === 'skipped' ? outcome : 'unchanged';
  }

  async function run(trigger: SyncTrigger): Promise<boolean> {
    const ok = await attempt(trigger);
    const { error } = syncStatus.peek();
    if (ok || !deps.recoverAuth || !isAuthFailure(error)) return ok;
    const outcome = await deps.recoverAuth();
    // The token works (now): one retry clears the banner instead of waiting for the next poll.
    if (outcome === 'valid' || outcome === 'replaced') return attempt(trigger);
    // The login screen explains it; a "Bad credentials" banner behind it would only confuse.
    if (outcome === 'signed-out') patch({ phase: 'idle', error: null });
    return false;
  }

  async function attempt(trigger: SyncTrigger): Promise<boolean> {
    patch({ phase: 'syncing' });
    let failure: string | null = null;
    // Screens reload on every bump, and a reload can start another refresh, so bump only when
    // what they show changed; a pulled head or our own push that leaves content alone must not.
    const before = fingerprint();
    let pulled = false;
    try {
      if (trigger === 'write') {
        await store.flushPendingWrites();
        // Push first: the user's edit should not wait on a pull round trip. A 409 against a
        // moved remote falls through to reconcile as before.
        await store.flushOutbox();
      }
      let outcome = await pull();
      await bestEffort('widget load', () => deps.widgets.load());
      await bestEffort('widget reconcile', () => deps.widgets.reconcile());
      await store.flushOutbox();
      // syncNow skips while a save is in flight; the outbox has settled it, so pull now. Counting
      // the run as fresh without a pull would hide web edits until the next poll.
      if (outcome === 'skipped') outcome = await pull();
      pulled = outcome !== 'skipped';
      // Edits that are still unsent and not conflicted failed to push.
      const stuck = [...store.dirtyFiles.peek()].some((p) => !(p in store.fileConflicts.peek()));
      if (stuck && store.error.peek()) failure = store.error.peek();
      await bestEffort('widget sync', () => deps.widgets.sync());
      await bestEffort('notification reschedule', () => deps.reschedule());
    } catch (err) {
      failure = messageOf(err);
    }
    if (screensChanged(before)) syncRevision.value += 1;
    const pending = store.dirtyFiles.peek().size;
    const conflicts = Object.keys(store.fileConflicts.peek());
    if (failure === null && !pulled) {
      // Not an error, but not fresh either: the scheduler keeps the data stale and tries again.
      patch({ phase: 'idle', pending, conflicts });
      return false;
    }
    if (failure === null) {
      patch({ phase: 'idle', lastSyncedAt: now(), pending, conflicts, error: null });
      return true;
    }
    patch({ phase: deps.isOnline() ? 'error' : 'offline', pending, conflicts, error: failure });
    return false;
  }

  return {
    // Never throws: a throw from the scheduler's run would look like a crash to every caller.
    run: (trigger) =>
      run(trigger).catch((err) => {
        logger.error('Sync run crashed', err);
        patch({ phase: 'error', error: messageOf(err) });
        return false;
      }),
    resolveConflict(path, choice) {
      store.resolveConflict(path, choice);
      deps.requestWrite();
    },
    dispose: stopTracking,
  };
}

# Mobile perf — round 3: final evaluation and implementation plan

2026-12-06. Builds on `round1.md` and `round2.md`. No code changed in this round.
Paths relative to `apps/mobile/`; `core:` = `packages/core/src/`; `store:` = `core:stores/github-file.store.ts`.
Line numbers come from code reading on commit `4b0613e`: re-check them before editing.

## 1. What round 3 checked

`node_modules` is now installed (`pnpm install --frozen-lockfile`), so the open points of round 2 are closed:

| Open point | Result |
|---|---|
| Tabs `lazy` | `true` by default (expo-router 58.0.30, vendored bottom-tabs). |
| `freezeOnBlur` | **Off** for tabs and native-stack; `enableFreeze` is never called. Blurred tabs and screens under the top of the stack keep re-rendering. |
| Metro inline requires | **Off** (`@expo/metro-config` 58.0.21 sets `inlineRequires: false`; `metro.config.js` does not override). `asyncRoutes` is web-only by default. |
| FlatList | `windowSize` 21, `initialNumToRender` 10: the dashboard pager mounts every page. |
| React | 19.3 on RN 0.88.1, so `useDeferredValue` defers. No React Compiler. |
| `parseTodos` cost | 200 todos (34 KB): 1.5 ms parse, 0.2 ms serialize on V8. 1000 todos: 3.5 ms. Estimate ×3–10 on Hermes = 5–35 ms per file. |
| Test baseline | `pnpm --filter @kaihuman/mobile test`: 1667 tests, 64 s. One dashboard `onEdit` test failed once and passed on the next run (flaky before this plan; do not skip it, report it if it fails). `check-types` passes. |

## 2. Round-2 designs challenged

| Round-2 design | Verdict | Why |
|---|---|---|
| T1.1 drop `await saveFile` in `createFile` | **Unsafe as written → changed** | `createFile` is shared with the console. `apps/console/src/lib/ideas-files.ts:57-66` checks `dirtyFiles` right after `await createFile` to detect a failed PUT and roll back. Make it an opt-in option; the console default stays. Also `createFile` swallows record-write errors: in deferred mode a failed disk write must fall back to the awaited PUT, or a kill loses the file. |
| T1.2 push before pull on `write` | Keep | `saveFile` is sha-checked; 409/422 already go to `reconcile`. |
| T1.3 adopt the PUT commit as `lastHead` | **Dropped** | Its only user-visible gain is removing the second reload wave. Task 10 removes that wave without touching head tracking. What is left is one tree listing per save, off the interaction path. Not worth a data-visibility risk. |
| T1.4 outbox disk scan once per process | Keep, with guards | Verified: every writer of a dirty record adds to `dirtyFiles` first (`store:874,1118`; only `dirty: true` writers are `store:200,1135`), so after one good scan `dirtyFiles` covers the disk. Guard: a timed-out or failed scan must not count as a scan. |
| T1.5 no dismiss delay | Changed | Keep a short cue (300 ms) so the green check is seen. |
| T1.6 omit `baseContent` | **Dropped** | Shared record format with the console's IndexedDB; no perceived gain. |
| T2 new content-change channel in core | **Overengineered → reduced** | A mobile-only content-identity filter plus a debounce in front of the two heavy subscribers gives the same result with no core change. Spotlight, drain, `layoutStore` laziness, sync native module calls (N12, single unverified read) stay as they are. |
| T3.1 parsed cache "must freeze or clone" | Risk does not exist | Verified: no controller mutates parsed data. `setStatus`/`updateTodoText` copy (`packages/formats/src/todos.ts:502-517`); controllers reassign `entry.data`. A shared parse is safe. Also the parse is cheap (table above): the cache matters as an **identity token** for "nothing changed", not for parse time. |
| T3.2 fewer `syncRevision` bumps | Keep, sharpened | Today a bump follows every own push twice: the dirty set changes (`sync/engine.ts:142`), then `runSync` returns `'synced'` for our own commit. Derive "changed" from store facts (below, task 10). |
| T4.1 `tokenHydrated` at once | Keep | The Keychain wipe is gated by the separate local `hydrated` flag (`runtime/token-sync.ts:44,71`), not by the signal. |
| T4.3 skip the GET for a fresh cached file | Keep, opt-in, with one hard condition | `store:820` "Always revalidate" is deliberate for the console. New hazard found: `runSync` returns `'unchanged'` when the head did not move (`store:476`), so a file restored from a stale cache is refreshed only if the tree refresh reconciles open files. Task 8 must prove that with a test or not ship. |
| T4.2, T4.4, T4.5, T4.6 (cold start) | **Out of this plan** | The complaint is navigation and save. T4.2 changes `repoReady` timing for cold-launch captures. See section 5. |
| T5 debounced KV persist | Keep, reduced | Only keys that are pure UI memory (prefix `kh_mobile_` / `kh.mobile.`). Repo, auth, migration and password keys stay immediate. The driver already skips unchanged text (`sync/persistent-storage.ts:96`). Tree-record debounce dropped (task 6 depends on an immediate tree write). |
| T6 `memo(ListRow)` everywhere | **Reduced** | Callers pass fresh closures, so `memo` alone does nothing and risks stale swipe actions. Take the parts that work without stable props: no layout animation on long lists, stable context value, deferred filter text, pager window. Virtualization and the uncontrolled editor input are out. |
| T7 logger level | Keep | `Logger.setLevel` exists (`core:logger.ts:20`), no caller. |

**Missed by rounds 1–2, high impact:**
- **`freezeOnBlur` is off.** Turning it on stops every blurred tab and covered stack screen from re-rendering on signal and `syncRevision` changes. One option, largest effect per line (task 3).
- **Search is now a tab** and stays mounted after the first visit, so its warm loop (up to 300 `openFile` calls) restarts on every sync bump and tree change for the rest of the session (task 5).

## 3. Selected set

Ranked by perceived effect for the risk:

1. Save: 300 ms dismiss (task 1), new-file save returns after the disk write (task 6), push before pull (task 9).
2. After-save and after-focus jank: no reload wave after own push (task 10), no widget/notification snapshot per `openFiles` change (task 4), outbox scan once (task 7), frozen blurred screens (task 3).
3. Navigation: cached first paint, no spinner frame (tasks 13, 14, 15), no network wait to open a cached file (task 8), lighter first push (task 17).
4. Lists and typing: tasks 12, 16, 18.

## 4. Tasks

### Rules for every task

- Done = `pnpm --filter @kaihuman/mobile test`, `pnpm run check` (Biome zero warnings + `tsc`) pass. Never skip or delete a test; change an assertion only where this plan changes the behaviour, and say so in the commit.
- Tests are vitest: `*.test.ts` (node project) or `*.test.tsx` (jsdom, `@testing-library/react`, setup `src/ui/test-setup.ts`). Count renders with a spy or a counting wrapper; `src/views/sync-refresh.test.tsx` is the pattern for `syncRevision` tests.
- No new dependencies.
- `doc/progress.md`: subagents do **not** edit it (parallel edits conflict). The integrator adds one dated entry per merged wave.
- Console version bump: only tasks 6, 7, 8 touch `packages/core`. They ship in **one** pull request with **one** `pnpm --filter @kaihuman/app-console version:bump` (commit `version.json` + `src/version.ts`). Those tasks also run `pnpm --filter @kaihuman/core test` and the console tests. All other tasks are mobile-only: no bump.
- Models: haiku = mechanical, sonnet = default, opus = store/sync change with data risk.

### Order and parallelism

| Wave | Tasks | Notes |
|---|---|---|
| 1 (all parallel) | 1, 2, 3, 4, 5, 6, 9, 11, 13, 14, 16, 17 | No shared files. |
| 2 | 7 (after 6), 10 (after 9), 12 (after 11), 15 (after 11), 19 (after 3) | 7 also edits `sync/persistent-storage.ts`: run 19 after 7 or in the same worktree. |
| 3 | 8 (after 7), 18 (after 12) | |

Core track (one worktree, one PR, sequential): 6 → 7 → 8.

---

### Task 1 — Capture sheet closes after 300 ms · haiku · no deps

- Files: `src/views/quick-capture-view.tsx` (`DISMISS_DELAY_MS`, `:85`), `src/views/capture.test.tsx`.
- Change: `DISMISS_DELAY_MS = 300`. Nothing else: haptic and green check stay.
- Tests: in `capture.test.tsx:55,80` pin the delay: not called at 250 ms, called once at 350 ms (today's test passes for any delay up to 1000 ms).
- Accept: both tests fail with 800, pass with 300.

### Task 2 — Release builds log errors only · haiku · no deps

- Files: `src/runtime/storage-entry.ts`, new `src/runtime/log-level.ts` + `log-level.test.ts`.
- Change: `applyLogLevel(dev: boolean)` calls `Logger.setLevel(ERROR)` when `dev` is false; `storage-entry.ts` (first import of `index.ts`) calls it with `__DEV__`.
- Tests: `applyLogLevel(false)` → a `Logger` debug call does not reach `console`; `applyLogLevel(true)` → it does. Restore the level after each test.
- Accept: tests pass; no change under `__DEV__`.

### Task 3 — Freeze blurred screens · sonnet · no deps

- Files: `app/(tabs)/_layout.tsx` (Tabs `screenOptions`), `app/_layout.tsx` or `src/navigation/stack-options.ts` (shared stack options), a test next to `stack-options.ts`.
- Change: `freezeOnBlur: true` in the tab `screenOptions` and in the shared native-stack options. First read `node_modules/expo-router/build/react-navigation/bottom-tabs/views/ScreenFallback.js:60` and `native-stack/views/NativeStackView.native.js:311` to confirm the option is read from screen options; if the tab navigator ignores it, call `enableFreeze(true)` from `react-native-screens` in `src/runtime/bootstrap.ts` instead.
- Risk: a frozen screen keeps state updates until it is focused again. A screen that must act while covered (none known) would wait. Modals over a frozen screen: check on device.
- Tests: unit test that the stack options hook and the tab options contain `freezeOnBlur: true` (extract the tab `screenOptions` to a constant to test it).
- Accept: tests pass. Device check list in the PR text: tab switch, push/pop, quick-capture modal over each tab, return from background.

### Task 4 — Widget and notification snapshots only when todo content changed · sonnet · no deps

- Files: new `src/sync/content-change.ts` + test; `src/adapters/widget-bridge.ts` (effect `:106-112`); `src/notifications/index.ts` (effect `~:118-124`); `src/runtime/bootstrap.ts` (background flush); `src/adapters/mobile-adapters.test.ts`.
- Change:
  1. `content-change.ts`: `watchContent(paths: (tree) => string[], onChange, {delayMs})`. One effect on `openFiles` + `currentRepo`. Keep `Map<path, content string>`; call `onChange` (debounced, 750 ms) only if a watched path's `content` is a different string, a watched path appeared or disappeared, or the repo changed. A sha-only change (own PUT) does not fire. Returns `{flush, stop}`.
  2. Bridge: replace the raw effect with `watchContent` over the todo + extras paths the snapshot builder reads. Keep `snapshotComplete()` and the `lastWritten` diff unchanged. The first complete snapshot after launch is written without the debounce.
  3. Notifications: same watcher (keep the effect on `notificationSettings`); remove its own 500 ms timer.
  4. Bootstrap: on `AppState` `inactive`/`background`, `flush()` both, so the widget is current before iOS suspends.
- Risk: widget up to 750 ms late in the foreground; none when backgrounding. No save-path risk.
- Tests: open 50 todo files in one tick → snapshot builder called once; `setOpenFile` with the same content and a new sha → 0 calls; one content edit → 1 call after 750 ms (fake timers); background event → immediate call; incomplete snapshot still not written (existing test stays green).
- Accept: tests pass; existing `WidgetBridge` tests pass with only timer advances added.

### Task 5 — Search warm runs once per repo · sonnet · no deps

- Files: `src/search/store.ts` (`:42-89`), its test file.
- Change: split the effect. Index refresh keeps deps `[rev, tree]`. The warm loop (`pickWarmPaths` → `openFile`, `WARM_LIMIT` 300) runs once per (process, repo): module-level `warmedRepo`; start it with `InteractionManager.runAfterInteractions` so it does not share the push animation; a `tree` change picks up only paths not yet tried.
- Risk: none for data. A file added remotely later is indexed when opened or on the next process start.
- Tests: mount, bump `syncRevision` 3× → `openFile` call count does not grow after the first pass; repo switch → warms again; first failure still stops the pass.
- Accept: tests pass.

### Task 6 — New-file save returns after the disk write · **opus** · no deps · **touches packages/core**

- Files: `store:1087-1146` (`createFile`), `core` store tests; `src/screens/quick-capture.ts:70`; `src/screens/file-editor-screen.ts:82`; their tests.
- Change:
  1. `createFile(path, content, options?: { push: 'await' | 'defer' })`, default `'await'` = today's behaviour. Console callers are not edited.
  2. `'defer'`: after memory + tree + `dirtyFiles`, await the record and tree writes; if **both** succeeded, return without `saveFile`. If no repo is set or either write threw, fall back to `await this.saveFile(path)` (same durability as today). The current `try/catch` swallows the error: restructure it so the outcome is known.
  3. Mobile callers pass `{ push: 'defer' }`. Both already call `notifyLocalWrite`, which schedules the push.
- Risk: a duplicate remote path is found at push time, not at create time: `saveFile` gets 422 → `reconcile` → existing conflict flow. Push errors show in the sync status, as for edits of existing files. After a kill, `runOutbox` restores the dirty record (sha `''`) and pushes; `mergeRemoteTree` keeps sha-`''` items (`store:392-400`).
- Tests (core): `defer` resolves while the GitHub mock is pending, with the file in `openFiles`, tree (sha `''`), `dirtyFiles`, and a `dirty: true` record + tree record in the DB fake; a new store instance on the same DB + `flushOutbox` PUTs it (kill-and-restart regression); record write throws → `createFile` awaits the PUT; default call still awaits the PUT (console regression, incl. the `ideas-files.ts` pattern: failed PUT leaves the path dirty after `await`). Mobile: capture of a new file resolves with the network mock unresolved and calls `notifyLocalWrite`.
- Accept: all above + `pnpm --filter @kaihuman/core test` + console tests.

### Task 7 — Outbox scans the disk once per process and repo · **opus** · after 6 · **touches packages/core**

- Files: `store:588-623` (`runOutbox`), `store:722-735` (repo switch); `src/sync/persistent-storage.ts` (`getAll`/list timeout); tests in both packages.
- Change:
  1. Store field `outboxScannedFor: string | null`. `runOutbox` runs `db.getAll('files')` + restore only when it differs from the current repo; set it after a scan that **resolved without error**. Clear it where `dirtyFiles` is cleared (`store:731`).
  2. Mobile storage: a list/read timeout must reject, not resolve `[]` (round 2: `cached()` returns `[]` after 5 s). Check how the console's IndexedDB path reports failure and keep it unchanged. If a rejecting `getAll` would break another caller, return a typed result for this call only.
  3. A failed scan: log, push what `dirtyFiles` holds, scan again on the next run.
- Risk: data-loss-adjacent. If "scanned" were set after an empty timeout, unsent edits from the previous launch would wait for the next launch. Guarded by 2 and 3.
- Tests: storage fake counts `getAll('files')` = 1 over 10 `flushOutbox` calls; edits made after the scan are still pushed (from `dirtyFiles`); scan rejects → count grows on the next run and nothing is marked; repo switch → scans again; new store instance with a dirty record on disk → pushed on the first run (regression).
- Accept: all above; engine tests unchanged.

### Task 8 — Open a cached file without a network round trip · **opus** · after 7 · **touches packages/core**

- Files: `store:800-830` (`loadFile`), store constructor/config; `src/sync/runtime.ts` or `src/adapters` (where mobile configures the store); tests.
- Change:
  1. Store option `revalidateOnOpen: 'always' | 'when-stale'`, default `'always'` (console unchanged). Mobile sets `'when-stale'`.
  2. `'when-stale'`: after `restoreFromCache` returns true, skip `getFileContent` when the file is not dirty, its sha is non-empty and equals the tree item's sha. Otherwise fetch as today.
  3. **Precondition, prove first:** every tree refresh (`loadTree` at launch and `runSync`) reconciles open files whose tree sha differs from the open sha (`store:511-512` does this in `runSync`; check the `loadTree` path). If `loadTree` does not, add the same loop there. Without this, a file restored against a stale cached tree stays stale while the head does not move.
- Risk: stale content until the next tree refresh (launch, foreground, 60 s poll). An edit made on stale content is saved with the old sha → 409 → three-way merge (existing path). Never skip for dirty or sha-`''` files.
- Tests: fresh clean record → 0 GETs; record sha ≠ tree sha → 1 GET; dirty record → 1 GET; **stale-then-sync regression:** open from cache, then the tree refresh lists a new sha → content is updated, both through `runSync` and through `loadTree`; default option → 1 GET (console regression).
- Accept: all above. If the precondition cannot be made true with a small change, stop and report; do not ship the skip.

### Task 9 — Push before pull on a write · sonnet · no deps

- Files: `src/sync/engine.ts:122-131`, `src/sync/engine.test.ts`.
- Change: for trigger `write`: `flushPendingWrites → flushOutbox → pull → widgets.load → widgets.reconcile → flushOutbox`. Other triggers unchanged. Keep the second `flushOutbox` (it pushes merges made by the pull).
- Risk: a push against a moved remote gets 409 → `reconcile` (existing). One extra round trip in that case.
- Tests: call-order test for `write` and for `poll`; `write` with a rejecting first PUT still pulls and still reports the stuck state as today.
- Accept: tests pass; no other engine test changed.

### Task 10 — Reload screens only when content changed · sonnet (opus if engine tests need restructuring) · after 9

- Files: `src/sync/engine.ts:84-87,133-142`, `src/sync/cache-read.ts:73-75`, `engine.test.ts`, `revalidate.test.ts`.
- Change: replace `changed || snapshot() !== before` with a content fingerprint taken before and after the run. Bump `syncRevision` iff one of:
  - the set of tree paths changed;
  - an open file's `content` string is not the same reference as before (own PUT keeps the reference: `store:1010`);
  - a tree item's sha changed for a path that is **not** open;
  - the set of conflicted paths changed.
  `cache-read.ts`: bump only when the revalidated content differs from what was shown.
- Before coding: grep the views for reads of `dirtyFiles`/pending state that rely on the bump to refresh. If any exists, give it its own signal read (`useSignalValue`) and keep its behaviour.
- Risk: a missed bump = stale screen until the next focus refresh. No data risk.
- Tests: own push only → 0 bumps over the two following runs (regression for the double wave); remote edit of an open file → 1; remote edit of an unopened file → 1; file added or removed remotely → 1; conflict appears/clears → 1; revalidation with equal content → 0.
- Accept: tests pass; `sync-refresh.test.tsx` passes unchanged.

### Task 11 — Parse each todo content once · sonnet · no deps

- Files: new `src/screens/todo-parse-cache.ts` + test; call sites: `src/screens/kanban-board.ts:109,153`, `src/components/widgets/todos-tile.ts` (10 sites), `board-overview-tile.ts:65`, `src/screens/todo-segments.ts:52`.
- Change: `parseTodosCached(content: string)`: `Map<string, TodoData>` keyed by the content string, LRU of 64. Returns the same object for the same content. Return type `Readonly<TodoData>` if it compiles without casts at the call sites; otherwise the plain type plus a comment that callers must not mutate (verified: none does). Leave `quick-capture.ts`, `todo-detail.ts` edit paths and `core:widget-sync.ts` alone.
- Tests: same content → same reference, parser called once (spy); different content → new parse; LRU evicts the oldest at 65.
- Accept: tests pass; no behaviour change in existing tile and board tests.

### Task 12 — Board, tasks and detail: no re-render on an unchanged reload; detail paints from cache · sonnet · after 11

- Files: `src/screens/kanban-board.ts` (`load`, `loadCached`, `columns`, `streams` `:205-232`), `src/views/kanban-view.tsx:162-185`, `src/views/tasks-view.tsx:44-60`, `src/screens/todo-detail.ts:89-99`, `src/views/todo-detail-view.tsx`, tests.
- Change:
  1. `controller.load()` returns `'changed' | 'same'`: `'same'` when every loaded path has the same data reference as before (task 11 makes that an identity check) and the path list is equal. Views call `setVersion` only on `'changed'`.
  2. `loadTodoFiles`: read with `Promise.all` instead of serial awaits.
  3. Memoize `columns()` / `streams()` on (data version, filter value).
  4. `todo-detail`: synchronous `loadCached` first paint from memory (same source as the board's `loadCached`), spinner only when the file is not in memory.
- Risk: optimistic edits replace `entry.data` with a new object, so they still report `'changed'`. Check the undo path (`todo-detail.ts:~160`).
- Tests: reload with unchanged files → 0 extra renders (render counter) and `columns()` not recomputed; one file changed → 1 render; detail mounts with data in the first render when the file is cached; edit → still re-renders.
- Accept: tests pass; existing `views-*` tests pass.

### Task 13 — File editor, knowledge, wiki: cached first paint · sonnet · no deps

- Files: `src/views/file-editor-view.tsx:128-146`, `src/screens/knowledge-screen.ts:52`, `src/screens/wiki-screen.ts:97-122`, `src/views/wiki-view.tsx:172,197`, tests.
- Change: initial state from the synchronous cache read (`sync/cache-read.ts` `cachedRead`); `loading` starts `true` only when nothing is cached; revalidate after mount and set state only if content differs. Wiki: `useMemo` for `wikiBlocks(render(path))` (called twice per render today).
- Risk: the editor must not replace text the user is typing with a late revalidation: keep the existing rule for a dirty buffer and add a test for it.
- Tests: mount with cached content → no spinner in the first render; no cache → spinner; revalidation with equal content → no extra render; dirty editor buffer is not overwritten by a late revalidation (regression).
- Accept: tests pass.

### Task 14 — Dashboard and analytics: cached first paint, stable inputs · sonnet · no deps

- Files: `app/(tabs)/dashboard/index.tsx:23-119`, `src/views/todo-analytics-view.tsx:63-97`, tests.
- Change: same cached-first-paint rule as task 13. In `dashboard/index.tsx`: `useMemo` for `editor.tree` and for `now` (minute bucket); after a reload call `setPages`/`setLoadedTiles` only when the loaded content differs (compare content strings per tile path).
- Tests: second mount with data in memory → no skeleton; `syncRevision` bump with equal content → 0 re-renders of the pager (counter).
- Accept: tests pass.

### Task 15 — Dashboard pager renders only what is near · sonnet · after 11

- Files: `src/views/dashboard-pager.tsx:108-127,414-439,519-533`, tile presenters it calls, tests.
- Change: `memo(Page)` with props that are stable after task 14 (tiles by reference, minute bucket); `windowSize={3}`, `initialNumToRender={1}`; `presentTile` uses `parseTodosCached`; `patchFile` returns the same page object for pages that do not own the file.
- Risk: a swipe faster than the window shows an empty page for a frame. `getItemLayout` must stay correct.
- Tests: a write to one tile's file re-renders 1 page of 4 (counter); minute tick re-renders only pages with time-based tiles if that split is cheap, else all (state which in the PR).
- Accept: tests pass.

### Task 16 — Long lists: no per-row layout animation, stable section context · sonnet · no deps

- Files: `src/ui/list.tsx:97-117,229-368`, `src/ui/motion.tsx:50-53`, tests.
- Change: `Section` passes a `useMemo`'d context value; rows get `entering`/`exiting`/`layout` only when the section has ≤ 30 rows; row key falls back to a stable id from the row props before the index. No `memo(ListRow)` (see section 2).
- Tests: 31 rows → rows render without layout-animation props; 30 → with; unrelated parent state change → context consumers not re-rendered (counter).
- Accept: tests pass; visual check on device for a short list (animation kept).

### Task 17 — Detail tab bar does not compute the quick menu until opened · sonnet · no deps

- Files: `src/views/use-quick-menu.ts:54-58`, `src/navigation/detail-tab-bar.tsx:50-76`, tests.
- Change: `useQuickMenu` reads storage and builds the glance list lazily on first open (or first render where the menu is visible), not at mount. Move the KV write out of the `setState` updater into the event handler.
- Tests: mount of the detail bar → 0 storage reads and 0 glance computations; open → 1; usage write happens once per selection.
- Accept: tests pass.

### Task 18 — Filter typing does not block the keyboard · sonnet · after 12

- Files: `src/views/kanban-view.tsx:262-274,478-486`, `src/views/kanban-streams.tsx:101,153`, `src/views/ideas-view.tsx:283,343`, tests.
- Change: the input keeps its own state; the list filters on `useDeferredValue(text)`.
- Tests: typing 5 characters in one tick → the input shows all 5; the list ends filtered by the full text.
- Accept: tests pass.

### Task 19 — UI-memory keys persist off the gesture · sonnet · after 3 (and after 7: same file)

- Files: `src/sync/persistent-storage.ts:94-113`, `src/runtime/bootstrap.ts`, `persistent-storage.test.ts`.
- Change: for keys starting with `kh_mobile_` or `kh.mobile.` only: update memory at once, write to disk after 250 ms (coalesced), flush on `AppState` `inactive`/`background`. All other keys (`lifeos_current_repo`, `lifeos_logged_out`, `kh_migration_done:*`, secure keys) write immediately as today. Backup-then-main order unchanged. Encode the two classes in the key type (a branded `UiMemoryKey`) if the call sites allow it; otherwise one prefix predicate with a test.
- Risk: a kill within 250 ms loses the last dashboard page, a recent search or a usage count. Nothing that decides where edits go.
- Tests: 10 sets of a UI key in one tick → 1 write pair after 250 ms; `get` returns the new value before the write; `lifeos_current_repo` → written in the same tick; background → pending write flushed.
- Accept: tests pass.

## 5. Out of scope

| Item | Reason |
|---|---|
| Adopt PUT commit as `lastHead` (T1.3, #16) | Data-visibility risk; task 10 removes the visible cost. |
| Omit `baseContent` (N7) | Shared record format with the console; no perceived gain. |
| Core content-change channel, per-path revisions (T2, T3.2 long term) | Tasks 4 and 10 reach the same effect without a core API. Revisit if 16 `useSyncRevision` sites still reload too often. |
| Early tree hydrate, launch/pull join, bootstrap staging, secure-write skip, core barrel split (T4.2, T4.4–6, N17–N19) | Cold start, not navigation or save. T4.2 changes when a cold-launch capture may run. Own round with device timings. |
| Inline requires, `asyncRoutes`, React Compiler (#21) | Change module evaluation order or every component; cannot be checked with vitest. Try on a device build; React Compiler is the most promising follow-up for a code base with no `memo`. |
| Virtualized board/streams/todos lists (#10) | Large rewrite around swipeable rows and section animations. Decide after device numbers with tasks 3, 12, 16 in. |
| Uncontrolled editor input, diff undo history (#19) | Risk for autosave and undo; whole-screen re-render per key is not the reported lag. |
| Root layout `Stack.Screen` options memo (#7) | Cost unproven (round 2). |
| Native PBKDF2 / key cache (#18) | Format and security change; `.enc` files only. |
| Sync native module calls, `layoutStore` effect (N12, N5) | N12 unverified; touching `layoutStore` changes console code for a mobile-only cost. |
| Tree sort / path map, tree-write coalescing (N5, N11, #14) | Small; task 6 needs the tree written immediately. |
| #23, #28, #29, #30, #31, #32, #26 beyond task 13, N22 | Low or negligible (round 2). |
| Keystroke re-render of the capture header (#24) | Low; revisit with React Compiler. |

## 6. After the code lands

No device was used in any round. Before calling it done, time on a release build: submit → sheet closed (new and existing file), tab switch, tab → detail push, 2 s after a save (JS frame drops), filter typing with 200 todos. If a number does not move, the virtualization and cold-start items in section 5 are next.

### Implementation notes (2026-12-06)

- **Task 3 partial:** `freezeOnBlur` is set for native-stack screens through `unstable_nativeProps` (the plain option is ignored: `NativeStackView.native.js:311` hard-codes `false`). Tabs are **skipped**: `ScreenFallback.js:60` hard-codes `freezeOnBlur: false` and `enableFreeze(true)` loses to that explicit value. Freezing tabs needs an expo-router patch or a custom tab view.
- **Task 5:** `InteractionManager` is gone in RN 0.88; the warm is deferred with `requestIdleCallback` (timer fallback).
- **Task 13/14:** `cache-read.ts` has no `cachedRead`; first paint uses in-memory snapshots and `search/shared-index` peek (inlined in `file-editor-screen.ts` to avoid an import cycle). A cold start is not helped.
- **Task 15:** the minute tick still re-renders every rendered page.
- **Task 16:** row key falls back to `id`/`testID` only (titles can repeat).
- **Task 18:** the streams "Add item…" draft field is unchanged (it filters nothing).
- **Task 19:** one prefix predicate instead of a branded key type; cold-start kill tests now background before the kill.
- Not run on a device: see the checklist above.

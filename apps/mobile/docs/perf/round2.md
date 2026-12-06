# Mobile perf — round 2 (verification + root causes)

2026-12-06. Static reading only: no device, no profiler. Builds on `round1.md`.
Paths relative to `apps/mobile/`; `core:` = `packages/core/src/`; `store:` = `core:stores/github-file.store.ts`. No code changed.

**Limit:** `node_modules` is not installed in this checkout. Library defaults (expo-router `lazy`/`freezeOnBlur`, Metro inline requires, FlatList `windowSize`, splash) are **not verified**. Round 3 must read them after `pnpm install`.

## 1. Round-1 verification

Verdict: C = confirmed, O = overstated, W = wrong (in part), U = unverifiable. No finding was wrong as a whole, so none is dropped; six are demoted to "ignore".

| # | Verdict | Correction |
|---|---|---|
| 1 | C | `quick-capture-view.tsx:85,167`. Deliberate "saved" cue; a fix needs a replacement cue. |
| 2 | C | `store:1145`. Stronger than stated: `saveFile` catches every error (`store:1056-1058`) and never rethrows, so awaiting the PUT gives the caller nothing. |
| 3 | C | Effect `adapters/widget-bridge.ts:121-127`. `snapshotComplete()` (`:161`) returns before the parse while todo files are still loading, so the cost starts once all are open: then each `openFiles` change = sync App Group read (`refreshFocusFilter`) + full parse + stringify. `lastWritten` skips only the native write. |
| 4 | C | `sync/engine.ts:142`. Own push bumps (dirty set changes), and the next run bumps again (#16) = two reload waves per save. Second source: `sync/cache-read.ts:73-75`. Overstated part: an `unchanged` poll or focus refresh does not bump. 16 consumers, not 7 (see N14). |
| 5 | C | `screens/kanban-board.ts:105-112`. Reads are memory hits after warm-up; the cost is the serial awaits and the re-parse. |
| 6 | C | Spinner is per mount, not per revision (`file-editor-view.tsx:143-146`). |
| 7 | O | Root re-render per navigation is real (`app/_layout.tsx:48`), cost unproven. Cited `stack-options.ts:71-84` does not exist (file is 42 lines; hook `:8-24`). Tabs layout has no `useSegments`. |
| 8 | C | Paid on tab → detail only, not on detail → detail. Two live `useQuickMenu` instances (`app/(tabs)/_layout.tsx:20` + `detail-tab-bar.tsx`). |
| 9 | O/W | Wrong: "`onScroll` → `setCurrentId` per event". `settle` (`dashboard-pager.tsx:431-439`) returns early unless the page changed. Right: `Page` not memoized, `presentTile`/`glanceOf` per render, `editor.tree` + `now` rebuilt per dashboard render (`dashboard/index.tsx:68-72,82-86`), `patchFile` maps all pages. |
| 10 | C | `ui/list.tsx:97-117`, `ui/motion.tsx:50-53`. No `memo(` anywhere in `src`/`app`. `kanban-streams`, `todos-body` not re-read. |
| 11 | C | Right lines: `kanban-view.tsx:188-200,541`; `kanban-streams.tsx:82,101-102,153`; `ideas-view.tsx:344`. |
| 12 | C | Worse: effect deps are `[rev, tree]`, so every sync bump restarts refresh + warm while search stays mounted under later pushes. See N6. |
| 13 | C | `store:589` → `sync/persistent-storage.ts:40-50`: one serial native read + `JSON.parse` per cached record, every sync run. Cache is never evicted, so it grows with every file ever opened. Round-1 line refs were wrong. |
| 14 | O | Tree is written once per create and once per PUT of an existing file (`store:1081,1138`), not twice. Whole-tree stringify + `localeCompare` sort is real. |
| 15 | C | Existing-file path only. Order is `flushPendingWrites → pull → widgets.load → widgets.reconcile → flushOutbox` after the 1.5 s debounce. |
| 16 | C | `lastHead` set only at `store:528,771`. `updateTreeSha` prevents blob re-fetch; the list + merge + sort + tree write remain. |
| 17 | O | Debounced 500 ms and diffed by signature. Real part: runs twice per save (effect + end of sync run). |
| 18 | C | Fresh salt per `encrypt` makes per-save derivation inherent; key caching is a format change. `.enc` only. Ignore for now. |
| 19 | O | Real cost = whole-screen re-render per key. Undo snapshots are string refs, folded within 800 ms. |
| 20 | C | Stronger: the gate is redundant when core already read the token synchronously. See N1. |
| 21 | U | No inline-requires or `asyncRoutes` setting found; defaults unread. |
| 22 | U/C | `expo-router/js-tabs`, no freeze setting (grep). Cited lines wrong (file is 57 lines; `tabBar` at `:27-39`). |
| 23 | O | Waits only when the tree is not loaded (widget cold launch). Ignore; N2 removes the cause. |
| 24 | C | — |
| 25 | C | Limited: one tick per minute re-renders the pager. |
| 26 | C | Low. |
| 27 | O | One stringify per set, not two. Two sync atomic writes (4 native calls) per set. Line refs wrong; right: `sync/persistent-storage.ts:94-113`, `sync/expo-cache-fs.ts:24-28`. Call sites matter more than round 1 said: see N9. |
| 28 | C | Large files only. Ignore. |
| 29 | O | Sequential on purpose (duplicate, never lose). Ignore. |
| 30 | O | Negligible. Ignore. |
| 31 | C | Trivial. Ignore. |
| 32 | C | Negligible alone. |

Cleared list: all items hold, with one note. `views/use-signal.ts:7-11` passes a new `subscribe` closure each render, so `useSyncExternalStore` re-subscribes after every render (low; N16).

## 2. New findings

### Store internals (`packages/core`)

| # | Where | Mechanism | Impact |
|---|---|---|---|
| N3 | `store:800-830` (`:820`) | `loadFile` always does a contents-API GET, even when the restored disk record has the sha the tree lists. Mobile's `cache-read.ts` avoids it only for files already in memory; `openFiles` is memory-only, so each process start re-fetches. | High (network, cold start) |
| N4 | `store:161-163,805,818,848` | Per `openFile`: `pendingFiles` Set copy ×2, `activeFile` write, `openFiles` object spread ×1–2. Loading N files = O(N²) key copies and ≥4N signal notifications, each waking all subscribers (N13). | Med |
| N5 | `store:412,1113,1180,1310`; `core:stores/layout.store.ts:88-110` | Whole-tree `localeCompare` sort on every merge/create/rename (slow on Hermes). `layoutStore` is never imported by mobile but its constructor effect re-filters and re-sorts on every `tree` change. | Med |
| N6 | `search/store.ts:42-62` + N3 | Search warm calls `openFile` for up to 300 paths: up to 300 GETs per process, each followed by a record write and N4 fan-out. Restarts on every `syncRevision`/`tree` change (#12). | High while search is mounted |
| N7 | `store:202`, `store:381` | A clean record stores the text twice (`content` + `baseContent`). `restoreFromCache` already falls back to `content` for clean records. Doubles every cache write, and every read in #13. | Low-med, free fix |
| N8 | `core:logger.ts:14` | `viteEnv(import.meta).PROD` is undefined under Metro, so the level is DEBUG in release builds. No `Logger.setLevel` and no console stripping in `apps/mobile`. `updateFileContent` logs 2–3 lines per call (`store:857-865`). | Low-med |
| N9 | `sync/persistent-storage.ts:94-113` | KV `set` = stringify whole map + 2 sync atomic writes on the JS thread. Called mid-swipe from `dashboard-pager.tsx:436` (`rememberDashboard`), in a `setState` updater (`views/use-quick-menu.ts:54-58`), and from `stream-jump.ts:27`, `search/store.ts:24`, `create-target.ts:202`. | Med |
| N10 | `sync/expo-cache-fs.ts:13,31,34,40` | Each "async" record op also makes 1–2 sync native calls (`exists`, `Directory.create`, `moveSync`, `delete`). `list` (`persistent-storage.ts:42`) is serial. | Low-med |
| N11 | `sync/cache-read.ts:52,60`; `store:557,1075` | Linear `tree.find`/`some` per file read: O(files × tree). | Low |
| N12 | `modules/kaihuman-shared/ios/KaihumanSharedModule.swift:63-75,140-155` (agent-read, not re-checked) | Native `Function`s are synchronous: `readSharedFile`, `writeSharedFile`, `reloadWidgets`, `indexSpotlight` run on the JS thread. `adapters/focus-filter.ts:11-17` reads on every bridge sync; `drain.ts:26-37` on every `tree` change. | Med |

### Cold start

| # | Where | Mechanism | Impact |
|---|---|---|---|
| N1 | `app/index.tsx:11`; `runtime/token-sync.ts:47-68`; `core:stores/auth.store.ts:40` | `Index` renders `null` until an async Keychain read that starts only in the first effect. Core already read the same token synchronously at import. | Med-high |
| N2 | `sync/runtime.ts:46-48,150-157`; `store:744-753`; `screens/file-editor-screen.ts:50-63` | The cached tree is read only inside `loadTree`, which waits for network/battery state, `tokenReady` and `ensureFreshToken` (a network POST with no timeout when the token is near expiry). First data paint can wait on the network before the disk cache is read. | High |
| N15 | `sync/scheduler.ts:119-123` | The dashboard's first-load `pull` arrives during the `launch` run and queues a second full run (pull, widget load, outbox scan, widget sync, reschedule). | Med |
| N17 | `core:stores/auth.store.ts:94-146`; `sync/persistent-storage.ts:159-166` | 3–4 sync Keychain writes of unchanged values during core import, before the first frame. | Med |
| N18 | `runtime/bootstrap.ts:48-152` | ~12 services start in one tick after the first commit; the notification effect (500 ms) and Spotlight (5 s) timers land inside the launch run. | Med |
| N19 | `core:index.ts:1-30` | Core barrel evaluates Octokit, tweetnacl, zod, `idb`, all store constructors at launch, also for the headless background task. Inferred cost. | Med (inferred) |

### Signals and render

| # | Where | Mechanism | Impact |
|---|---|---|---|
| N13 | `adapters/widget-bridge.ts:122`; `notifications/index.ts:122`; `runtime/bootstrap.ts:122,133`; `core:stores/layout.store.ts:88` | Five always-on subscribers on two coarse signals (`openFiles` replaced at 9 sites, `tree` at 8). Round 1 saw only the bridge. | Med-high |
| N14 | 16 `useSyncRevision()` sites (`wiki-view.tsx:148,241`, `ideas-view.tsx:113,238`, `knowledge-view.tsx:27`, `braindumps-view.tsx:19`, `use-business.ts:13`, + round 1's) | Each reloads and ends in `setVersion` even when nothing changed (`kanban-view.tsx:166-176`). 45 manual `setVersion`/`rerender` calls; `controller.columns()`/`streams()` recomputed unmemoized per render (`kanban-view.tsx:290,318`; `kanban-board.ts:205-232`). | High |
| N20 | `kanban-view.tsx:144`; `screens/kanban-board.ts:147-158` | `loadCached` parses every todo file synchronously inside the mount render, i.e. in the navigation commit. | Med |
| N21 | `ui/list.tsx:112,229-368,596-640`; `ui/motion.tsx:51-53` | Per row: `ReanimatedSwipeable` + 5 shared values + `onLayout` writes + fresh closures/arrays; `entering`/`exiting`/`layout` on every row; index keys when `child.key` is absent make an insert re-animate all rows. | Med-high on 50+ rows |
| N22 | `ui/use-keyboard.ts:25-31` | `LayoutAnimation.configureNext` on keyboard events animates any unrelated layout change in the same batch. | Low-med |
| N16 | `views/use-signal.ts:7-11`; `sync/status.ts` | Re-subscribe per render; `syncStatus` and `notificationSettings` are whole-object signals read for one field (root layout re-renders on any settings edit). | Low |

Checked and fine: native-stack transitions are native; quick menu and tab bar animations are UI-thread worklets; scheduler throttle/backoff; search index time-slicing; no `runOnJS`, no JS-driver `Animated` except #31.

## 3. Themes

Order = recommended order for round 3.

### T1. Save returns before non-essential work — #1, #2, #13, #15, #16, N7

- **Design.**
  1. `createFile`: keep steps 1–4 (memory, tree, dirty, **awaited** record + tree write), drop `await this.saveFile(path)`; the outbox pushes. Callers already call `notifyLocalWrite`.
  2. Engine `write` trigger: `flushPendingWrites → flushOutbox → pull`, widgets after.
  3. After a successful PUT, set `lastHead` to the response commit sha **only if** its parent equals the current `lastHead.sha`.
  4. `runOutbox`: scan disk once per (process, repo); afterwards use `dirtyFiles`.
  5. Dismiss the sheet on success with a haptic; drop the 800 ms wait.
  6. Omit `baseContent` for clean records.
- **Risk.**
  - 1: low. The dirty record (sha `''`) and the tree item are on disk before return; `mergeRemoteTree` keeps sha-`''` items and `runOutbox` restores dirty records after a kill. A 422 (path exists remotely) already goes through `reconcile`. Check callers that read the sha right after `createFile`, and `discardLocal` rollback paths.
  - 2: low. `saveFile` is sha-checked; 409 → three-way merge. `syncNow` skips while a save is in flight (existing rule).
  - 3: **data-visibility risk** if the parent check is skipped: a remote commit between our last pull and our PUT would never be listed. With the check, worst case = today's behaviour.
  - 4: **data-loss-adjacent**. `cached()` returns `[]` on a 5 s timeout: do not mark "scanned" on timeout or error, or unsent edits from a previous launch wait for the next launch. Reset on repo switch (`loadTree` clears `dirtyFiles`).
- **Verify.** Unit: `createFile` resolves with the GitHub mock still pending; record is dirty on disk; kill-and-restart test pushes it. Unit: storage fake counts `listRecords` = 1 across 10 sync runs. Unit: PUT with matching parent → next `syncNow` makes no `fetchRepoTree`; with a foreign parent → it does. Proxy: time from submit to `onDone`.

### T2. One content-change channel instead of coarse signals — #3, #17, N4, N5, N12, N13, part of #12

- **Design.** In core, emit `{path, sha, contentChanged}` per write (or a `contentVersion` map). Mobile side: one debounced (≈750 ms, flushed on background) "todo/extras content changed" event; bridge, notifications, Spotlight and drain subscribe to it. Skip `openFiles` assignment when the file object is equal. `loadFile` stops writing `activeFile` on mobile paths and batches `pendingFiles`. Cache the focus-filter read; refresh on foreground. Make `layoutStore`'s effect lazy.
- **Risk.** Widget freshness: a debounce delays the snapshot; iOS may suspend first. Flush on `AppState` inactive (the scheduler already does this for writes). Do not weaken the `snapshotComplete` guard. No save-path risk.
- **Verify.** Unit: open 50 files → snapshot builder called ≤ 1; one edit → 1 after the debounce; background event → immediate flush. Counter test on `openFiles` notifications per `openFile` (target 1).

### T3. Reload only what changed — #4, #5, #6, #12, N14, N20, #9, #25

- **Design.**
  1. Parsed cache: `parsedTodos(path, content)` holding the last `{content, data}` per path (string identity check, no hashing). Used by board, tasks, detail, analytics, `presentTile`, widget snapshot, notification planner.
  2. `syncRevision` bumps only when a sync changed content or the path set; own push does not bump (with T1.3 the second wave disappears). Longer term: per-path revision.
  3. Screens: skip `setVersion` when every loaded file kept its content identity. `todo-detail` gets `loadCached` and reads one file.
  4. Memoize `columns()`/`streams()` on (data version, filter).
- **Risk.** Correctness of optimistic edits: controllers mutate parsed data in place. A shared cache must hand out frozen data or clone on write, or one screen's unsaved optimistic edit leaks into another. Check `kanban-board.ts` and `todo-detail.ts` mutation sites first. Skipped bump = stale screen: derive "changed" from store facts (open-file content identity + tree path set), not from the run outcome.
- **Verify.** Unit: parse spy = 1 per (path, content) across board + detail + snapshot. Engine test: own push → `syncRevision` unchanged; remote change → +1. Render-count test (existing `views-*.test.tsx` setup): unchanged reload → 0 extra renders.

### T4. Cold start: read the cache first — #20, #23, N1, N2, N3, N6, N15, N17, N18, N19, #21

- **Design.**
  1. Set `tokenHydrated` at once when `authStore.token.peek()` is non-empty; the async read stays for the empty case.
  2. Hydrate `tree`/`loadedRepo` from the cached record in bootstrap, in parallel with the token, before any network.
  3. `loadFile`: skip the GET when the restored record is clean and its sha equals the tree's non-empty sha.
  4. A `pull` that arrives while a run younger than ~2 s is in flight joins it.
  5. Secure driver: skip the native write when the value is unchanged.
  6. Stage bootstrap: token + sync first; widgets, notifications, Spotlight, drain after first content.
- **Risk.**
  - 1: the locked-device rule (`token-sync.ts:55-66`) covers the empty/unreadable case only; a present token is safe to trust. Keep `hydrated` semantics so an empty token never wipes the Keychain.
  - 2: `repoReady()` turns true earlier, so a capture can run against a cached tree. Safe: writes are sha-checked and merged; the old hazard (loadTree clearing open files) applies only on repo switch. Add a regression test for the widget cold-launch capture (`cold-start.test.ts`).
  - 3: stale tree → stale file until the next sync; `runSync` reconciles every open file whose blob moved, so staleness is bounded by the poll. Never skip for dirty or sha-`''` copies.
  - 4: a `pull` after a `write` must still queue (data changed after the run read it).
- **Verify.** Unit: with a sync token, `tokenHydrated` is true before the Keychain promise resolves. Unit: tree signal non-empty with the network mock unresolved. Unit: `openFile` of a fresh cached record makes 0 GETs; of a moved one, 1. Scheduler test: launch + pull → 1 run. Proxy: `performance.now()` marks at bundle start, first dashboard data paint.

### T5. Sync disk IO off the interaction path — #27, N9, N10, #14

- **Design.** KV driver: write memory at once, persist debounced (≈250 ms), flush on background. Record driver: remember created directories; parallel `list`. Tree record: persist debounced/coalesced.
- **Risk.** **Data loss window** for KV: a kill within the debounce loses the last setting (current repo, last dashboard). Keep immediate writes for `lifeos_current_repo` and any key whose loss changes which repo edits go to; debounce only UI-memory keys. The backup-then-main order must stay. Tree record: a lost write is recovered by the next `loadTree`, but the sha-`''` item of a just-created file must be persisted immediately (T1.1 depends on it).
- **Verify.** Unit with the `CacheFs` fake: 10 `set` calls in one tick → 1 write pair; background flush writes pending; critical key writes immediately.

### T6. Render cost of lists and inputs — #7, #8, #9, #10, #11, #19, #24, N16, N21, N22, #22

- **Design.** `memo(ListRow)`/`memo(Page)`, stable context value and keys, layout animation only under ~30 rows, virtualize board/streams/todos lists, debounced or deferred filter input, uncontrolled editor input. Stable `subscribe` in `useSignalValue`. Evaluate `experiments.reactCompiler` and `freezeOnBlur` once `node_modules` is readable.
- **Risk.** No data risk. Behaviour risk: memo with stale closures (swipe actions acting on an old item); uncontrolled input vs. undo history and autosave.
- **Verify.** Render-count tests per row on a filter keystroke and on an unrelated state change. Device: JS FPS during filter typing with 200 todos.

### T7. Housekeeping — N8, N11, #26, #32

- Set `Logger.setLevel(ERROR)` when `!__DEV__` (first line of `storage-entry.ts`). Path → item map for the tree. No risk. Verify: unit test on the level.

## 4. Not done / open

- Library defaults (#21, #22, FlatList, splash): unverified, see top.
- N12 and N19 come from one agent read and were not re-checked by a second pass.
- Parse and serialize cost of `@kaihuman/formats` not measured; T3 assumes it dominates reloads. Round 3 should time `parseTodos` on a real file before building the cache.
- No device numbers. Every impact rating is an estimate from code shape.

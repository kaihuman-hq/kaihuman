# Mobile perf — round 1 (static analysis)

2026-12-06. Code reading only: no device, no profiler. Impact = estimate from code shape.
Paths relative to `apps/mobile/`; `core:` = `packages/core/src/`. No code changed.

## Paths traced

**Save (quick capture):** `views/quick-capture-view.tsx:119` submit (busy) → `screens/quick-capture.ts:111` `run` awaits `whenRepoReady` (`sync/repo-ready.ts:93`) → `:131` `files.read` → parse + serialize whole file (`:150-160`) → `:63-73` `write`: existing file = `updateFileContent` + `await flushPendingWrites` (disk); new file = `await createFile` (network) → `notifyLocalWrite` (1.5 s debounce, not awaited) → view waits `DISMISS_DELAY_MS` 800 ms → `onDone`. Background ~1.5 s later: `sync/engine.ts:122-142` flush → pull → widgets → `flushOutbox` → `syncRevision += 1` → every mounted screen reloads.

**Navigate:** tap → JS tab bar (`src/navigation/app-tab-bar.tsx:89`) → `app/(tabs)/_layout.tsx:161-203` and `app/_layout.tsx:48` (`useSegments`) both re-render → route mounts, `useMemo` controller → cached sync parse or spinner → mount effect: `useFocusRefresh` + `controller.load()` (sequential read + parse of all todo files) → sync finishes → `syncRevision` bump → reload + re-render again. Nothing is deferred past the transition (no `InteractionManager` / `startTransition` in `app` or `src`).

## Findings, ranked

### High

| # | Where | What blocks | Fix direction |
|---|---|---|---|
| 1 | `src/views/quick-capture-view.tsx:85,167` | Fixed 800 ms wait after a finished save before the sheet closes. Every capture. | Dismiss on success; haptic/toast instead. |
| 2 | `src/screens/quick-capture.ts:69-70` → `core:stores/github-file.store.ts:1145` | New file: `createFile` ends in `await this.saveFile(path)` = GitHub PUT. Sheet stays "Saving" for the whole round trip. Hits braindump (new file each time), knowledge, new idea, New File sheet, tile `createFile`, `business/write.ts`. | Return after optimistic file + tree + cache write; let the outbox push (existing-file branch already does). |
| 3 | `src/adapters/widget-bridge.ts:121-128,159-171` | Effect on `openFiles.value`, no debounce: every file open/cache/write re-parses all todo + extras files (`core:widget-sync.ts:260-290,661-715`) and stringifies the snapshot, on the JS thread, in the tick of the write or screen mount. Fires again after cache write and after PUT. | Debounce 500–1000 ms; fire only when todo/extras content or sha changed; cache parse per file. |
| 4 | `src/sync/engine.ts:142`; consumers `src/views/kanban-view.tsx:179-185`, `tasks-view.tsx:55`, `todo-detail-view.tsx:87-90`, `todo-analytics-view.tsx:66-79`, `file-editor-view.tsx:131-148`, `app/(tabs)/dashboard/index.tsx:56-64`, `src/search/store.ts:70` | `syncRevision` is one global counter, bumped even when the only change is our own push. Every mounted screen (blurred tabs too) reloads and re-parses everything ~1.5–3 s after each save and after each focus refresh. | Bump only on remote content change; per-path revisions; skip setState when sha unchanged. |
| 5 | `src/screens/kanban-board.ts:105-112` | `loadTodoFiles`: `for … await files.read` + `parseTodos` per file, no parse cache. Used by board, tasks, todo detail (`src/screens/todo-detail.ts:89-99` loads ALL files to show one todo, starts in `loading`), analytics. | `Promise.all`; shared parsed cache keyed by path + sha/content; sync `loadCached` for detail. |
| 6 | `src/screens/knowledge-screen.ts:52`, `src/screens/wiki-screen.ts:97-122`, `src/views/file-editor-view.tsx:128-146`, `src/views/todo-analytics-view.tsx:63-97`, `app/(tabs)/dashboard/index.tsx:23-64` | No cached first paint: `loading=true` + `await files.refresh()` on every mount → spinner frame on every visit. Wiki reads every page on mount. Only board and tasks have `loadCached`. | Sync first paint from memory, then revalidate. |
| 7 | `app/_layout.tsx:44,48,81-138`; `src/navigation/stack-options.ts:71-84` | Root layout re-renders on every navigation; ~30 `Stack.Screen` with fresh inline options re-reconciled during the transition. | Memo options; move `useSegments` users (detail bar, guard) into leaf components. |
| 8 | `app/_layout.tsx:140-142`; `src/navigation/detail-tab-bar.tsx:50-76` | First push out of a tab mounts a second tab bar + second `useQuickMenu` (sync storage read, glance over every loaded tile) in the same commit as the push animation. | Mount once, hide by style; lazy `useQuickMenu` until opened. |
| 9 | `src/views/dashboard-pager.tsx:108-127,414-436,519-533`; `app/(tabs)/dashboard/index.tsx:67-119` | Today: `onScroll` @16 ms → `setCurrentId` → all pages re-render; each `Page` runs `presentTile` (full parse) + `glanceOf` per tile per render, no memo; `patchFile` rebuilds every page on one write; `editor.tree` scans the whole repo tree each render; clones mount at drag start; default `windowSize` mounts all pages. | `memo(Page)`, cache `presentTile` by path + content + minute; current page from `onMomentumScrollEnd`; `windowSize={3}`; patch only the owning page; lazy `editor`. |
| 10 | `src/views/kanban-view.tsx:342`, `src/views/kanban-streams.tsx:111-195`, `src/views/tiles/todos-body.tsx:642-710`, `src/ui/list.tsx:200-260,418-441` | Lists are `ScrollView` + `.map` (FlatList only in the pager and `actionlog-full.tsx:113`). Every row = `ReanimatedSwipeable` + `MotionItem` layout transition, rebuilt each render. No `React.memo` anywhere in `src`. `Section` gives each row a new context value per render. | Virtualize long lists; `memo(ListRow)`; stable context values; layout animation only under N rows. |
| 11 | `src/views/kanban-view.tsx:262-274,478-486`, `src/views/kanban-streams.tsx:101,153`, `src/views/ideas-view.tsx:283,343` | Filter / add-item inputs: each keystroke re-filters, re-sorts and re-renders the whole unvirtualized list. No debounce. | Local input state, ~150 ms debounce or `useDeferredValue`. |
| 12 | `src/search/store.ts:57,69-98` | Search mount (during push animation): full index refresh + warm of up to 300 files, `setVersion` after each batch re-runs the sync search and re-render; each opened file also triggers #3. | Index at idle after startup; defer warm past the transition; throttle version bumps. |

### Medium

| # | Where | What blocks | Fix direction |
|---|---|---|---|
| 13 | `core:stores/github-file.store.ts:589-598`; `src/sync/persistent-storage.ts:166-178` | `flushOutbox` → `db.getAll('files')`: reads and `JSON.parse`s every cached file record to find dirty ones. Every write sync and 60 s poll. | Dirty index; skip scan when nothing is dirty. |
| 14 | `core:stores/github-file.store.ts:1113-1138,1074-1085` | Whole tree sorted and written to disk on create, and again after every PUT. | Coalesce tree persistence; sorted insert. |
| 15 | `src/sync/engine.ts:122-131`; `src/adapters/widget-bridge.ts:135-150` | Write sync runs pull + sequential widget file loads before the user's PUT. "Pending" lingers. | Push first on `write` trigger; parallel widget load. |
| 16 | `core:stores/github-file.store.ts:473-535` | Our own commit changes head → next pull lists the full repo tree and persists it. | Adopt the PUT's commit sha as last head. |
| 17 | `src/notifications/index.ts:47-61,122-128`; `src/notifications/scheduler.ts:61-93` | Second and third full todo snapshot per save + sequential native cancel/schedule calls. | Share one memoized snapshot with #3; parallel native calls. |
| 18 | `src/screens/file-editor-screen.ts:275,294,323`; `core:utils/crypto.ts:19,58-91`; `src/runtime/crypto-polyfill.ts:46-52` | `.enc` save/open: PBKDF2 100k + AES-GCM in pure JS, key re-derived per save. | Cache derived key per unlock; native PBKDF2. |
| 19 | `src/views/file-editor-view.tsx:287-420,625-630`; `src/editor/edit-history.ts:6-19` | Controlled multiline `TextInput`: each key re-renders the whole screen, O(n) `continueList`, full-text undo snapshot (up to 200). | Uncontrolled input + ref; flip dirty state only on change; diff history. |
| 20 | `app/index.tsx:13-15`; `src/runtime/token-sync.ts:240`; `src/runtime/bootstrap.ts:48-152` | Cold start: null until async Keychain read → redirect → skeleton → content; all `start*` services begin in the first effect. | Sync token read; stagger non-critical starts after first content. |
| 21 | `app/_layout.tsx:3`; `metro.config.js` | All routes and tile bodies evaluated before first frame (no `asyncRoutes`; inline-requires default not verified). Startup only. | Lazy rarely used routes (scan, analytics, wiki, business). |
| 22 | `app/(tabs)/_layout.tsx:171-196` | JS tabs, inline `tabBar` + handlers, no `freezeOnBlur` / `enableFreeze` (grep: none). Blurred tabs keep re-rendering (feeds #4). Library defaults not verified. | `freezeOnBlur: true`, `enableFreeze(true)`, memo tab bar. |
| 23 | `src/sync/repo-ready.ts:93` via `src/screens/quick-capture.ts:116` | First capture after cold launch waits for tree load, up to 20 s (intentional data-loss guard). | Accept into a local queue, apply when ready. |
| 24 | `src/views/quick-capture-view.tsx:176-189,111-112` | Header-state effect depends on `text`: each keystroke re-renders parent + header; tree filter per render. | Depend on `canSubmit`/`busy` only; memo. |
| 25 | `src/views/tiles/use-live-now.ts:10-37`; `src/views/tiles/square/mini-viz.tsx:19-149`; `src/views/tiles/chart-parts.tsx:54-171` | Minute tick re-parses all tiles; SVG paths rebuilt each render. | Memo viz; minute bucket only for time tiles. |
| 26 | `src/views/wiki-view.tsx:172,197` | `wikiBlocks(render(path))` twice per render, no memo. | `useMemo`. |

### Low

| # | Where | What blocks | Fix direction |
|---|---|---|---|
| 27 | `src/sync/persistent-storage.ts:76-113,220-230`; `src/sync/expo-cache-fs.ts:336-361`; `src/files/create-target.ts:199-202` | Each KV `setItem` stringifies the whole map twice + sync file writes; `ensureParent` sync native call per record write. On tap path via `rememberFolder`. | Debounce KV persist; remember created dirs. |
| 28 | `core:services/github.service.ts:242-244` | Base64 via `Array.from` + `join` + `btoa`; hitch on large files. | Chunked or native encode. |
| 29 | `src/screens/kanban-board.ts:395-396`; `src/business/write.ts:23-53` | Sequential commits / file writes, each awaiting a flush. | Batch. |
| 30 | `src/screens/quick-capture.ts:150-160`; `src/screens/todo-detail.ts:243-255` | File parsed twice per edit. | Parse once. |
| 31 | `src/views/dashboard-editor.tsx:150-180` | Reorder drag on JS thread (`PanResponder`, `useNativeDriver: false`). Small list. | Reanimated gesture. |
| 32 | `src/ui/text.tsx:41-50` | New tone record + style array per `Text` render. | Static lookup per theme. |

## Cleared

- Theme: `src/theme/theme.ts:278` returns prebuilt frozen objects.
- Signal bridge `src/views/use-signal.ts` (`useSyncExternalStore`) is granular; the problem is the manual version-bump + `syncRevision` pattern around it.
- Controllers are created per mount, not per render. Haptics are not awaited.
- Search index build is time-sliced (8 ms); search input debounced 120 ms; smart capture runs on submit only.
- Kanban and todo-detail edits are optimistic; nothing there waits on the network.
- No content hashing in JS; no Keychain access on the save path.

## Not verified

- Real data sizes; which list finding dominates depends on todo/file counts.
- `mergeRemoteTree`, `Logger`, `filterModeItems` internals not read.
- expo-router / react-navigation defaults (`lazy`, `freezeOnBlur`, inline requires) taken from memory, not from `node_modules`.

## Suggested order for round 2

1. Save feel: #1, #2, #3.
2. Post-save / post-focus jank: #4, #5, #13.
3. Navigation: #6, #7, #8, #22, defer mount work past the transition.
4. Lists and Today: #9, #10, #11.

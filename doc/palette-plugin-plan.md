# Replace desktop-palette with magic-palette: analysis and plan

Date: 2026-12-14. Status: step 0 and lanes A-C implemented; `palette-core` pinned to magic rev
`a72493d58a0aa17f8947c605803acf145dd08526`. Test counts at that rev, magic vs here (before the gh auth
change): palette-kaihuman 1187 (+1 ignored) unit + 90 it both; kh 2 + 213 both. Auth now uses the gh CLI
(see doc/progress.md). Storage is now a local git clone (section 7).
The Tauri app `apps/desktop-palette` was removed from the repository on 2026-12-16.

Goal: retire the Tauri app `apps/desktop-palette`. The desktop palette becomes
[magic-palette](https://github.com/boringdevtools/magic) plus a kaihuman CLI (`kh`) and a kaihuman
palette plugin that both live in **this** repository. Functionality must be at least what
`apps/desktop-palette` does today.

Sources read: `apps/desktop-palette` (`src-tauri/src/*.rs`, `src/`, `braindump.html`, `scripts/`,
README), `packages/palette`, `.github/workflows/{ci,release-binaries}.yml`, `apps/cli`,
`apps/kh-capture-native`; magic at commit `a72493d` (branch `claude/vibrant-archimedes-759v36`):
`crates/{palette-core,palette-base,palette-kaihuman,kh,magic-palette}`, `docs/plugins/*`,
`docs/plans/palette-0-kaihuman-inventory.md` (the long form of section 1; last desktop-palette
change is 2026-11-18, the inventory is from 2026-12-11, so it is current).

What was run (magic, debug build, this container): `magic-palette query '?'` (lists base modes),
`magic-palette query <text>` (15 web engines), `magic-palette --plugin kaihuman` fed `hello` +
`query` on stdin (answers `ready` with `contribute.tools`, then the "Not logged in" error row),
`kh --help`. Nothing was run against real GitHub, a compositor, a keyring or a browser.

## 1. Parity checklist

Where: **HOST** = magic-palette engine/shell, **BASE** = `palette-base` built-in mode,
**PK** = `palette-kaihuman` (today bundled into magic-palette), **DIFF** = works differently,
**GAP** = missing. "run" = seen in the runs above; "code" = read in magic's source; everything else
is from magic's docs and needs the parity lane (section 6, lane P).

### Shell

| id  | desktop-palette today                                                            | magic                                                                                   | where        |
| --- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------ |
| S1  | daemon `kaihuman-palette` + client `kaihuman-palette-toggle`, auto-start         | `magic palette toggle\|show\|hide\|quit`, starts `magic-palette`                        | HOST, DIFF (names) |
| S2  | socket `$XDG_RUNTIME_DIR/kaihuman-palette.sock`                                  | `$XDG_RUNTIME_DIR/magic/palette.sock`                                                   | HOST         |
| S3  | wlr-layer-shell overlay, centered, exclusive keyboard, click outside closes      | SCTK layer shell; winit fallback                                                        | HOST         |
| S4  | GNOME/X11 plain-window fallback                                                  | winit (unverified in both)                                                              | HOST         |
| S5  | braindump window, title `kaihuman-braindump`, 760x520, own key (`braindump` cmd) | `[[view]]` editor window from the manifest, `magic palette open kaihuman.braindump`     | HOST + PK    |
| S6  | hotkey = compositor binding to the toggle binary                                 | same idea, binding must be changed (section 4)                                          | DIFF         |
| S7  | no theming                                                                       | themes in `palette.toml`                                                                | HOST (more)  |

### Main search and keys

| id  | desktop-palette today                                                                  | magic                                                                    | where         |
| --- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------- |
| M1  | bookmarks from `.kh/browser.bookmarks.json`, 1 h cache, background refresh             | mode `bookmarks`, `main = true`                                          | PK            |
| M2  | web search, 15 default engines                                                         | same 15 engines (run)                                                    | BASE          |
| M3  | engines/assistants/tools from `.kh/command-palette.settings.json`                      | `ready.contribute` (`tools` seen in the run)                             | PK → HOST     |
| M4  | Tab = GitHub code search in the repo, opens in console                                 | code search on Tab (code: `gh/client.rs`)                                | PK            |
| M5  | Recent (last 10), per-mode recents                                                     | recents + frecency + pins                                                | HOST (more)   |
| M6  | inline offers: capture, search files, conversions                                      | conversions BASE; capture/files offers: check in lane P                  | BASE, PK?     |
| M7  | inline business capture `todo acme: …`, `log …`, `timer …`, `stop timer`               | mode `business`, `main = true`, also prefix `j`                          | PK (more)     |
| M8  | `?` help                                                                               | help list (run)                                                          | HOST          |
| M9  | keys: Esc, ↑↓ wrap, Tab/→ children, Backspace leaves mode, Enter                       | same (run: help text); plus Ctrl+K actions, Alt+1..9, Alt+P              | HOST          |
| M10 | prefix rule: `>l` vs `>le` needs a space                                               | engine prefix grammar                                                    | HOST          |
| M11 | multi-step prompts, masked input, choices, typed `DELETE` confirm                      | `prompt` steps `text\|masked\|choice\|confirm`                           | HOST          |
| M12 | mouse click on a row                                                                   | row click                                                                | HOST          |

### Modes

| id  | prefix          | desktop-palette today                                                   | magic                                                              | where |
| --- | --------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------ | ----- |
| P1  | `b`             | bookmarks only                                                          | `bookmarks`                                                        | PK    |
| P2  | `a`             | ask ChatGPT/Claude/Gemini/Copilot/Perplexity, copies the question       | `ask` (run)                                                        | BASE  |
| P3  | `p`             | prompts from `*.prompts.md`, Enter copies                               | `prompts`                                                          | PK    |
| P4  | `t`             | DeepL, EN-US + DE, `fr:`, last 20                                       | `translate` (run)                                                  | BASE  |
| P5  | `r`             | GitHub repos, Tab = issues/PRs/…, ranked by eee counts                  | `repos` (code: reads `EEE_COUNTS_FILE`)                            | PK    |
| P6  | `g`             | GitHub search: repo → issues/pulls → term                               | `github`                                                           | PK    |
| P7  | `gw`            | review-requested / assigned / failing PRs                               | `github-work`                                                      | PK    |
| P8  | `f`             | repo files: todo, action log, events, prompts, commands; open or add    | `files`                                                            | PK    |
| P9  | `x`             | `.commands.md`; fill `{{name}}`; copy / run in ghostty / run in background + notification | `commands` + effects `run_terminal`, `run_background` | PK + HOST |
| P10 | `d`             | braindumps: new, search, Tab → open/delete; 25 old local dumps          | `braindumps` (code: open, delete with `DELETE`, copy, save, idea; old dumps) | PK |
| P11 | `c`             | Claude Code: repo from eee history, prompt → claude.ai/code             | `claude_code` (run)                                                | BASE  |
| P12 | `u`             | Claude usage per account                                                | `usage` (run); syncs on query, no background tick                  | BASE, DIFF |
| P13 | `w`             | Wi-Fi via `nmcli`, masked password                                      | `wifi` (run)                                                       | BASE  |
| P14 | `k`             | convert: colors, bases, sums, timestamps, units, case, lorem            | `convert` (run); plus percent, tz, currency, generators            | BASE (more) |
| P15 | `s`             | symbols/emoji/kaomoji, Enter copies                                     | `symbols` (run); Enter types, copy is an action                    | BASE, DIFF |
| P16 | `q`             | capture to `.kh/raw/<epoch>-<slug>.md`                                  | `capture`, `submit = true`                                         | PK    |
| P17 | `id`            | ideas: list, search, new, `slug: text` log                              | `ideas`                                                            | PK    |
| P18 | `o`             | local files: names, `c:` contents, `a:` whole FS                        | `files` (run); plus preview                                        | BASE  |
| P19 | `l e m n i`     | link tools (Tsuga, LEO, Maps, npm, IMDb) + settings                     | `m n i` BASE (run); `l e` via `contribute` (run)                   | BASE + PK |
| P20 | —               | browser-only `tabs`, `tabs-save`, bookmark import (hidden on desktop)   | not ported, not needed                                             | n/a   |

### Actions and CLI

| id  | desktop-palette today                                          | magic                                                              | where |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------ | ----- |
| A1  | Add a note… (dump, quick-note files, `.actionlog.md` + `#tags`) | `[[action]] note`                                                 | PK    |
| A2  | Switch repository…                                             | `[[action]] switch-repo`                                           | PK    |
| A3  | Sync with GitHub now                                           | `[[action]] sync-now`                                              | PK    |
| A4  | Open the kaihuman console                                      | `[[action]] open-console`                                          | PK    |
| A5  | Log in with the kaihuman console                               | `[[action]] login` = **Check the GitHub login (gh)**: checks the token, stores the repo; cannot run `gh auth login` | PK, DIFF (gh) |
| A6  | Set the DeepL API key…                                         | row in `translate`                                                 | BASE  |
| A7  | `kaihuman-palette login [--paste] [--repo o/n]`, `logout`      | `kh auth login` runs `gh auth login`, `--repo o/n`; no `--paste`; `logout` removes the old keyring token; `magic palette plugin run kaihuman -- login\|logout` | PK, DIFF (names, gh) |
| A8  | `kaihuman-palette native-host install <ext-id>`                | `magic palette plugin run kaihuman -- native-host install <id>`    | PK, DIFF (names) |

### Braindump window

| id  | desktop-palette today                                                             | magic                                                              | where      |
| --- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------- |
| B1  | text area, autosave 400 ms to `$XDG_DATA_HOME/kaihuman/braindumps/<o>/<n>/<id>.md` | built-in editor, 400 ms `changed` debounce, same dir              | HOST + PK  |
| B2  | sync to `.kh/braindumps/<id>.md`: on hide, 30 s idle, ≤ 2 min, retry 60 s, at start | `braindump/{sync,reconcile,store}.rs`; timers checked on events + 30 s tick | PK, DIFF (timing) |
| B3  | conflict = keep both; delete only the version last seen                           | `reconcile.rs`                                                     | PK         |
| B4  | keys Esc, Ctrl+N, Ctrl+O, Ctrl+Enter, Ctrl+I (promote to idea)                    | `[[view]] keys`                                                    | PK + HOST  |
| B5  | Ctrl+F find with highlight                                                        | built-in editor find                                               | HOST       |
| B6  | Ctrl+Shift+S save-as **dialog**, never overwrites                                 | `save_as` writes into the download dir, `name (2).ext`, no dialog  | DIFF       |
| B7  | status line `saved here` / `synced HH:MM` / error                                 | check in lane P                                                    | PK?        |

### Auth, storage, integration

| id  | desktop-palette today                                                                   | magic                                                                       | where |
| --- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ----- |
| X1  | console login: `app.kaihuman.com/auth/cli?port&state`, loopback POST callback, 5 min    | removed on the user's request: login through the gh CLI (`gh auth login`)   | DIFF (gh) |
| X2  | token in keyring service `kaihuman-palette`, user `github-token`                        | order `KAIHUMAN_GITHUB_TOKEN` > `gh auth token` > that entry (read only, `auth/token.rs`) | PK, DIFF (gh first) |
| X3  | env `KAIHUMAN_GITHUB_TOKEN`, `KAIHUMAN_GITHUB_API`                                      | same                                                                        | PK    |
| X4  | DeepL key: `DEEPL_AUTH_KEY` > `envvars/deepl.env` > keyring `deepl-api-key`             | same chain; keyring `magic-palette/translate`, falls back to the old entry (code comment; magic's notes say "re-enter": check) | BASE, DIFF? |
| X5  | repo choice `$XDG_CONFIG_HOME/kaihuman/palette.json`                                    | same file                                                                   | PK    |
| X6  | caches/state under `$XDG_{CACHE,STATE,DATA}_HOME/kaihuman/`                             | same dirs for kaihuman data; recents and translate history in `…/magic/palette/` | PK, DIFF |
| X7  | `lifosy` → `kaihuman` dir and keyring migration                                         | kept                                                                        | PK    |
| X8  | Chrome native host `com.kaihuman.palette`, `SYNC_REPO`, 5 browsers                      | `native_host.rs`; started as `magic-palette chrome-extension://<id>/`       | PK    |
| X9  | write allowlists, create-only capture/idea seeds                                        | every write goes through `ops::*`                                           | PK    |
| X10 | release tarball `desktop-v*` (Linux x86_64) + `install.sh`                              | magic-palette is **not** in magic's release archives yet                    | GAP   |

### Summary

- Every user-visible feature has a counterpart. Real gaps: **X10** (no prebuilt magic-palette) and
  the fact that the kaihuman code lives in magic, not here (the subject of this plan).
- Differences to accept or fix: S1/S6/A7/A8 (command names, key binding), B6 (no save dialog),
  P12 (usage refresh), P15 (Enter types instead of copies), X6 (recents history starts empty).
- Open checks for lane P: M6, B7, X4, and everything magic lists as unverified (real GitHub, DeepL,
  nmcli, Secret Service entries written by the old palette, console login from a browser, Chrome
  native messaging, ghostty as terminal, Hyprland).

## 2. Architecture decision

**Recommended: move `kh` and `palette-kaihuman` into this repo, ship one binary `kh` that is both
the CLI and the palette plugin process, and make this repo a magic marketplace.**

```text
Cargo.toml                 workspace: apps/kh, apps/palette-plugin; exclude apps/cli, apps/desktop-palette/src-tauri
apps/palette-plugin/       lib crate `palette-kaihuman` (from magic crates/palette-kaihuman, ~unchanged)
apps/kh/                   bin `kh` (from magic crates/kh) + `kh palette serve`, native-host entry
plugins/kaihuman/          plugin.toml (runtime = "exec") + run.sh launcher
palette-index.toml         marketplace index: one [[plugin]] kaihuman
```

Why:

- **Coupling is small.** `palette-kaihuman` and `kh` use only `palette_core::proto` (grep: no other
  `palette_core::` path). A pinned git dependency
  `palette-core = { git = "https://github.com/boringdevtools/magic", rev = "<sha>" }` is enough.
  Pin a `rev`, bump it on purpose; protocol v1 is the contract.
- **One binary.** `kh` already links the whole of `palette-kaihuman` (it shares `ops::*`). A second
  plugin binary would add a release artifact and nothing else. `kh palette serve` runs
  `palette_kaihuman::plugin::run()`; `kh chrome-extension://<id>/` runs the native host (Chrome
  passes the origin as the first argument, so it must be accepted as argv 1).
- **`runtime = "exec"` works for a compiled plugin only through a launcher.** The manifest accepts
  `sh bash python3 node deno bun` or a `./relative/path` as argv0, and a marketplace is a git
  checkout, so the binary cannot be in the plugin dir. `exec = ["sh", "./run.sh"]`; `run.sh` does
  `exec kh palette serve`, and when `kh` is not on `PATH` it answers `ready` and one error row
  ("install kh: …") so the palette says what is wrong instead of timing out.
- **Exec plugins may use everything the bundled one uses**: `background = true`, `[[view]]`,
  `[[action]]`, `[cli]`, `listen`, `contribute` are not limited to `bundled` (manifest.md: only
  declarative is restricted). The plugin reads the keyring itself (`kaihuman-palette`), so the
  host's `secret_set` limit for plugins does not matter.
- **Marketplace.** `magic palette marketplace add kaihuman-hq/kaihuman` clones this repo (depth 1)
  and reads `palette-index.toml` at the root. Market name = `kaihuman` (last URL part). While magic
  still ships its bundled `kaihuman@default`, `plugin install kaihuman` takes configured markets
  first, so ours wins; only one of the two can be enabled (same prefixes).

Rejected: keeping the code in magic (the user wants it here; kaihuman formats change here first,
and `packages/formats` is the reference the Rust ports follow); vendoring `palette-core` (drifts);
a pure script plugin calling `kh` per query (process start per keystroke, no background sync, no
braindump editor state).

### Relation to existing pieces

- **`apps/cli` (`kaihuman` binary)**: human TUI, local server, `kaihuman capture` overlay, SQLite
  cache; token in its own `auth.json`. `kh` is the agent/script CLI over the same repo files with
  the keyring token. Keep both now; do not merge code. Follow-up (not in this plan): `kaihuman`
  reads the `kh` token chain so one login serves both.
- **`apps/kh-capture-native`**: experimental Zig capture window, reads the CLI's `auth.json`.
  Untouched. `>q` capture in the palette overlaps with it; decide its future separately.
- **`packages/palette` + `apps/browser-extension`**: unchanged. The extension keeps the TS palette
  and talks to native host `com.kaihuman.palette`; only the binary behind the manifest changes.
- **`packages/formats`** stays the format reference. The Rust ports in `apps/palette-plugin/src/formats`
  must follow it; fixture tests (lane A) guard that.

### CI

- Root `Cargo.toml` workspace + one `Cargo.lock`; `rust-toolchain.toml` at the root (try `1.94.1`
  as in `apps/cli`; magic builds on `stable`, edition 2024 — raise the pin if it does not compile).
- `apps/kh/package.json` and `apps/palette-plugin/package.json` like `apps/cli`: `build`
  (`cargo build --release -p …`), `lint` (`cargo fmt --check && cargo clippy --all-targets -- -D warnings`),
  `test` (`cargo test -p …`), `fix` (`cargo fmt`). `apps/kh` depends on `@kaihuman/palette-plugin`
  (`workspace:*`) so `turbo --affected` runs `kh` when the lib changes.
- `ci.yml`: new output `kh` = `^(apps/(kh|palette-plugin)/|plugins/|palette-index\.toml$|Cargo\.(toml|lock)$)`;
  gate `libdbus`-free system libs (the crates use `secret-service` with `crypto-rust`, `ureq`: no
  OpenSSL, no GTK) and a `rust-cache` step with `workspaces: .`. `audit.yml`: second `cargo audit`.
- Index check without the `magic` binary: a test in `apps/palette-plugin` parses
  `plugins/kaihuman/plugin.toml` with `palette_core::manifest`, compares it with
  `palette-index.toml` and recomputes the dir sha256 (`palette_core::host::hash::dir_sha256`).
  The moved tests already read `plugins/kaihuman/plugin.toml` by relative path.

### Release and install

- Tag `kh-v<version>` → new job in `release-binaries.yml` (same matrix as `cli`): tarball with `kh`.
  `install.sh` gets a `kh` variant (or a `KAIHUMAN_BIN=kh` switch) and its test.
- Plugin updates = commit to `plugins/kaihuman/` + index sha256; users run
  `magic palette plugin update kaihuman`. `plugin.toml` `version` tracks the `kh` version;
  `kh palette serve` refuses a `hello.v` it does not know.
- User steps: install magic + magic-palette (blocked on X10) → install `kh` →
  `magic palette marketplace add kaihuman-hq/kaihuman` → `magic palette plugin install kaihuman` →
  `… enable kaihuman` → bind `magic palette toggle` and `magic palette open kaihuman.braindump`.

## 3. Migration from desktop-palette

| what                          | action                                                                                         |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| GitHub token (keyring)        | none: same service/user                                                                        |
| current repo (`palette.json`) | none: same file                                                                                |
| braindumps, old dumps, caches | none: same `$XDG_*/kaihuman/` dirs                                                             |
| DeepL key                     | none if X4 holds; else "Set the DeepL API key…" once                                           |
| recents, translate history    | not migrated (new files under `…/magic/palette/`); state this in the docs                      |
| key bindings                  | `kaihuman-palette-toggle` → `magic palette toggle`; `… braindump` → `magic palette open kaihuman.braindump`; window rule on title `kaihuman-braindump` stays |
| native host manifest          | `kh native-host install <ext-id>` rewrites `com.kaihuman.palette` to the `kh` path with that id (old `com.lifosy.palette` manifests are moved and keep their `allowed_origins`; an existing `com.kaihuman.palette` is overwritten) |
| old binaries                  | stop the daemon (`kaihuman-palette quit`), remove both binaries by hand; documented, not automated |
| engines/tools                 | none: `.kh/command-palette.settings.json` is read by the plugin                                |

Both palettes can be installed side by side (different sockets and binaries); do not run both
daemons with braindump sync at once for long (two writers on the same local braindump dir).

`apps/desktop-palette` stays in the repo, built and released as today, until lane P signs off.
Then: README deprecation note → one release later remove the app, the `desktop` job in
`release-binaries.yml` and the palette parts of `doc/native-command-palette.md`. `packages/palette`
stays (browser extension).

## 4. Needed in magic (separate work, not done here)

1. **Release `magic-palette` binaries** (its `docs/OWNER_TODO.md` item). Without it users must
   build from source; this is the only hard blocker for the install story.
2. **A licence** on the magic repo / `palette-core` (no `LICENSE` file, crates `publish = false`).
   This repo is AGPL-3.0-only and would link `palette-core`.
3. **Un-bundle kaihuman after cut-over**: remove the `"kaihuman"` arm and the `chrome-extension://`
   native-host dispatch in `crates/magic-palette/src/main.rs`, the `palette-kaihuman` dependency,
   `plugins/kaihuman` + its `palette-index.toml` entry, `crates/kh`, and the kaihuman part of
   `prefixes_unique_builtin_base_kaihuman`. `magic-palette --mock` uses
   `palette_kaihuman::{formats, gh::client, plugin::MODE_IDS, secrets_for}` for its fake GitHub
   data: it needs a generic demo plugin instead, or loses the kaihuman rows.
4. Keep the `kaihuman.usage` → `usage` id mapping and the DeepL keyring fallback (X4) for a while.
5. **`marketplace add --ref <branch>` breaks the palette** (found in the parity run): magic writes
   `ref = …` into `palette.toml`'s marketplace entry, magic-palette rejects the unknown field,
   starts with defaults and loads no plugin. Fix the parser or the writer.
6. Nice to have: an `exec` form for a binary on `PATH` (or a checked release download), so compiled
   plugins need no `sh` launcher; a stable tag for protocol v1 instead of a `rev`.

Until 3 lands, magic's bundled plugin and ours coexist; users enable one.

## 5. Risks

- 86k lines of Rust move here (most of it `formats/` + `ops/` for `kh`). Build time and CI minutes
  rise for PRs that touch them; `--affected` keeps other PRs unaffected.
- Two implementations of each file format (TS `packages/formats`, Rust). Already true today
  (desktop-palette has Rust ports); the Rust side becomes larger.
- `palette-core` API outside `proto` may change at any `rev` bump; we use `manifest` and
  `host::hash` in one test only.
- Parity on a real desktop is unverified on the magic side (section 1 summary).

## 6. Implementation plan

Step 0 (one small commit, before the lanes): root `Cargo.toml` workspace with the two member
paths and `exclude`, `rust-toolchain.toml`, empty `apps/kh` and `apps/palette-plugin` crates with
`package.json`, `.gitignore` for `target/`. Check that `apps/cli` and
`apps/desktop-palette/src-tauri` still build on their own (`cargo metadata` in each).

| lane | owns (nobody else edits)                                                                                  | work |
| ---- | --------------------------------------------------------------------------------------------------------- | ---- |
| A    | `apps/palette-plugin/**`                                                                                  | Copy `crates/palette-kaihuman` (src, tests, fixtures). `palette-core` as git `rev` dep. Fix the two `../../plugins/kaihuman/plugin.toml` test paths. Texts that say `magic palette plugin run kaihuman -- …` also name `kh …`. Native-host manifest path = `current_exe()` stays (now `kh`). Add the index/sha256 test. |
| B    | `apps/kh/**`                                                                                              | Copy `crates/kh` (src, tests, `assets/skills`). Add `kh palette serve` (calls `plugin::run()`), argv 1 `chrome-extension://…` → `native_host::run`, `kh native-host install <id>`, `kh auth login\|logout` mapped to the same code as the plugin `[cli]`. Integration test: spawn `kh palette serve`, send `hello` + `query`, expect `ready` and one terminal answer per id. |
| C    | `plugins/**`, `palette-index.toml`, `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`, `.github/workflows/**`, `apps/landing-page-nextgen/public/install.sh`, `apps/cli/scripts/test-install.sh` | `plugins/kaihuman/plugin.toml` (from magic, `runtime = "exec"`, `exec = ["sh", "./run.sh"]`, `[cli]` kept) + `run.sh` (executable bit counts for the hash). Index with sha256. CI output `kh`, rust-cache, audit job, `kh-v*` release job, install script variant + test. |
| D    | `doc/**`, `README.md`, `apps/desktop-palette/README.md`, `apps/browser-extension` docs                    | User guide (install, marketplace, bindings, migration table of section 3), `doc/features.md`, `doc/documentation.md` (`kh` usage), `doc/progress.md`, deprecation note in the desktop-palette README (app itself untouched). |
| P    | `doc/palette-parity-report.md`, `scripts/palette-parity.sh`                                               | After A-C merge: parity run, below. |

Lanes A, B, C, D run in parallel after step 0. B compiles against A's crate: A commits the
unchanged copy first (one commit), then both continue. C owns `Cargo.lock`: A and B do not commit
lock changes, C regenerates it once both build.

Acceptance:

- **A**: `cargo test -p palette-kaihuman` passes with the same test count as in magic at the pinned
  rev (record both numbers); `cargo clippy --all-targets -- -D warnings`, `cargo fmt --check` clean.
- **B**: `cargo test -p kh` passes (same count rule); the stdio integration test passes;
  `kh --help` lists the commands seen in magic plus `palette`, `native-host`.
- **C**: `pnpm run check` and `pnpm -r test` pass at the root; the index test passes;
  `sh plugins/kaihuman/run.sh` with no `kh` on `PATH` prints valid protocol lines; with magic built
  locally: `magic palette plugin lint .` → `ok`, and with `MAGIC_TEACH_ALLOW_FILE=1` a local
  `marketplace add` → `plugin install kaihuman` → `enable` → `magic-palette query --plugins=all --mode b`
  returns the plugin's row. Workflow lint (`node --test .github/scripts/lint-workflows.test.mjs`) passes.
- **D**: Biome clean; every command in the docs was run once (or is marked as not run).
- **P** (final): `scripts/palette-parity.sh` starts a fake GitHub API (the test fake that comes with
  lane A, `KAIHUMAN_GITHUB_API` + `KAIHUMAN_GITHUB_TOKEN`), installs the plugin from the local
  checkout and runs one `magic-palette query --plugins=all` per PK row of section 1; the report
  lists every checklist id as **pass (automated)**, **pass (manual, who/when)**, **differs
  (accepted)** or **fail**. Manual on a real Wayland session: S1-S6, B1-B7, X1, X2 (token written
  by the old palette is found), X4, X8, P9 (ghostty), P13. `apps/desktop-palette` is removed only
  after no row is **fail** and the owner accepted the **differs** rows.

Not in this plan: changes to magic (section 4), merging `apps/cli` into `kh`, removing
`apps/desktop-palette`.

## 7. Storage: the local git clone (done 2026-12-14)

Decision: `kh` and the plugin work on a git clone of the data repository instead of GitHub's
contents API. The clone is the cache (no per-file requests, no TTL caches needed for freshness) and
writes are ordinary commits.

- `store/git.rs` (`GitStore`, kind `git`) implements the `Store` trait, so every `ops::*` use case
  runs on it unchanged. Files are read from the work tree through `LocalStore` (same `content_sha`
  versions and path checks); a commit = base check, write, `git add` + `git commit` of exactly
  those paths with the op's message.
- Sync modes: `Inline` (kh: fetch + fast-forward before reads once per freshness window, fetch
  before and push after each write) and `Background` (palette: no network on reads or commits;
  `Cx` runs `GitStore::sync` on a thread: when the window passed on a query, and after each write).
- Rejected push: fetch, rebase, push again (4 tries). A rebase conflict on the write's own single
  commit drops it (`refs/kh/retried`) and `edit_many` re-applies the op on the new content (up to
  8 applies, jittered backoff); otherwise the local commit stays and the error is `Conflict`
  (exit 4), also on the next writes until `kh repo sync` succeeds. Offline: the commit stays,
  `Net` (exit 1). The palette notifies (`Effect::Notify`) when a push after a write fails.
- Concurrency: `<git dir>/kh.lock` (`File::lock`), reentrant per thread; an edit holds it across
  its reads and its commit, so local writers never interleave.
- Hardening as `LocalStore`: `core.hooksPath=/dev/null`, fixed argv, `--` before paths and refs,
  `GIT_TERMINAL_PROMPT=0`, no askpass. Auth: the user's helpers, then `gh auth git-credential`
  (and an env helper for `KAIHUMAN_GITHUB_TOKEN`), passed with `-c`; nothing is written to config.
  A fallback identity (`kh`) only when the clone has no `user.name`/`user.email`.
- Where: `KH_CLONES_DIR` or `$XDG_DATA_HOME/kaihuman/repos/<owner>/<name>`; `palette.json`
  `clones` for a clone elsewhere (`kh repo clone --path`). URL `https://github.com/<o>/<n>.git`
  (`KH_GIT_BASE` for tests and mirrors). Freshness: `KH_FRESH_SECS` > `palette.json`
  `fresh_secs` > 30 s.
- Kept: the API store as an explicit fallback (`kh --api`, `KH_STORE=api`; the palette also uses
  it while its first clone runs). `--dir` stays a plain folder (no pull or push). GitHub code
  search, repos, work and the login check still use the API.
- Tests (local bare repos, no network): `apps/palette-plugin/tests/it/git_store.rs` (clone,
  read after a remote change, window, pushed commit, rejected push, same-line race re-applied,
  conflict kept, offline then sync, background mode), `palette_git.rs` (background clone, read
  then background fetch, push failure notification), `apps/kh/tests/it/git.rs` (end to end,
  exit 4, two processes on one clone and on two clones). The older kh and plugin tests pin the
  API store (`KH_STORE=api`, `Env::under`).
- Not done: the palette's TTL caches (bookmarks, prompts, commands, settings) still apply on top
  of the clone; `scripts/palette-parity.sh` (lane P) runs against the fake API and does not set
  `KH_STORE=api` (the plugin falls back to the API while its clone of github.com fails).

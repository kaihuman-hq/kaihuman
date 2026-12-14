# palette-kaihuman (`apps/palette-plugin`)

Rust lib crate in the root Cargo workspace (`Cargo.toml`: `apps/kh`, `apps/palette-plugin`), run by
Turborepo through package scripts. Ported from magic's `crates/palette-kaihuman`; plan:
`doc/palette-plugin-plan.md`.

- Scripts: `pnpm --filter @kaihuman/palette-plugin test|lint` (`cargo test -p palette-kaihuman`;
  `cargo fmt -p palette-kaihuman --check` + `cargo clippy -p palette-kaihuman --all-targets -- -D warnings`).
  Always pass `-p <crate>`, never `--workspace`.
- Toolchain pinned in the root `rust-toolchain.toml`. `Cargo.lock` lives at the repo root and is
  committed; edit dependencies with `cargo add -p palette-kaihuman`.
- One integration-test binary: `tests/it/main.rs` with `mod` per topic, not one file per test.
- `src/formats` ports `packages/formats`, which stays the reference; change both together.

## kh palette

- The plugin runs as `kh palette serve` (`apps/kh` calls `plugin::run()`), stdio protocol v1 from
  `palette_core::proto`. magic (magic-palette) is the host; it launches the plugin through
  `plugins/kaihuman/run.sh` (`runtime = "exec"` in `plugins/kaihuman/plugin.toml`).
- `palette-core` is a git dependency pinned by `rev` in the root `Cargo.toml`; bump it on purpose.
- Auth (`src/auth/token.rs`): `KAIHUMAN_GITHUB_TOKEN` > `gh auth token` (GitHub CLI, a
  prerequisite; `Env::gh_bin` from `KH_GH_BIN`, none under `Env::under` and `MAGIC_PALETTE_MOCK`;
  `Cx` reuses its answer for 60 s) > the legacy keyring entry `kaihuman-palette/github-token`
  (read only; the `lifosy-palette` migration stays). Nothing writes a token. The palette cannot run
  `gh auth login`: the `login` action and `[cli] login [--repo o/n]` only check the token and
  store the repository (`auth::login::use_repo`); errors say to run `gh auth login`. `[cli] logout`
  removes the legacy token. Tests use `tests/it/fake_gh.rs` (a sh script), never the real gh.
- `kh auth login|logout` and `kh native-host install <id>` run the same code as the plugin `[cli]`
  (`src/cli.rs`); the native-host manifest points at `current_exe()`, i.e. `kh`.
- `plugin::serve` is the pattern for testing the plugin loop with in-memory input.

## Storage

- `store::git::GitStore` (default, `doc/palette-plugin-plan.md` section 7): a clone under
  `Env::clones_dir()`; kh syncs inline, the palette in the background (`Cx::files()`,
  `Cx::sync_in_background`). Modes read and write repository files only through
  `repo_files::Files` (clone or API); `cx.gh()` is for API-only calls (search, repos, login).
- `Env::under` (tests) sets `api_store`; git tests use `tests/it/git_fixture.rs` (local bare
  repos, never the network).

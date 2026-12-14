# kh

Binary `kh` only: args (`src/cli.rs`), context (`src/ctx.rs`), output (`src/out.rs`), one file per
noun (`src/cmd/<noun>.rs`). All logic lives in `apps/palette-plugin` (crate `palette-kaihuman`:
`store/`, `ops/`, `formats/`, `search.rs`). Copied from magic `crates/kh`; plan for this repo:
`doc/palette-plugin-plan.md` (magic's `docs/plans/kh-cli-plan.md` named the lanes below).

- Scripts pass `-p kh`: lint `cargo clippy -p kh --all-targets -- -D warnings`, format
  `cargo fmt -p kh`, tests `cargo test -p kh`.
- Frozen after T0: `cli.rs` (noun list, global flags, dispatch), `ctx.rs`, `out.rs`, `main.rs`, exit
  codes. A lane replaces only its own `cmd/<noun>.rs` `Args` + `run` (keep the names) and adds
  `tests/it/<noun>.rs` plus its `mod` line in `tests/it/main.rs`.
- A noun's `Args`: `#[derive(clap::Args)] pub struct Args { #[command(subcommand)] cmd: Verb }`;
  `pub fn run(cx: &Ctx, args: Args) -> Result<(), KhError>`. Writes print one
  `ops::Outcome` with `cx.out.outcome(&o)`; lists print `cx.out.list(&items, &cols)`.
- Store: `cx.store()?` (honours `--dir/--repo/--api/KH_*`, cwd `.kh`, palette.json; wraps
  `--dry-run`). A repository is worked on through its git clone (`store::git::GitStore`, inline
  sync, auto-cloned); `--api`/`KH_STORE=api` = the GitHub API store; `--dir` = plain folder.
  ops context: `cx.op(&*store)` (`KH_NOW` fixes the clock in tests, `--message` override).
- Destructive verbs call `cx.confirm("…")?` (`--yes`, tty `y/N`, else usage error).
- Tests: `tests/it/harness.rs` runs the real binary (`Kh::new()` = API store via `KH_STORE=api`;
  `Kh::git(files)` = clone of a local bare repo from `palette-plugin/tests/it/git_fixture.rs`), fake GitHub from
  `apps/palette-plugin/tests/it/fake_github.rs` (`#[path]`), temp local dir. Never the real keyring:
  `KH_TEST_SECRETS=<file>` swaps it for a JSON file (tests only). Never the real gh: `KH_GH_BIN`.
- Global flags own `-y -m -q -V -h`: never reuse these shorts in a verb (clap panics in debug).
- `--dry-run`: `cx.store()` returns one `DryRun` per run; its reads do not see its own held-back
  writes, so ops that write then re-read preview from the old content. Verbs that write outside
  the store (config, keyring) must skip the write or refuse `--dry-run`.

## Use cases shared with the palette

`apps/palette-plugin/src/ops/<noun>.rs` holds the use cases; a `cmd/<noun>.rs` only parses args and
prints. Palette modes that write call the same ops over `cx.files()?.store()` (the clone; `run_op`) (ideas mode:
`ops::ideas::{new,log}`, `OpCtx.message` = the palette's commit message). Business nouns: `business
client project btime payment offer draft invoice expense contract vat doc` (ops `business_base`,
`business_docs`; pure rules in `formats/business/`). Gaps and deviations
were tracked in magic's `docs/agents/project.md` (bullet `kh`).

## kh palette

One binary is the CLI, the palette plugin and the extension's native host (tests:
`tests/it/palette.rs`).

- `kh palette serve`: the plugin process, `palette_kaihuman::plugin::serve` on stdin/stdout
  (protocol v1), what magic-palette's `--plugin kaihuman` runs. A first `hello` with `v` other than
  1 gets one `error` line and exit 2. `KH_TEST_SECRETS` swaps the keyring here too.
- argv 1 `chrome-extension://…` (checked in `main.rs` before clap): `native_host::run`.
- `kh native-host install <extension id>`: `native_host::{migrate,install}` with
  `current_exe()` (kh) as the manifest path, like the plugin's `[cli] native-host install`.
- Auth: the token is `KAIHUMAN_GITHUB_TOKEN`, else `gh auth token` (the GitHub CLI is a
  prerequisite; `KH_GH_BIN` overrides the binary, tests point it at a fake sh script from
  `apps/palette-plugin/tests/it/fake_gh.rs`, the harness at a missing file), else the legacy
  keyring entry (`kaihuman-palette` / `github-token`), read only. kh stores no token.
  `kh auth login [--repo o/n]` runs `gh auth login` unless gh already has a token (no gh = exit 3),
  then checks and stores the repository (`auth::login::use_repo`, like the plugin's `[cli] login`);
  `logout` removes only the legacy keyring token; `status` reports `source` env|gh|keyring|none.

## Releases, `kh update`, `kh doctor`

- release-plz (`release-plz.toml`, `.github/workflows/release-plz.yml`) opens a release PR from
  conventional commits; merging tags `kh-v<version>` and `kh-release.yml` attaches
  `kh-<version>-<target>.tar.gz` + `.sha256`. Never bump the version or push tags by hand.
- `cmd/update.rs` (self-update; `KH_API_URL` = release list, `KH_DOWNLOAD_BASE` = download base)
  and `cmd/doctor.rs` are binary-level, so they live here, not in `palette-kaihuman`. Targets and
  asset names must match `kh-release.yml` and `apps/landing-page-nextgen/public/kh-install.sh`
  (test: `scripts/test-install.sh`, part of `pnpm test`).

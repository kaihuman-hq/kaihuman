# kh CLI and magic-palette

`kh` is the agent-first CLI over a kaihuman repository, and the process behind the kaihuman plugin for the magic-palette desktop palette. This page installs it, signs in, and connects the palette. It is separate from the `kaihuman` terminal app on the [CLI quickstart](/docs/cli-quickstart/).

## Prerequisites
<!-- docspack: tags=kh,prerequisites,git,gh,github cli,gh auth login -->

- `git` and the [GitHub CLI](https://cli.github.com/) (`gh`) on your `PATH`.
- A GitHub login for `gh`: run `gh auth login` once. `kh` stores no token of its own; it uses `KAIHUMAN_GITHUB_TOKEN` if set, else `gh auth token`.
- `curl` and `tar` for the install script.

## Installing kh
<!-- docspack: tags=kh,install,install.sh,KAIHUMAN_BIN,release,kh-v,SHA256SUMS,cargo -->

```sh
curl -fsSL https://kaihuman.com/install.sh | KAIHUMAN_BIN=kh sh
```

`sh -s kh` instead of `KAIHUMAN_BIN=kh` works too. Without either, the script installs the `kaihuman` TUI. It picks the prebuilt `kh` for your system (Linux x86_64 or arm64, macOS Apple silicon or Intel) from the latest `kh-v…` GitHub release, checks its SHA-256 against the release's `SHA256SUMS`, and installs `kh` to `~/.local/bin`. Add that directory to `PATH` if the script says so. Set `KAIHUMAN_VERSION` to pin a version, `KAIHUMAN_INSTALL_DIR` to install elsewhere.

The release archives are `kh-<version>-<platform>.tar.gz` (platform: `linux-x86_64`, `linux-aarch64`, `darwin-arm64`, `darwin-x86_64`) on the [`kh-v*` releases](https://github.com/kaihuman-hq/kaihuman/releases). To build from a clone of the repository instead (needs Rust):

```sh
cargo install --locked --path apps/kh
```

## First run
<!-- docspack: tags=kh,auth login,status,repo,first run,verify -->

```sh
kh auth login --repo owner/name   # runs `gh auth login` if gh has no token, then selects the repo
kh status                         # which repository kh works on, and how it was chosen
kh auth status                    # token source (env, gh, keyring); exit 3 if it cannot read the repo
kh help --agent                   # one line per command, with its flags
```

`owner/name` is your kaihuman data repository. `kh status` printing that repository confirms the install and the login. Output is JSON lines when piped (or with `--json`) and a table on a terminal. Exit codes: 0 ok, 1 error, 2 usage, 3 auth, 4 conflict, 5 not found, 6 invalid.

## Using kaihuman with magic-palette
<!-- docspack: tags=magic,magic-palette,palette,plugin,marketplace,kaihuman-hq/kaihuman -->

The desktop palette is [magic-palette](https://github.com/boringdevtools/magic) plus the kaihuman plugin from this repository; the plugin starts `kh palette serve`, so `kh` must be on `PATH`. With `magic` and `magic-palette` installed (see the guide below):

```sh
magic palette marketplace add kaihuman-hq/kaihuman
magic palette plugin install kaihuman      # installs disabled, asks for consent
magic palette plugin enable kaihuman
magic palette plugin list                  # kaihuman  kaihuman  <version>  enabled  ok
```

Add `-y` to skip the `[y/N]` question; update with `magic palette plugin update kaihuman`. Log in once with `kh auth login` as above. Key bindings, prefixes (`>b` bookmarks, `>t` translate, `>g` GitHub search, …), and the migration from the old Tauri palette are in [doc/palette-guide.md](https://github.com/kaihuman-hq/kaihuman/blob/main/doc/palette-guide.md).

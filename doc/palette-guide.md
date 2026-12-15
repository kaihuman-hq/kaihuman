# Desktop palette with magic-palette and `kh`

The desktop command palette is [magic-palette](https://github.com/boringdevtools/magic) plus a
kaihuman plugin from this repository. It replaces the Tauri app `apps/desktop-palette`, which is
deprecated (see [`palette-plugin-plan.md`](palette-plugin-plan.md) for the design and the parity
checklist). The plugin and the agent CLI `kh` are one binary built from `apps/kh` and
`apps/palette-plugin`; the plugin manifest is `plugins/kaihuman/` and the marketplace index is
`palette-index.toml` at the repository root.

Status of the commands below: see [Verification](#verification) at the end.

## Install

1. **magic and magic-palette.** `magic` is the one-line installer from the magic repository:

   ```sh
   curl -fsSL https://magic.boringdevtools.com/install.sh | sh
   magic doctor
   ```

   `magic-palette` has no prebuilt release yet (magic's `docs/OWNER_TODO.md`), so build it:

   ```sh
   cargo install --locked --git https://github.com/boringdevtools/magic magic-palette
   ```

   Needs a Rust toolchain; on Wayland it uses the layer shell, elsewhere a plain window.

2. **`kh`.** The plugin starts `kh palette serve`, so `kh` must be on `PATH`. Install the latest
   `kh-v…` release (checksum verified, to `~/.local/bin`; `kh update` upgrades it later,
   `sh -s -- --uninstall` removes it):

   ```sh
   curl -fsSL https://kaihuman.com/kh-install.sh | sh
   kh doctor
   ```

   Before the first `kh-v…` release, or on another platform, build it from a clone of this
   repository: `cargo install --locked --path apps/kh`.

   Without `kh` the plugin answers every query with one row that says to install it.

3. **Marketplace and plugin.** This repository is a magic marketplace:

   ```sh
   magic palette marketplace add kaihuman-hq/kaihuman
   magic palette plugin install kaihuman      # installs disabled, asks for consent
   magic palette plugin enable kaihuman
   magic palette plugin list                  # kaihuman  kaihuman  <version>  enabled  ok
   ```

   Add `-y` (before or after the name) to skip the `[y/N]` question. Update with
   `magic palette plugin update kaihuman`.

   `palette-index.toml` is on the default branch only once the palette work is merged; before
   that, `marketplace add` answers `no palette-index.toml in the marketplace`. Do not use
   `--ref <branch>` as a workaround: magic (at `a72493d`) writes `ref = …` into `palette.toml`,
   which magic-palette then rejects, so it starts with defaults and loads no plugin.

   magic also ships its own bundled `kaihuman` plugin. Both use the same prefixes, so enable
   only one. `plugin install kaihuman` takes the configured marketplaces first, so ours wins.

4. **Log in** once, with the [GitHub CLI](https://cli.github.com/) `gh`, which is a prerequisite.
   kh and the plugin store no token of their own. They take the first of: `KAIHUMAN_GITHUB_TOKEN`,
   `gh auth token`, the old palette's keyring entry (service `kaihuman-palette`, user
   `github-token`, read only).

   ```sh
   kh auth login            # runs `gh auth login` unless gh is logged in already
   kh --repo owner/name auth login   # …and work on this repository
   kh auth status           # token source (env, gh, keyring) and whether it reads the repository
   kh repo use owner/name   # the repository the palette works on
   ```

   **Check the GitHub login (gh)** in the palette's actions (`Ctrl K`) checks the token; the palette
   cannot run `gh auth login` itself, so its error says to run it in a terminal.

5. **The local clone.** kh and the palette work on a git clone of the repository, not on the
   GitHub API: the clone is the cache. `kh repo clone` makes it (the palette also clones on its
   first query, in the background, and answers from the API until the clone is there). git uses
   your credential helpers, then `gh auth git-credential` (and `KAIHUMAN_GITHUB_TOKEN` when set);
   nothing is stored.

   ```sh
   kh repo clone                     # $XDG_DATA_HOME/kaihuman/repos/<owner>/<name>
   kh repo clone --path ~/code/notes # or use (or make) a clone somewhere else
   kh repo status                    # branch, ahead/behind, last fetch, changed files (no network)
   kh repo sync                      # fetch, rebase local commits, push
   ```

   - **Reads**: `kh` fetches and fast-forwards before reading, at most once per freshness window
     (30 s; `KH_FRESH_SECS` or `"fresh_secs"` in `palette.json`). The palette never waits on the
     network: it reads the clone and fetches in the background when the window has passed.
   - **Writes**: one commit per write, with the same message the API writes used. `kh` fetches,
     commits and pushes before it returns; the palette commits and pushes in the background.
   - **Conflicts**: a rejected push fetches and rebases, then pushes again. When the rebase
     conflicts, kh drops its own commit (kept under `refs/kh/retried`) and applies the change
     again on the new content. If that keeps failing, the local commit stays, `kh` exits 4 and
     says how to resolve it (the palette shows a notification); `kh repo sync` retries. Offline, a
     write is kept as a local commit (exit 1, "not pushed") and the next sync pushes it.
   - A lock file in the clone's `.git` lets the palette and several `kh` runs share one clone.
   - `kh --api …` or `KH_STORE=api` (also for the palette) uses the GitHub contents API as before.


## Key bindings

The palette is a daemon; `magic palette toggle` starts it when needed. Bind the same two commands
to keys in your compositor.

Hyprland (hyprlang):

```ini
bind = SUPER, SPACE, exec, magic palette toggle
bind = SUPER SHIFT, D, exec, magic palette open kaihuman.braindump
# the braindump window keeps its title
windowrule = float, title:^(kaihuman-braindump)$
windowrule = center, title:^(kaihuman-braindump)$
windowrule = size 760 520, title:^(kaihuman-braindump)$
```

Hyprland 0.55+ (Lua):

```lua
hl.bind("SUPER + SPACE", hl.dsp.exec_cmd("magic palette toggle"))
hl.bind("SUPER + SHIFT + D", hl.dsp.exec_cmd("magic palette open kaihuman.braindump"))
```

sway (`~/.config/sway/config`):

```text
bindsym $mod+space exec magic palette toggle
bindsym $mod+Shift+d exec magic palette open kaihuman.braindump
for_window [title="^kaihuman-braindump$"] floating enable, resize set 760 520, move position center
```

The palette overlay itself needs no window rule. Other layer-shell compositors (river, niri, KDE):
bind the same two commands.

## What the plugin gives you

Same prefixes as the old palette: `>b` bookmarks, `>p` prompts, `>t` translate, `>r` repositories,
`>g` GitHub search, `>gw` GitHub work, `>f` repository files, `>x` commands, `>d` braindumps,
`>c` Claude Code, `>u` Claude usage, `>w` Wi-Fi, `>k` convert, `>s` symbols, `>q` capture, `>id`
ideas, `>o` local files, `>a` ask AI, plus the link tools from
`.kh/command-palette.settings.json`. Business capture (`todo acme: …`, `log …`, `timer …`,
`stop timer`) works in the main search. Actions (`Ctrl K`): add a note, switch repository, sync
with GitHub, open the console, check the GitHub login (gh). `?` lists everything; the full table of what maps where is
section 1 of the plan.

Differences from the old palette: themes in `palette.toml` (`magic palette theme list`); Enter
on a symbol types it (copy is an action); `Ctrl+Shift+S` in the braindump saves into the
download directory as `name (2).ext` instead of opening a dialog; the Claude usage refresh runs
on a query, not on a background tick.

## Migration from desktop-palette

| What | Action |
| --- | --- |
| GitHub token (keyring) | None: the old entry is still read. Run `gh auth login` once to move to gh; `kh auth logout` removes the old entry. |
| Current repository (`$XDG_CONFIG_HOME/kaihuman/palette.json`) | None: same file. |
| Braindumps, old dumps, caches | None: same `$XDG_*/kaihuman/` directories. |
| DeepL key | None if the chain `DEEPL_AUTH_KEY` → `~/.config/envvars/deepl.env` → keyring finds it; otherwise run **Set the DeepL API key…** once. |
| Recents and translate history | Not migrated; they start empty under `$XDG_*/magic/palette/`. |
| Key bindings | `kaihuman-palette-toggle` → `magic palette toggle`; `kaihuman-palette-toggle braindump` → `magic palette open kaihuman.braindump`. The window rule on the title `kaihuman-braindump` stays. |
| Browser extension native host | Run `kh native-host install <extension id>` (below). |
| Old binaries | Run `kaihuman-palette quit`, then delete `kaihuman-palette` and `kaihuman-palette-toggle` by hand. Nothing does it for you. |
| Search engines and tools | None: the plugin reads `.kh/command-palette.settings.json`. |

Both palettes can be installed side by side (different sockets and binaries), but do not leave
both daemons running: each syncs the same local braindump directory.

## Native host for the browser extension

The extension and the palette share the chosen repository through the native messaging host
`com.kaihuman.palette`. Run once, with the extension's id from `chrome://extensions`:

```sh
kh native-host install <extension id>
```

It writes the host manifest for every Chrome, Chromium, Brave, Edge and Vivaldi config directory
it finds, pointing at the `kh` binary and allowing only the id you give. A manifest that
`kaihuman-palette native-host install` wrote is overwritten, so pass the extension's current id.
Manifests under the older name `com.lifosy.palette` are moved and keep their extensions. Reload
the extension afterwards.

## `kh` in short

`kh` is the agent-first CLI over a kaihuman repository: its git clone (default), the GitHub API
with `--api`, or a plain folder with `--dir`.
Reference: [`documentation.md`](documentation.md#kh--agent-cli). It is separate from the
`kaihuman` TUI (`apps/cli`), which stays.

## Verification

Run on 2026-12-14 in a Linux container against this branch: `magic` and `magic-palette` built from
magic `a72493d`, `kh` from this repository, a throwaway `HOME` and `XDG_*`, the fake GitHub API of
the tests and a fake `gh`. The automated part is `scripts/palette-parity.sh` (results in
[`palette-parity-report.md`](palette-parity-report.md)).

- Run, as written: `cargo install --locked --path apps/kh` (then `kh --help` lists `palette` and
  `native-host`), `kh help --agent`, `kh auth login` and `kh --repo owner/name auth login` (runs
  `gh auth login` when gh has no token), `kh auth status`, `kh auth logout`, `kh repo use`,
  `kh native-host install <id>`, `kh palette serve` (stdio), `magic palette plugin
  install|enable|list|update kaihuman` with and without `-y`, `magic palette plugin run kaihuman --
  login|native-host`, `magic palette theme list`, the "install kh" row without `kh` on `PATH`.
- Run with a local marketplace (`MAGIC_TEACH_ALLOW_FILE=1`, a `file://` copy of this checkout):
  `marketplace add`, then every mode through `magic palette query --plugins=all`.
- Run against GitHub: `magic palette marketplace add kaihuman-hq/kaihuman` fails until the work is
  merged (`no palette-index.toml`); with `--ref` on the branch it installs (ours wins over magic's
  bundled plugin), but see the `--ref` warning above.
- Checked only that it is reachable: `https://magic.boringdevtools.com/install.sh` (HTTP 200);
  `cargo install … magic-palette` is the same crate built here from source.
- Not run (needs a desktop session, manual): the compositor bindings, `magic palette toggle` and
  `magic palette open kaihuman.braindump` (the daemon did not start on Xvfb in the container),
  `magic doctor` on a real desktop, a real Secret Service, Chrome native messaging.

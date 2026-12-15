# Palette parity report (lane P)

Date: 2026-12-14. Checklist: section 1 of [`palette-plugin-plan.md`](palette-plugin-plan.md).
Branch `claude/vibrant-archimedes-759v36`, plugin 0.2.0, `palette-core` and magic at `a72493d`.

## How it was run

`scripts/palette-parity.sh` (Linux container, no desktop session):

- starts the integration tests' fake GitHub API as a process
  (`apps/palette-plugin/examples/fake_github.rs`, which includes `tests/it/fake_github.rs`) with a
  seeded repository (bookmarks, prompts, commands, a todo file, an action log, an idea, a
  braindump, a business profile and client, link-tool settings) and canned `/user/repos`,
  `/search/issues`, `/search/code`; `KAIHUMAN_GITHUB_API` + `KAIHUMAN_GITHUB_TOKEN` point at it,
  and `KH_GH_BIN` is a gh that has no token;
- copies `palette-index.toml` + `plugins/` of this checkout into a git repo and installs it with
  `MAGIC_TEACH_ALLOW_FILE=1`: `marketplace add file://…`, `plugin install`, `plugin enable`,
  `plugin list` must say `enabled ok`;
- runs one check per row: `magic palette query --plugins=all --json` (through `run.sh` and
  `kh palette serve`), host lines straight to `kh palette serve` for Tab/children, actions and
  events (`query` never presses Enter), or a CLI command.

```sh
MAGIC_DIR=/path/to/magic/target/debug scripts/palette-parity.sh   # KEEP=1 keeps logs
```

Result: 43 checks, 0 failed. Rows that only unit or integration tests cover name the test
(`cargo test -p palette-kaihuman` / `-p kh`, both passing). `query` on the `submit = true` mode
`q` submits (magic's documented behaviour), so the P16 check writes one capture to the fake.

Statuses: **pass (automated)**; **differs (accepted: …)**; **differs (owner to accept)**;
**manual (pending)** = needs a real Wayland session, keyring, browser or terminal, with what the
automated part showed; **gap**; **n/a**. No row is **pass (manual)** yet: nobody has run the
manual list below on a desktop.

## Rows

| id | status | evidence / notes |
| --- | --- | --- |
| S1 | differs (owner to accept) | `magic palette toggle\|show\|hide\|quit` instead of `kaihuman-palette[-toggle]`. The daemon itself: manual |
| S2 | manual (pending) | socket `$XDG_RUNTIME_DIR/magic/palette.sock`; the daemon did not start on Xvfb here |
| S3 | manual (pending) | layer-shell overlay |
| S4 | manual (pending) | winit fallback (GNOME/X11) |
| S5 | manual (pending) | `[[view]] braindump` with window title/size: `braindump_view_manifest_keys_and_syntax`; `new` answers `open_view braindump` (B1). The window and `magic palette open kaihuman.braindump`: manual |
| S6 | differs (owner to accept) | the compositor binding changes to `magic palette toggle` / `… open kaihuman.braindump` |
| S7 | pass (automated) | `magic palette theme list` |
| M1 | pass (automated) | query `>b vit` → "Vitest docs" |
| M2 | pass (automated) | main query → Google/DuckDuckGo rows |
| M3 | manual (pending) | plugin side passes: `ready.contribute.tools` has `l` Tsuga and `e` LEO from the settings file. `query` does not show contributed tools in `?`, so the host merge needs the real palette |
| M4 | pass (automated) | children of `bookmarks:search:inbox` → `/search/code` hit `work/inbox.todos.md`, console URL |
| M5 | manual (pending) | host recents/frecency/pins |
| M6 | pass (automated) | main query offers **Capture "…"**, **Search the repo for "…"** (Tab); conversions see P14 |
| M7 | pass (automated) | main query `todo acme: call back` → "Add todo for acme-gmbh: call back" (also over the protocol); writes: `business_offers_a_todo_and_writes_it_on_enter`, `business_logs_and_times` |
| M8 | pass (automated) | main query `?` lists every prefix, ours included |
| M9 | manual (pending) | keys |
| M10 | manual (pending) | prefix grammar (`>l` vs `>le`) |
| M11 | pass (automated) | prompts over the protocol: `files_event_prompts_start_with_initial_values_and_bad_answers_say_why`, `delete_asks_for_the_word_then_deletes_here_and_in_the_repo`; rendering is the host's |
| M12 | manual (pending) | mouse |
| P1 | pass (automated) | `>b rust` → "Rust book" |
| P2 | pass (automated) | `>a` → assistants |
| P3 | pass (automated) | `>p commit` → "Commit message" |
| P4 | pass (automated) | `>t hello` → DeepL rows (no key: the key hint) |
| P5 | pass (automated) | `>r` → `o/r`, `o/other` from `/user/repos` |
| P6 | pass (automated) | `>g` → repositories; drill-down: `repos.rs` tests |
| P7 | pass (automated) | `>gw` → "Fix the parity bug" (Review requested) |
| P8 | pass (automated) | `>f` → entry files with children; `files_*` tests |
| P9 | manual (pending) | `>x` → "List a folder"; `commands_ask_for_their_placeholders_then_run`. Run in ghostty / background + notification: manual |
| P10 | pass (automated) | after a `tick`, `>d` lists "Parity dump" from the repo; `delete_asks_for_the_word…`, `make_an_idea_writes_the_idea_and_deletes_the_braindump` |
| P11 | pass (automated) | `>c o/r fix the tests` with an eee history → claude.ai/code row |
| P12 | differs (owner to accept) | `>u` answers; refresh on query, no background tick |
| P13 | manual (pending) | `>w` answers; real `nmcli` and the masked password: manual |
| P14 | pass (automated) | `>k #ff0000` |
| P15 | differs (owner to accept) | `>s smile` answers; Enter types, copy is an action |
| P16 | pass (automated) | `>q a thought` → "Captured" + `PUT .kh/raw/<epoch>-a-thought.md` on the fake; `capture_writes_one_create_only_file_in_the_inbox` |
| P17 | pass (automated) | `>id offline` → "Offline sync"; `ideas_*` tests |
| P18 | pass (automated) | `>o parity` → `~/parity-notes.txt` |
| P19 | manual (pending) | `m n i` in the prefix list; `l e` contributed by the plugin (M3), routing them is the host's: manual |
| P20 | n/a | browser-only, not ported |
| A1 | pass (automated) | `note` action → note targets (`.lifeos/dump.md` without a dashboard config); `actions_note_*` tests |
| A2 | pass (automated) | `switch-repo` → `repo:o/r (current)`; `actions_switch_repository_lists_known_repos_and_sets_one` |
| A3 | pass (automated) | `sync-now` → "Synced with GitHub" |
| A4 | pass (automated) | `open-console` → `open_url https://app.kaihuman.com` |
| A5 | differs (accepted: user chose gh) | **Check the GitHub login (gh)** → "Logged in (token from env); the palette now works on o/r." It checks, it cannot run `gh auth login` |
| A6 | pass (automated) | `>t` without a key shows "…or run "Set the DeepL API key…"" |
| A7 | differs (accepted: user chose gh) | `kh auth login` runs `gh auth login` (fake gh, then `{"ok":true,"repo":"o/r"}`), `--paste` is gone (exit 2), `kh auth logout`, `magic palette plugin run kaihuman -- login --repo o/r` |
| A8 | differs (owner to accept) | name: `kh native-host install <id>` or `magic palette plugin run kaihuman -- native-host install <id>`; both write the manifest |
| B1 | manual (pending) | `new` → `open_view braindump`; `new_braindump_saves_here_and_syncs_on_hide`. Typing in the window: manual |
| B2 | differs (owner to accept) | timers checked on events + 30 s tick; a `tick` syncs (status `synced HH:MM`) |
| B3 | pass (automated) | `braindump::reconcile` push/pull/refused tables, `makes_only_one_copy_when_the_conflict_takes_two_syncs` |
| B4 | manual (pending) | `editor_keys_switcher_and_pick`, `keys_use_their_text_and_save_as_never_blocks_the_editor`; real keys: manual |
| B5 | manual (pending) | host editor find |
| B6 | differs (owner to accept) | `save_as` into the download dir, no dialog; `save_as_goes_through_the_host_and_copy_is_an_effect` |
| B7 | pass (automated) | editor status `synced HH:MM` after a `tick` |
| X1 | differs (accepted: user chose gh) | the console loopback login is gone; login is `gh auth login` |
| X2 | differs (accepted: user chose gh) | order env > `gh auth token` > the old keyring entry (read only): `env_token_wins_over_gh`, `gh_token_is_used_when_the_env_has_none`, `a_failing_gh_falls_back_to_the_legacy_keyring_then_to_not_logged_in`. Reading an entry the old palette wrote into a real Secret Service: manual |
| X3 | pass (automated) | the whole run uses `KAIHUMAN_GITHUB_API` / `KAIHUMAN_GITHUB_TOKEN`; `kh auth status` says `source: env` |
| X4 | manual (pending) | DeepL chain is magic's BASE translate mode; the keyring fallback needs a real keyring |
| X5 | pass (automated) | `kh repo use o/r` writes `$XDG_CONFIG_HOME/kaihuman/palette.json`, the plugin works on it |
| X6 | differs (owner to accept) | caches in `$XDG_CACHE_HOME/kaihuman/` (bookmarks, commands, prompts, settings), braindumps in `$XDG_DATA_HOME/kaihuman/braindumps`; recents and translate history start empty under `…/magic/palette/` |
| X7 | pass (automated) | `an_old_directory_is_taken_over_only_when_the_new_one_is_missing`, `env_adopts_every_old_xdg_dir`, `a_cli_run_moves_old_lifosy_manifests`; keyring move in `auth::token::stored_secret` |
| X8 | manual (pending) | `kh native-host install <id>` writes `com.kaihuman.palette` for each browser dir found, path = `kh`; `sync_repo_newest_wins_and_persists`, `several_frames_and_malformed_ones`. A real Chrome: manual |
| X9 | pass (automated) | `files_refuse_paths_the_palette_does_not_add_to`, `ideas_new_is_create_only_and_written_as_human`, `capture_writes_one_create_only_file_in_the_inbox`, `braindump::reconcile` `refused_write_table` / `refused_delete_table` |
| X10 | gap | no magic-palette release (magic's work, plan section 4.1) |

## Counts

| status | rows |
| --- | --- |
| pass (automated) | 33 |
| differs (accepted: user chose gh) | 4 (A5, A7, X1, X2) |
| differs (owner to accept) | 8 (S1, S6, A8, B2, B6, P12, P15, X6) |
| manual (pending) | 17 (S2-S5, M3, M5, M9, M10, M12, P9, P13, P19, B1, B4, B5, X4, X8) |
| gap | 1 (X10) |
| n/a | 1 (P20) |
| fail | 0 |

## Found during the run

- **Fixed here:** `kh auth logout` failed with "could not remove the token" when no Secret Service
  runs (reads already treated that as no token). Regression test
  `logout_without_a_secret_service_succeeds`.
- **magic, not fixed here** (plan section 4.5): `magic palette marketplace add … --ref <branch>`
  writes `ref = …` into `palette.toml`; magic-palette rejects the field and loads no plugin.
- `magic palette marketplace add kaihuman-hq/kaihuman` fails until this work is on the default
  branch (`no palette-index.toml in the marketplace`). With `--ref` on this branch the real GitHub
  install works and ours wins over magic's bundled `kaihuman`.
- `magic-palette daemon` did not come up on Xvfb in the container, so nothing GUI was checked.
- Doc fix: `kh native-host install` does not keep the `allowed_origins` of an existing
  `com.kaihuman.palette` manifest (only `com.lifosy.palette` ones are moved with theirs).

## Manual list (real Wayland session)

S1-S6, M3/P19 (`>l`, `>e` route to the contributed tools), M5, M9, M10, M12, B1, B4, B5, P9
(ghostty), P13 (nmcli), X2 (a token the old palette wrote is found), X4, X8 (Chrome talks to `kh`).
Record who and when in this file as **pass (manual, who/date)**. `apps/desktop-palette` is
removed only when no row is **fail** and the owner accepted the eight **differs (owner to
accept)** rows.

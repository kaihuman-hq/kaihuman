#!/usr/bin/env bash
# Parity run for the kaihuman palette plugin (doc/palette-plugin-plan.md section 6, lane P).
#
# Starts the integration tests' fake GitHub API (apps/palette-plugin/examples/fake_github.rs) with a
# seeded repository, installs plugins/kaihuman from this checkout through a local file:// magic
# marketplace in a throwaway XDG root, then runs one check per checklist row:
#   q     `magic palette query --plugins=all --json --mode <m> <text>`, output must match a regex
#   proto host lines straight to `kh palette serve` (Tab/children, actions: `query` never presses
#         Enter), output must match a regex
#   cmd   a command (kh, magic palette plugin run), output must match a regex
# Prints `<id>\t<pass|fail>\t<what>` per check and exits 1 when one fails. Nothing touches the real
# GitHub, keyring, browser or home directory.
#
# Needs: `magic` and `magic-palette` built from the magic repository, side by side in $MAGIC_DIR
# (default: the directory of `magic` on PATH); cargo (builds `kh` and the fake unless KH_BIN /
# FAKE_GITHUB are set); git; python3 (JSON helper).
#   MAGIC_DIR=/tmp/magic/target/debug scripts/palette-parity.sh
#   KEEP=1 …  keeps the temp dir and prints it.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
MAGIC_DIR=${MAGIC_DIR:-$(dirname "$(command -v magic)")}
magic="$MAGIC_DIR/magic"
[ -x "$magic" ] && [ -x "$MAGIC_DIR/magic-palette" ] || {
  echo "palette-parity: need magic and magic-palette in MAGIC_DIR ($MAGIC_DIR)" >&2
  exit 2
}
if [ -z "${KH_BIN:-}" ] || [ -z "${FAKE_GITHUB:-}" ]; then
  (cd "$root" && cargo build -q -p kh && cargo build -q -p palette-kaihuman --example fake_github)
fi
KH_BIN=${KH_BIN:-$root/target/debug/kh}
FAKE_GITHUB=${FAKE_GITHUB:-$root/target/debug/examples/fake_github}
export KH_BIN

T=$(mktemp -d)
fake_pid=
cleanup() {
  # Closing its stdin makes the fake print every request it saw into $T/fake.out (KEEP=1).
  if [ -n "$fake_pid" ]; then
    exec {fake_in}>&-
    timeout 5 tail --pid="$fake_pid" -f /dev/null || kill "$fake_pid" 2>/dev/null || true
  fi
  if [ -n "${KEEP:-}" ]; then echo "palette-parity: kept $T" >&2; else rm -rf "$T"; fi
}
trap cleanup EXIT

export HOME=$T/home XDG_CONFIG_HOME=$T/cfg XDG_DATA_HOME=$T/data XDG_STATE_HOME=$T/state \
  XDG_CACHE_HOME=$T/cache XDG_RUNTIME_DIR=$T/run
mkdir -p "$HOME" "$XDG_RUNTIME_DIR" && chmod 700 "$XDG_RUNTIME_DIR"
export MAGIC_TEACH_ALLOW_FILE=1 MAGIC_PALETTE_DEFAULT_URL=$T/no-default
REPO=o/r TOKEN=parity-token
export KAIHUMAN_GITHUB_TOKEN=$TOKEN
# A gh that has no token: the env token must win, and nothing may call the real gh.
mkdir -p "$T/bin" && printf '#!/bin/sh\nexit 1\n' >"$T/bin/gh" && chmod +x "$T/bin/gh"
export KH_GH_BIN=$T/bin/gh PATH="$T/bin:$PATH"
unset DEEPL_AUTH_KEY KAIHUMAN_GITHUB_API

# --- the repository the fake serves -------------------------------------------------------------
S=$T/seed
mkdir -p "$S/.kh/ideas" "$S/.kh/braindumps" "$S/.kh/business/clients/acme-gmbh" "$S/ai" "$S/work" "$S/log"
cat >"$S/.kh/browser.bookmarks.json" <<'EOF'
{"bookmarks":[{"id":"1","title":"Vitest docs","url":"https://vitest.dev/","tags":["test"]},
 {"id":"2","title":"Rust book","url":"https://doc.rust-lang.org/book/","tags":["rust"]}]}
EOF
cat >"$S/.kh/command-palette.settings.json" <<'EOF'
{"tools":[{"prefix":"l","name":"Tsuga","url":"https://tsuga.example/?q={query}","params":[]},
 {"prefix":"e","name":"LEO","url":"https://dict.leo.org/englisch-deutsch/{query}","params":[]}]}
EOF
printf '## Commit message #git\n\nWrite a commit message.\n' >"$S/ai/a.prompts.md"
printf '## List a folder #files\n```sh\nls -la {{folder}}\n```\n\n## Wi-Fi on\nnmcli radio wifi on\n' >"$S/ops.commands.md"
printf '# Inbox\n\n- [ ] Parity todo\n' >"$S/work/inbox.todos.md"
printf -- '- 2026-12-14 started the parity run #palette\n' >"$S/log/me.actionlog.md"
printf -- '---\ntitle: Offline sync\nstatus: seed\ncreated: 2026-12-01\n---\n\nSync without a network.\n' >"$S/.kh/ideas/offline-sync.md"
printf '# Parity dump\nremote text\n' >"$S/.kh/braindumps/1700000000001.md"
cat >"$S/.kh/business/business.yaml" <<'EOF'
name: Jana Beispiel
address:
  street: Musterweg 1
  postcode: "10115"
  city: Berlin
  country: DE
vat_id: DE123456789
contact:
  name: Jana Beispiel
  email: jana@example.com
bank:
  iban: DE89370400440532013000
jurisdiction: de
EOF
cat >"$S/.kh/business/clients/acme-gmbh/client.yaml" <<'EOF'
name: Acme GmbH
address:
  street: Hauptstrasse 5
  postcode: "80331"
  city: Muenchen
  country: DE
payment_terms_days: 14
stage: active
EOF
echo hi >"$HOME/parity-notes.txt"
mkdir -p "$HOME/.config/eee" && echo o/r >"$HOME/.config/eee/history"
cat >"$T/canned.json" <<'EOF'
{"/user/repos":[{"full_name":"o/r","description":"Parity repo"},{"full_name":"o/other","description":null}],
 "/search/issues":{"items":[{"number":7,"title":"Fix the parity bug","html_url":"https://github.com/o/r/pull/7",
   "repository_url":"https://api.github.com/repos/o/r","updated_at":"2026-12-14T08:00:00Z","pull_request":{}}]},
 "/search/code":{"items":[{"name":"inbox.todos.md","path":"work/inbox.todos.md","repository":{"full_name":"o/r"}}]},
 "/user":{"login":"parity"}}
EOF

mkfifo "$T/fake.in"
"$FAKE_GITHUB" "$REPO" "$TOKEN" "$S" "$T/canned.json" <"$T/fake.in" >"$T/fake.out" &
fake_pid=$!
exec {fake_in}>"$T/fake.in"
for _ in $(seq 100); do [ -s "$T/fake.out" ] && break; sleep 0.1; done
api=$(head -n1 "$T/fake.out")
export KAIHUMAN_GITHUB_API=$api
"$KH_BIN" repo use "$REPO" >/dev/null

# --- install from this checkout through a file:// marketplace -----------------------------------
M=$T/market
mkdir -p "$M" && cp -a "$root/palette-index.toml" "$root/plugins" "$M/"
git -C "$M" init -q -b main && git -C "$M" add -A &&
  git -C "$M" -c user.name=parity -c user.email=parity@example.invalid commit -qm init
"$magic" palette plugin lint "$M/plugins/kaihuman" >/dev/null 2>&1
"$magic" palette marketplace add "file://$M" --yes >/dev/null 2>&1
"$magic" palette plugin install kaihuman --yes >/dev/null 2>&1
"$magic" palette plugin enable kaihuman >/dev/null 2>&1
"$magic" palette plugin list | grep -q 'kaihuman.*market.*enabled.*ok' || {
  echo "palette-parity: plugin not installed" >&2
  "$magic" palette plugin list >&2
  exit 1
}

# --- checks ---------------------------------------------------------------------------------------
fails=0
mkdir -p "$T/log"
result() { # id ok what; every check's output stays in $T/log/<id> (KEEP=1 to read it)
  cp "$T/out" "$T/log/$1"
  if [ "$2" = 0 ]; then printf '%s\tpass\t%s\n' "$1" "$3"; else
    printf '%s\tfail\t%s\n' "$1" "$3"
    fails=$((fails + 1))
    [ -n "${VERBOSE:-}" ] && sed 's/^/    /' "$T/out" >&2
  fi
  return 0
}
matches() { if grep -Eq -- "$1" "$T/out"; then echo 0; else echo 1; fi; }
# q <id> <regex> <mode> [text] — the row's titles/subtitles must match <regex> (ERE).
q() {
  local id=$1 re=$2 mode=$3
  shift 3
  if [ "$mode" = - ]; then
    "$magic" palette query --plugins=all --json -- "$*" >"$T/out" 2>&1 || true
  else
    "$magic" palette query --plugins=all --json --mode "$mode" -- "$*" >"$T/out" 2>&1 || true
  fi
  result "$id" "$(matches "$re")" "query ${mode/#-/main} $*"
}
# proto <id> <regex> <host line>… — straight to `kh palette serve` after `hello`.
proto() {
  local id=$1 re=$2
  shift 2
  {
    printf '{"type":"hello","v":1,"host":"parity","locale":"en","dirs":{"config":"%s","data":"%s","state":"%s","cache":"%s"},"caps":["open_url","copy","notify","run_terminal","run_background","open_view"]}\n' \
      "$XDG_CONFIG_HOME/magic/palette" "$XDG_DATA_HOME/magic/palette" "$XDG_STATE_HOME/magic/palette" "$XDG_CACHE_HOME/magic/palette"
    for l in "$@"; do printf '%s\n' "$l"; sleep 0.5; done
    sleep 2
    printf '{"type":"shutdown"}\n'
  } | timeout 20 "$KH_BIN" palette serve >"$T/out" 2>&1 || true
  result "$id" "$(matches "$re")" "kh palette serve: ${*: -1}"
}
# cmd <id> <regex> <argv>…
cmd() {
  local id=$1 re=$2
  shift 2
  "$@" >"$T/out" 2>&1 </dev/null || true
  result "$id" "$(matches "$re")" "$(basename "$1") ${*:2}"
}

# Main search and keys
q M1 'Vitest docs' b vit
q M2 'DuckDuckGo|Google' - parity
proto M3 '"tools":\[.*"prefix":"l".*"prefix":"e"' '{"type":"query","id":1,"mode":"bookmarks","text":"","submit":false,"main":true}'
proto M4 'inbox\.todos\.md' '{"type":"children","id":1,"item":"bookmarks:search:inbox"}'
proto M6 'Capture' '{"type":"query","id":1,"mode":"capture","text":"a thought","submit":false,"main":true}'
proto M7 'Add todo for acme-gmbh: call back' '{"type":"query","id":1,"mode":"business","text":"todo acme: call back","submit":false,"main":true}'
q M7 'Add todo for acme-gmbh: call back' - 'todo acme: call back'
q M8 '>b +Bookmarks' - '?'
# Modes
q P1 'Rust book' b rust
q P2 'Claude' a 'what is parity'
q P3 'Commit message' p commit
q P4 'DeepL' t hello
q P5 'o/other' r ''
q P6 'o/other' g ''
q P7 'Fix the parity bug' gw ''
q P8 'inbox\.todos\.md|Todo' f ''
q P9 'List a folder' x ''
q P10 'Parity dump|New braindump' d ''
q P11 'claude\.ai/code|o/r' c 'o/r fix the tests'
q P12 'usage|Usage|account' u ''
q P13 'Wi-Fi|nmcli|NetworkManager' w ''
q P14 '#ff0000|255|rgb' k '#ff0000'
q P15 'smile|😀' s smile
q P16 'Capture' q 'a thought'
q P17 'Offline sync' id offline
q P18 'parity-notes\.txt' o parity
q P19 '>m +Google Maps.*>n +npm.*>i +IMDb' - '?'
proto P19 '"prefix":"l".*"prefix":"e"' '{"type":"query","id":1,"mode":"bookmarks","text":"","submit":false,"main":true}'
# Actions and CLI
proto A1 'note:\.lifeos/dump\.md' '{"type":"action","id":1,"action":"note","item":null,"inputs":{}}'
proto A2 'repo:o/r' '{"type":"action","id":1,"action":"switch-repo","item":null,"inputs":{}}'
proto A3 'Synced with GitHub' '{"type":"action","id":1,"action":"sync-now","item":null,"inputs":{}}'
proto A4 'app\.kaihuman\.com' '{"type":"action","id":1,"action":"open-console","item":null,"inputs":{}}'
proto A5 'Logged in \(token from env\)' '{"type":"action","id":1,"action":"login","item":null,"inputs":{}}'
q A6 'Set the DeepL API key' t hello
cmd A7 '"repo_access":true' "$KH_BIN" --json auth status
mkdir -p "$XDG_CONFIG_HOME/chromium"
cmd A8 'com\.kaihuman\.palette' "$magic" palette plugin run kaihuman -- native-host install abcdefghijklmnopabcdefghijklmnop
# Braindump window
proto B1 'open_view|braindump' '{"type":"action","id":1,"action":"new","item":"braindumps:new","inputs":{}}'
proto B2 'Parity dump' '{"type":"event","name":"tick"}' '{"type":"query","id":1,"mode":"braindumps","text":"","submit":false,"main":false}'
proto B7 '"status":"synced [0-9]{2}:[0-9]{2}"' '{"type":"event","name":"tick"}'
# Auth, storage, integration
cmd X3 '"source":"env"' "$KH_BIN" --json auth status
cmd X6 'kaihuman/braindumps' find "$XDG_DATA_HOME/kaihuman" "$XDG_CACHE_HOME/kaihuman" -maxdepth 1
cmd X5 '"repo":"o/r"|o/r' cat "$XDG_CONFIG_HOME/kaihuman/palette.json"
mkdir -p "$XDG_CONFIG_HOME/google-chrome"
cmd X8 'com\.kaihuman\.palette' "$KH_BIN" native-host install abcdefghijklmnopabcdefghijklmnop

printf 'checks failed: %s\n' "$fails"
[ "$fails" = 0 ]

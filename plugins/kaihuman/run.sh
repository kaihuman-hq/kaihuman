#!/bin/sh
# Launcher for the kaihuman palette plugin: the plugin is the `kh` binary (`kh palette serve`), which
# a marketplace checkout cannot carry. KH_BIN overrides the binary (a debug build, a path).
# Without it, speak protocol v1 just far enough to show what is wrong: `ready`, then one error row
# per request.
bin=${KH_BIN:-kh}
if command -v "$bin" >/dev/null 2>&1; then
  exec "$bin" palette serve
fi

msg='install kh: it was not found on PATH. Install it with: curl -fsSL https://kaihuman.com/install.sh | KAIHUMAN_BIN=kh sh'

read -r _hello || exit 0
printf '%s\n' '{"type":"ready","v":1}'
while IFS= read -r line; do
  type=$(printf '%s\n' "$line" | sed -n 's/^{ *"type": *"\([a-z_]*\)".*/\1/p')
  case $type in
    shutdown) exit 0 ;;
    query | children | action | cli | preview)
      id=$(printf '%s\n' "$line" | sed -n 's/^{ *"type": *"[a-z_]*", *"id": *\([0-9][0-9]*\).*/\1/p')
      [ -n "$id" ] && printf '{"type":"error","id":%s,"message":"%s"}\n' "$id" "$msg"
      ;;
  esac
done

#!/bin/sh
# Tests kh-install.sh against a fake release served from file://: install, latest-version lookup
# (other apps' tags and prereleases ignored), upgrade, --bin-dir, version pin, checksum mismatch,
# uninstall. Run: sh apps/kh/scripts/test-install.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
installer=$here/../../landing-page-nextgen/public/kh-install.sh
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) target=x86_64-unknown-linux-musl ;;
  Linux-aarch64 | Linux-arm64) target=aarch64-unknown-linux-musl ;;
  Darwin-arm64) target=aarch64-apple-darwin ;;
  Darwin-x86_64) target=x86_64-apple-darwin ;;
esac

fail() { echo "FAIL: $*"; exit 1; }

# release <version>: kh-v<version>/kh-<version>-<target>.tar.gz(.sha256) whose kh prints its version
release() {
  rel=$work/dl/kh-v$1
  name=kh-$1-$target
  mkdir -p "$rel" "$work/stage/$name"
  printf '#!/bin/sh\necho "kh %s"\n' "$1" > "$work/stage/$name/kh"
  chmod +x "$work/stage/$name/kh"
  tar -czf "$rel/$name.tar.gz" -C "$work/stage" "$name"
  (cd "$rel" && { sha256sum "$name.tar.gz" 2>/dev/null || shasum -a 256 "$name.tar.gz"; } > "$name.tar.gz.sha256")
}
release 1.2.0
release 1.10.0
cat > "$work/releases.json" <<'JSON'
[
  {"tag_name": "cli-v9.0.0"},
  {"tag_name": "kh-v2.0.0-rc1"},
  {"tag_name": "kh-v1.2.0"},
  {"tag_name": "kh-v1.10.0"}
]
JSON

mkdir -p "$work/home"
run() {
  HOME=$work/home SHELL=/bin/bash PATH=/usr/bin:/bin KH_API_URL=file://$work/releases.json KH_DOWNLOAD_BASE=file://$work/dl KH_INSTALL_DIR=$work/bin \
    sh "$installer" "$@"
}

run > "$work/out.txt"
[ "$("$work/bin/kh")" = "kh 1.10.0" ] || fail "latest (1.10.0) not installed"
grep -q "Installed kh 1.10.0" "$work/out.txt" || fail "no install message"
grep -q "kh update" "$work/out.txt" || fail "no next steps"
grep -qF "export PATH=\"$work/bin:\$PATH\"" "$work/home/.bashrc" 2>/dev/null ||
  grep -qF "export PATH=\"$work/bin:\$PATH\"" "$work/home/.bash_profile" 2>/dev/null || fail "PATH line not added"

KH_VERSION=1.2.0 run > "$work/out.txt"
[ "$("$work/bin/kh")" = "kh 1.2.0" ] || fail "KH_VERSION pin ignored"
grep -q "Upgraded kh (1.10.0 -> 1.2.0)" "$work/out.txt" || fail "no upgrade message"
run --version kh-v1.10.0 > "$work/out.txt"
[ "$("$work/bin/kh")" = "kh 1.10.0" ] || fail "--version pin ignored"
run > "$work/out.txt"
grep -q "already installed" "$work/out.txt" || fail "no refresh message"
[ "$(cat "$work/home"/.bash* | grep -c 'kh-install.sh')" = 1 ] || fail "PATH line added twice"

KH_NO_MODIFY_PATH=1 run --bin-dir "$work/other" > "$work/out.txt" 2>&1
grep -q "not on your PATH" "$work/out.txt" || fail "no PATH hint with KH_NO_MODIFY_PATH"
cat "$work/home"/.bash* | grep -q "$work/other" && fail "KH_NO_MODIFY_PATH ignored"
run --bin-dir "$work/other" --no-modify-path > /dev/null 2>&1
mkdir -p "$work/zhome"
HOME=$work/zhome SHELL=/bin/zsh PATH=/usr/bin:/bin KH_API_URL=file://$work/releases.json KH_DOWNLOAD_BASE=file://$work/dl \
  KH_INSTALL_DIR=$work/zbin sh "$installer" > /dev/null
grep -q "$work/zbin" "$work/zhome/.zshrc" || fail "zsh PATH line not added"

[ -x "$work/other/kh" ] || fail "--bin-dir ignored"
ls -a "$work/other" | grep -q '\.kh\.new' && fail "temp file left behind"

echo tampered >> "$work/dl/kh-v1.2.0/kh-1.2.0-$target.tar.gz"
if KH_VERSION=1.2.0 run > "$work/out.txt" 2>&1; then fail "tampered archive accepted"; fi
grep -q "checksum verification failed" "$work/out.txt" || { cat "$work/out.txt"; fail "wrong error"; }
[ "$("$work/bin/kh")" = "kh 1.10.0" ] || fail "binary changed despite the mismatch"

if KH_VERSION=3.0.0 run > "$work/out.txt" 2>&1; then fail "missing release accepted"; fi
if run --nope > "$work/out.txt" 2>&1; then fail "unknown flag accepted"; fi

run --uninstall > "$work/out.txt"
[ ! -e "$work/bin/kh" ] || fail "uninstall left kh"
grep -q "are kept" "$work/out.txt" || fail "no uninstall note"
cat "$work/home"/.bash* | grep -q 'kh-install.sh' && fail "uninstall left the PATH line"
run --uninstall > "$work/out.txt"
grep -q "no kh in" "$work/out.txt" || fail "second uninstall"
echo "kh-install.sh: ok"

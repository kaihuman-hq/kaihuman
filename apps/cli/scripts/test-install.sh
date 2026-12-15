#!/bin/sh
# Tests the installer against a fake release served from file://. Run: sh scripts/test-install.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
installer=$here/../../landing-page-nextgen/public/install.sh
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) platform=linux-x86_64 ;;
  Linux-aarch64 | Linux-arm64) platform=linux-aarch64 ;;
  Darwin-arm64) platform=darwin-arm64 ;;
  Darwin-x86_64) platform=darwin-x86_64 ;;
esac

rel=$work/dl/cli-v9.9.9
name=kaihuman-9.9.9-$platform
mkdir -p "$rel" "$work/$name"
printf '#!/bin/sh\necho fake kaihuman\n' > "$work/$name/kaihuman"
tar -czf "$rel/$name.tar.gz" -C "$work" "$name"
(cd "$rel" && { sha256sum "$name.tar.gz" 2>/dev/null || shasum -a 256 "$name.tar.gz"; } > SHA256SUMS)

run() {
  KAIHUMAN_VERSION=9.9.9 KAIHUMAN_BASE_URL=file://$work/dl KAIHUMAN_INSTALL_DIR=$work/bin sh "$installer" "$@"
}

run > "$work/out.txt"
[ "$("$work/bin/kaihuman")" = "fake kaihuman" ] || { echo "FAIL: binary not installed"; exit 1; }
grep -q "kaihuman skills install" "$work/out.txt" || { echo "FAIL: no next steps"; exit 1; }
# kh releases (kh-v*) are a different binary: point there, so a newer kh release is not mistaken
# for a stale installer.
grep -q "kh-install.sh | sh" "$work/out.txt" || { echo "FAIL: no kh installer hint"; exit 1; }
grep -q "kaihuman TUI 9.9.9" "$work/out.txt" || { echo "FAIL: binary not named"; exit 1; }

rm -rf "$work/bin"
echo tampered >> "$rel/$name.tar.gz"
if run > "$work/out2.txt" 2>&1; then echo "FAIL: tampered archive accepted"; exit 1; fi
grep -q "checksum mismatch" "$work/out2.txt" || { echo "FAIL: wrong error"; cat "$work/out2.txt"; exit 1; }
[ ! -e "$work/bin/kaihuman" ] || { echo "FAIL: installed despite mismatch"; exit 1; }

# The kh variant runs kh-install.sh (its own test: apps/kh/scripts/test-install.sh) with the
# version and install dir passed on.
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) target=x86_64-unknown-linux-musl ;;
  Linux-aarch64 | Linux-arm64) target=aarch64-unknown-linux-musl ;;
  Darwin-arm64) target=aarch64-apple-darwin ;;
  Darwin-x86_64) target=x86_64-apple-darwin ;;
esac
rel=$work/khdl/kh-v9.9.9
name=kh-9.9.9-$target
mkdir -p "$rel" "$work/$name"
printf '#!/bin/sh\necho fake kh\n' > "$work/$name/kh"
tar -czf "$rel/$name.tar.gz" -C "$work" "$name"
(cd "$rel" && { sha256sum "$name.tar.gz" 2>/dev/null || shasum -a 256 "$name.tar.gz"; } > "$name.tar.gz.sha256")
export KAIHUMAN_KH_INSTALLER=file://$here/../../landing-page-nextgen/public/kh-install.sh
export KH_DOWNLOAD_BASE=file://$work/khdl

KAIHUMAN_BIN=kh run > "$work/out3.txt"
[ "$("$work/bin/kh")" = "fake kh" ] || { echo "FAIL: kh not installed"; exit 1; }
grep -q "marketplace add" "$work/out3.txt" || { echo "FAIL: no kh next steps"; exit 1; }
rm -rf "$work/bin"
run kh > /dev/null
[ -x "$work/bin/kh" ] || { echo "FAIL: kh argument not honoured"; exit 1; }
if KAIHUMAN_BIN=nope run > "$work/out4.txt" 2>&1; then echo "FAIL: unknown binary accepted"; exit 1; fi
grep -q "unknown binary" "$work/out4.txt" || { echo "FAIL: wrong error for unknown binary"; exit 1; }
echo "install.sh: ok"

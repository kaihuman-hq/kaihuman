#!/bin/sh
# Packs the release build of `kh` into target/package/kh-<version>-<os>-<arch>.tar.gz, with the license.
# Run from the repository root after `cargo build --release -p kh`. Set TARGET (a Rust target
# triple) to pack a cross-compiled build; the name then follows the triple, not this host. The
# names match install.sh (linux-x86_64, linux-aarch64, darwin-arm64, darwin-x86_64).
set -eu
cd "$(dirname "$0")/../.."

version=$(sed -n 's/^version = "\(.*\)"$/\1/p' apps/kh/Cargo.toml | head -n 1)
bin_dir=target/release
case "${TARGET:-}" in
  "") os=$(uname -s | tr '[:upper:]' '[:lower:]'); arch=$(uname -m) ;;
  x86_64-apple-darwin) os=darwin; arch=x86_64; bin_dir=target/$TARGET/release ;;
  aarch64-apple-darwin) os=darwin; arch=arm64; bin_dir=target/$TARGET/release ;;
  *) echo "Unsupported TARGET $TARGET" >&2; exit 1 ;;
esac
name="kh-$version-$os-$arch"
stage="target/package/$name"

rm -rf "$stage" "$stage.tar.gz"
mkdir -p "$stage"
cp "$bin_dir/kh" LICENSE "$stage/"
strip "$stage/kh"
tar -czf "$stage.tar.gz" -C target/package "$name"
rm -rf "$stage"
echo "Packaged $stage.tar.gz"

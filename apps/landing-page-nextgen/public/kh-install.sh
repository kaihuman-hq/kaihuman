#!/bin/sh
# Install kh, the kaihuman agent CLI and magic-palette plugin — https://github.com/kaihuman-hq/kaihuman
#
#   curl -fsSL https://kaihuman.com/kh-install.sh | sh
#
# Downloads the kh release archive for this system from GitHub (`kh-v<version>` releases, made by
# .github/workflows/kh-release.yml), verifies its SHA-256, and installs `kh`. Linux and macOS only.
# Re-running upgrades in place (so does `kh update`).
#
# Env vars:
#   KH_VERSION       pin a release, e.g. 0.2.0 or kh-v0.2.0 (default: the latest kh release)
#   KH_INSTALL_DIR   install directory (default: ~/.local/bin)
#   KH_NO_MODIFY_PATH=1  do not add the install directory to PATH in your shell config
#   KH_DOWNLOAD_BASE / KH_API_URL  override the release locations (mirrors, tests)
#
# Flags:
#   --bin-dir DIR    same as KH_INSTALL_DIR
#   --version V      same as KH_VERSION
#   --no-modify-path same as KH_NO_MODIFY_PATH=1
#   --uninstall      remove kh and its PATH line (your data, settings and clones stay)
#   -h, --help       show this help

set -eu

REPO="kaihuman-hq/kaihuman"
INSTALL_DIR="${KH_INSTALL_DIR:-$HOME/.local/bin}"
VERSION="${KH_VERSION:-}"
UNINSTALL=0
MODIFY_PATH=1
[ "${KH_NO_MODIFY_PATH:-}" = 1 ] && MODIFY_PATH=0
# Tags the line this script adds to a shell config, so a re-run skips it and --uninstall finds it.
PATH_MARK="# added by kh-install.sh"

log() { printf '%s\n' "$*"; }
err() { printf 'kh-install.sh: %s\n' "$*" >&2; }
die() {
  err "$*"
  exit 1
}

usage() {
  cat <<'USAGE'
Usage: kh-install.sh [--bin-dir DIR] [--version V] [--no-modify-path] [--uninstall]

Installs the kh binary from its latest GitHub release (checksum verified).

Env vars:
  KH_VERSION       pin a release (e.g. 0.2.0); default: latest
  KH_INSTALL_DIR   install directory; default: ~/.local/bin
  KH_NO_MODIFY_PATH=1  leave your shell config alone
USAGE
}

while [ $# -gt 0 ]; do
  case "$1" in
    --bin-dir)
      shift
      [ $# -gt 0 ] || die "--bin-dir requires an argument"
      INSTALL_DIR="$1"
      ;;
    --version)
      shift
      [ $# -gt 0 ] || die "--version requires an argument"
      VERSION="$1"
      ;;
    --no-modify-path) MODIFY_PATH=0 ;;
    --uninstall) UNINSTALL=1 ;;
    -h | --help)
      usage
      exit 0
      ;;
    *) die "unknown argument: $1 (see --help)" ;;
  esac
  shift
done

fetch() {
  # fetch <url> <outfile>
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$1" -o "$2"
  elif command -v wget >/dev/null 2>&1; then
    wget -q "$1" -O "$2"
  else
    die "curl or wget is required"
  fi
}

fetch_stdout() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$1"
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O - "$1"
  else
    die "curl or wget is required"
  fi
}

# The config file of the user's login shell ($SHELL), where the PATH line goes.
shell_rc() {
  case "$(basename "${SHELL:-sh}")" in
    zsh) echo "${ZDOTDIR:-$HOME}/.zshrc" ;;
    bash)
      # macOS Terminal starts login shells, which read .bash_profile, not .bashrc.
      if [ "$(uname -s)" = Darwin ]; then echo "$HOME/.bash_profile"; else echo "$HOME/.bashrc"; fi
      ;;
    fish) echo "$HOME/.config/fish/conf.d/kh.fish" ;;
    *) echo "$HOME/.profile" ;;
  esac
}

add_to_path() {
  case ":$PATH:" in *":$INSTALL_DIR:"*) return 0 ;; esac
  rc=$(shell_rc)
  case "$rc" in
    *.fish) line="fish_add_path \"$INSTALL_DIR\" $PATH_MARK" ;;
    *) line="export PATH=\"$INSTALL_DIR:\$PATH\" $PATH_MARK" ;;
  esac
  if [ "$MODIFY_PATH" -eq 0 ]; then
    err "warning: ${INSTALL_DIR} is not on your PATH; add to your shell config:"
    log "    $line"
    return 0
  fi
  if [ -f "$rc" ] && grep -qF "$line" "$rc"; then
    :
  else
    mkdir -p "$(dirname "$rc")" && printf '\n%s\n' "$line" >> "$rc" ||
      die "cannot write ${rc} (re-run with --no-modify-path and add ${INSTALL_DIR} to PATH yourself)"
    log "Added ${INSTALL_DIR} to PATH in ${rc}"
  fi
  log "Open a new terminal, or run: export PATH=\"${INSTALL_DIR}:\$PATH\""
}

remove_from_path() {
  for rc in "${ZDOTDIR:-$HOME}/.zshrc" "$HOME/.bashrc" "$HOME/.bash_profile" "$HOME/.profile" "$HOME/.config/fish/conf.d/kh.fish"; do
    [ -f "$rc" ] && grep -qF "$PATH_MARK" "$rc" || continue
    grep -vF "$PATH_MARK" "$rc" > "$rc.kh.$$" || true
    cat "$rc.kh.$$" > "$rc" && rm -f "$rc.kh.$$"
    log "removed the kh PATH line from ${rc}"
  done
}

# Must match the targets in .github/workflows/kh-release.yml and `kh update`.
detect_target() {
  os="$(uname -s)"
  arch="$(uname -m)"
  case "$os" in
    Linux)
      case "$arch" in
        x86_64 | amd64) echo "x86_64-unknown-linux-musl" ;;
        aarch64 | arm64) echo "aarch64-unknown-linux-musl" ;;
        *) die "unsupported Linux architecture: $arch (build from source: cargo install --git https://github.com/$REPO kh)" ;;
      esac
      ;;
    Darwin)
      case "$arch" in
        x86_64) echo "x86_64-apple-darwin" ;;
        arm64) echo "aarch64-apple-darwin" ;;
        *) die "unsupported macOS architecture: $arch" ;;
      esac
      ;;
    *) die "unsupported OS: $os (only Linux and macOS; on Windows, use WSL)" ;;
  esac
}

# The repository also has cli-v* and desktop-v* releases, so /releases/latest may not be kh's:
# take the highest kh-v<x.y.z> tag (prereleases, x.y.z-rc, are skipped).
resolve_version() {
  if [ -n "$VERSION" ]; then
    v="${VERSION#kh-v}"
    echo "${v#v}"
    return
  fi
  v=$(fetch_stdout "${KH_API_URL:-https://api.github.com/repos/${REPO}/releases?per_page=100}" |
    sed -n 's/.*"tag_name": *"kh-v\([0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\)".*/\1/p' |
    sort -t. -k1,1n -k2,2n -k3,3n | tail -n 1) || true
  [ -n "$v" ] || die "could not find a kh release (offline, or GitHub rate limit?). Retry later, or pin one: KH_VERSION=0.1.0"
  echo "$v"
}

sha256_check() {
  # sha256_check <dir> <sumfile>
  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$1" && sha256sum -c "$2") >/dev/null 2>&1 || die "checksum verification failed for ${2%.sha256}"
  elif command -v shasum >/dev/null 2>&1; then
    (cd "$1" && shasum -a 256 -c "$2") >/dev/null 2>&1 || die "checksum verification failed for ${2%.sha256}"
  else
    die "no sha256sum/shasum found: cannot verify the download"
  fi
}

do_install() {
  command -v tar >/dev/null 2>&1 || die "'tar' is required"
  target=$(detect_target)
  version=$(resolve_version)
  name="kh-${version}-${target}"
  archive="${name}.tar.gz"
  base_url="${KH_DOWNLOAD_BASE:-https://github.com/${REPO}/releases/download}/kh-v${version}"

  tmpdir=$(mktemp -d)
  trap 'rm -rf "$tmpdir"' EXIT

  log "Downloading ${archive} ..."
  fetch "${base_url}/${archive}" "${tmpdir}/${archive}" || die "download failed: ${base_url}/${archive}"
  fetch "${base_url}/${archive}.sha256" "${tmpdir}/${archive}.sha256" || die "download failed: ${base_url}/${archive}.sha256"
  sha256_check "$tmpdir" "${archive}.sha256"

  tar -xzf "${tmpdir}/${archive}" -C "$tmpdir"
  [ -f "${tmpdir}/${name}/kh" ] || die "archive did not contain ${name}/kh"
  mkdir -p "$INSTALL_DIR" || die "cannot create ${INSTALL_DIR} (set KH_INSTALL_DIR or --bin-dir to a writable directory)"
  [ -w "$INSTALL_DIR" ] || die "${INSTALL_DIR} is not writable (set KH_INSTALL_DIR or --bin-dir to a directory you own)"
  previous=""
  if [ -x "${INSTALL_DIR}/kh" ]; then
    previous=$("${INSTALL_DIR}/kh" --version 2>/dev/null || true)
    previous="${previous#kh }"
  fi
  # Copy beside, then rename: safe while kh (the palette plugin) is running.
  cp "${tmpdir}/${name}/kh" "${INSTALL_DIR}/.kh.new.$$"
  chmod +x "${INSTALL_DIR}/.kh.new.$$"
  mv -f "${INSTALL_DIR}/.kh.new.$$" "${INSTALL_DIR}/kh"

  if [ "$previous" = "$version" ]; then
    log "kh ${version} was already installed; refreshed ${INSTALL_DIR}/kh"
  elif [ -n "$previous" ]; then
    log "Upgraded kh (${previous} -> ${version}) in ${INSTALL_DIR}"
  else
    log "Installed kh ${version} to ${INSTALL_DIR}"
  fi

  add_to_path

  cat <<'NEXT'

Next:
  kh doctor                 check git, gh, the token and the repository
  kh auth login --repo <owner>/<name>
  magic palette marketplace add kaihuman-hq/kaihuman && magic palette plugin install kaihuman

Update later with: kh update
NEXT
}

do_uninstall() {
  if [ -e "${INSTALL_DIR}/kh" ] || [ -L "${INSTALL_DIR}/kh" ]; then
    rm -f "${INSTALL_DIR}/kh"
    log "removed ${INSTALL_DIR}/kh"
  else
    log "no kh in ${INSTALL_DIR}"
  fi
  remove_from_path
  log "Your settings (~/.config/kaihuman) and clones (~/.local/share/kaihuman) are kept."
}

if [ "$UNINSTALL" -eq 1 ]; then
  do_uninstall
else
  do_install
fi

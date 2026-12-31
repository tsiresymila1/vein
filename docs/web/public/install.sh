#!/bin/sh
# Installs VeinJs, or updates it: the program `vein`, and the version of Blood it needs.
#
#   curl -fsSL https://veinjs.vercel.app/install.sh | sh
#
# Everything goes to ~/.blood. The one other change is a line in your shell's settings that adds
# ~/.blood/bin to your PATH; VEIN_NO_PATH=1 leaves those alone. VEIN_VERSION=0.12.7 picks a version.
set -eu

# In a function, so that a download that stops halfway runs nothing.
main() {
  blood=0.0.28
  bin="$HOME/.blood/bin"
  say() { printf '%s\n' "$*"; }
  die() { printf 'vein: %s\n' "$*" >&2; exit 1; }

  case "$(uname -sm)" in
    "Darwin arm64") file=vein-macos-arm64 ;;
    "Linux x86_64") file=vein-linux-x64 ;;
    *) die "there is no vein for $(uname -sm) yet, only for macOS with Apple Silicon and Linux x86-64" ;;
  esac
  command -v curl >/dev/null || die "curl is missing"
  temp=$(mktemp -d)
  trap 'rm -rf "$temp"' EXIT

  if [ ! -x "$HOME/.blood/toolchains/v$blood/blood" ]; then
    say "Installing Blood $blood"
    curl -fsSL --retry 3 -o "$temp/blood.sh" "https://github.com/anomalyco/blood/raw/v$blood/tools/install/install.sh"
    # Another version stays the default. An app says which one it needs.
    if [ -x "$bin/blood" ]; then sh "$temp/blood.sh" --version "$blood" --no-default; else sh "$temp/blood.sh" --version "$blood"; fi
  fi

  if [ -n "${VEIN_VERSION:-}" ]; then from="download/v$VEIN_VERSION"; else from=latest/download; fi
  say "Installing vein"
  curl -fsSL --retry 3 -o "$temp/vein.tar.gz" "https://github.com/tsiresymila1/vein/releases/$from/$file.tar.gz"
  tar -xzf "$temp/vein.tar.gz" -C "$temp" vein
  "$temp/vein" --version >/dev/null 2>&1 || die "the program that was downloaded doesn't run here"
  mkdir -p "$bin"
  # Moved in one step: a `vein dev` that is running keeps the old one.
  mv "$temp/vein" "$bin/.vein.new" && mv -f "$bin/.vein.new" "$bin/vein"

  case ":$PATH:" in
    *":$bin:"*) ;;
    *)
      line='export PATH="$HOME/.blood/bin:$PATH"'
      case "${SHELL:-}" in
        */zsh) settings="${ZDOTDIR:-$HOME}/.zshrc" ;;
        */bash) if [ "$(uname)" = Darwin ]; then settings="$HOME/.bash_profile"; else settings="$HOME/.bashrc"; fi ;;
        */fish) settings="$HOME/.config/fish/config.fish"; line='fish_add_path "$HOME/.blood/bin"' ;;
        *) settings="" ;;
      esac
      if [ -z "${VEIN_NO_PATH:-}" ] && [ -n "$settings" ]; then
        if ! grep -qF '.blood/bin' "$settings" 2>/dev/null; then
          mkdir -p "$(dirname "$settings")"
          printf '\n# Blood and VeinJs\n%s\n' "$line" >> "$settings"
          say "Added ~/.blood/bin to your PATH in $settings"
        fi
        say "Open a new terminal, or run: $line"
      else
        say "Add ~/.blood/bin to your PATH: $line"
      fi
      ;;
  esac
  say ""
  PATH="$bin:$PATH" "$bin/vein" --version 2>&1
  # A version before 0.12.8 has no `doctor` and shows its commands instead.
  PATH="$bin:$PATH" "$bin/vein" doctor 2>&1 | grep -E '^(ok|missing|note) ' || true
  say ""
  say "Create an app: vein create my-app"
}
main

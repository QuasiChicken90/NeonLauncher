#!/usr/bin/env bash

set -e

cd "$(dirname "$0")"

rm -f "Library/Config/configuration_setup.json"
rm -f "Library/Config/configuration.json"
rm -f "Library/Config/account.json"

rm -rf "release"

OS="$(uname -s)"

if [[ "$OS" == "Darwin" ]]; then
  npm run pack -- --mac --x64 --arm64
elif [[ "$OS" == "Linux" ]]; then
  npm run pack -- --linux
else
  echo "Unsupported OS: $OS"
  exit 1
fi

package_linux() {
  local dir="release/linux-unpacked"
  [[ -d "$dir" ]] || return 0

  echo "Packaging Linux..."
  mkdir -p "$dir/Library"
  cp -R "Library/." "$dir/Library/"
  cp "launcher_update.sh" "$dir/launcher_update.sh"
  chmod +x "$dir/launcher_update.sh"

  rm -f "release/update-linux.zip"
  (cd "$dir" && zip -r -y -q "../update-linux.zip" .)
}

package_mac() {
  local dir="$1"   
  local name="$2"
  [[ -d "$dir" ]] || return 0

  echo "Packaging macOS ($name)..."
  local app
  app="$(ls -d "$dir"/*.app | head -n1)"

  mkdir -p "$app/Contents/Resources/Library"
  cp -R "Library/." "$app/Contents/Resources/Library/"

  cp "launcher_update.sh" "$dir/launcher_update.sh"
  chmod +x "$dir/launcher_update.sh"

  rm -f "release/update-mac-$name.zip"

  ditto -c -k --keepParent "$app" "release/update-mac-$name.zip"
}

if [[ "$OS" == "Linux" ]]; then
  package_linux
else
  package_mac "release/mac"       "x64"
  package_mac "release/mac-arm64" "arm64"
fi

ls -1 release/*.zip

read -r -p "Press Enter to exit..."

#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
case "${1-}" in
  --dry-run) echo "Build, verify and archive TuneBar for Apple silicon in dist/"; exit 0 ;;
  '') ;;
  *) echo "Usage: $0 [--dry-run]" >&2; exit 2 ;;
esac
npm run tauri build -- --bundles app -- --locked
app=src-tauri/target/release/bundle/macos/TuneBar.app
codesign --verify --deep --strict "$app"
lipo -verify_arch arm64 "$app/Contents/MacOS/tunebar"
version=$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")
mkdir -p dist
archive="TuneBar-$version-arm64.zip"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
ditto -c -k --keepParent "$app" "$tmp/$archive"
ditto -x -k "$tmp/$archive" "$tmp/unpacked"
codesign --verify --deep --strict "$tmp/unpacked/TuneBar.app"
mv "$tmp/$archive" "dist/$archive"
cd dist
shasum -a 256 "$archive" > "$archive.sha256"
shasum -a 256 -c "$archive.sha256"

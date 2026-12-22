#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
case "${1-}" in
  --dry-run) echo "Build and verify DMG and ZIP packages for Apple silicon in dist/"; exit 0 ;;
  '') ;;
  *) echo "Usage: $0 [--dry-run]" >&2; exit 2 ;;
esac
export RUSTFLAGS="${RUSTFLAGS:-} --remap-path-prefix=$HOME=/build"
npm run tauri build -- --bundles app -- --locked
app=src-tauri/target/release/bundle/macos/TuneBar.app
codesign --verify --deep --strict "$app"
binary="$app/Contents/MacOS/tunebar"
lipo "$binary" -verify_arch arm64
if LC_ALL=C grep -aqF '/Users/' "$binary"; then
  echo "Build contains a local user path" >&2
  exit 1
fi
version=$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")
mkdir -p dist
archive="TuneBar-$version-arm64.zip"
image="TuneBar-$version-arm64.dmg"
tmp=$(mktemp -d)
cleanup() {
  if [ -L "$tmp/volume/Applications" ]; then
    hdiutil detach "$tmp/volume" || return 1
  fi
  rm -rf "$tmp"
}
trap cleanup EXIT
ditto -c -k --keepParent "$app" "$tmp/$archive"
ditto -x -k "$tmp/$archive" "$tmp/unpacked"
codesign --verify --deep --strict "$tmp/unpacked/TuneBar.app"
uvx --from dmgbuild==1.6.7 dmgbuild -s scripts/dmg-settings.py -D "app=$app" TuneBar "$tmp/$image"
hdiutil verify "$tmp/$image"
hdiutil attach -readonly -nobrowse -mountpoint "$tmp/volume" "$tmp/$image"
test "$(readlink "$tmp/volume/Applications")" = /Applications
test -s "$tmp/volume/.DS_Store"
codesign --verify --deep --strict "$tmp/volume/TuneBar.app"
diff -qr "$app" "$tmp/volume/TuneBar.app"
hdiutil detach "$tmp/volume"
for file in "$image" "$archive"; do
  mv "$tmp/$file" "dist/$file"
  (cd dist && shasum -a 256 "$file" > "$file.sha256" && shasum -a 256 -c "$file.sha256")
done

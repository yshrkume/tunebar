#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
profile=
output=dist
case "${1-}" in
  --dry-run) echo "Build and verify DMG and ZIP packages for Apple silicon in dist/"; exit 0 ;;
  --notarize)
    output=dist/notarized
    profile=${2:?Provide a notarytool keychain profile}
    identity=${DEVELOPER_ID_SHA1:?Set the Developer ID Application certificate fingerprint}
    if ! security find-identity -v -p codesigning | awk '/"Developer ID Application: / {print $2}' | grep -Fxq -- "$identity"; then
      echo "Developer ID Application identity unavailable" >&2
      exit 1
    fi
    xcrun notarytool history --keychain-profile "$profile" >/dev/null
    ;;
  '') ;;
  *) echo "Usage: $0 [--dry-run | --notarize PROFILE]" >&2; exit 2 ;;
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
mkdir -p "$output"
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
notarize() {
  xcrun notarytool submit "$1" --keychain-profile "$profile" --wait --output-format json > "$tmp/result.json"
  if [ "$(plutil -extract status raw "$tmp/result.json")" != Accepted ]; then
    cat "$tmp/result.json" >&2
    exit 1
  fi
  xcrun stapler staple "$2"
  xcrun stapler validate "$2"
}
if [ -n "$profile" ]; then
  codesign --force --sign "$identity" --options runtime --timestamp "$app"
  codesign --verify --deep --strict "$app"
  ditto -c -k --keepParent "$app" "$tmp/submission.zip"
  notarize "$tmp/submission.zip" "$app"
fi
ditto -c -k --norsrc --keepParent "$app" "$tmp/$archive"
unzip -q "$tmp/$archive" -d "$tmp/unpacked"
codesign --verify --deep --strict "$tmp/unpacked/TuneBar.app"
uvx --from dmgbuild==1.6.7 dmgbuild -s scripts/dmg-settings.py -D "app=$app" TuneBar "$tmp/$image"
if [ -n "$profile" ]; then
  codesign --sign "$identity" --timestamp "$tmp/$image"
  notarize "$tmp/$image" "$tmp/$image"
  spctl --assess --type open --context context:primary-signature "$tmp/$image"
  for copy in "$app" "$tmp/unpacked/TuneBar.app"; do
    xcrun stapler validate "$copy"
    spctl --assess --type execute "$copy"
  done
fi
hdiutil verify "$tmp/$image"
hdiutil attach -readonly -nobrowse -mountpoint "$tmp/volume" "$tmp/$image"
test "$(readlink "$tmp/volume/Applications")" = /Applications
test -s "$tmp/volume/.DS_Store"
codesign --verify --deep --strict "$tmp/volume/TuneBar.app"
if [ -n "$profile" ]; then
  xcrun stapler validate "$tmp/volume/TuneBar.app"
  spctl --assess --type execute "$tmp/volume/TuneBar.app"
fi
diff -qr "$app" "$tmp/volume/TuneBar.app"
hdiutil detach "$tmp/volume"
for file in "$image" "$archive"; do
  mv "$tmp/$file" "$output/$file"
  (cd "$output" && shasum -a 256 "$file" > "$file.sha256" && shasum -a 256 -c "$file.sha256")
done

# Contributing to TuneBar

Install the [build prerequisites](README.md#build-from-source), then run `npm ci` and `npm run check` from the repository root.

## Test alongside an installed copy

Use the [isolated verification guide](.agents/skills/verify-tunebar/SKILL.md) for changes that affect users. A regular development build shares the installed app’s identifier and can send commands to it. The verification build uses a separate identifier.

Check the affected interactions. For launch changes, hide the player and reopen it from Finder to confirm it appears again.

## Package for Apple silicon

Install [uv](https://docs.astral.sh/uv/) and run `./scripts/package-macos.sh` on an Apple silicon Mac. The script verifies the app and writes a DMG, a ZIP and their SHA-256 checksums to `dist/`.

For installer changes, open the DMG in Finder and check the icon layout. Copy TuneBar to a temporary folder to avoid replacing your installed app.

## Notarize a release

Use a Mac with a Developer ID Application certificate and its private key. Store your Apple credentials in Keychain with `xcrun notarytool store-credentials tunebar`. Set `DEVELOPER_ID_SHA1` to the certificate fingerprint from `security find-identity -v -p codesigning`.

Run `./scripts/package-macos.sh --notarize tunebar`. It submits the app and DMG to Apple, staples both tickets and checks the extracted copies with Gatekeeper. Publish only the files in `dist/notarized/` from a successful run. The default build and the GitHub Actions draft use ad hoc signatures.

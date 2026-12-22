# Contributing to TuneBar

Install the [build prerequisites](README.md#build-from-source), then run `npm ci` and `npm run check` from the repository root.

## Test alongside an installed copy

Use the [isolated verification guide](.agents/skills/verify-tunebar/SKILL.md) for changes that affect users. A regular development build shares the installed app’s identifier and can send commands to it. The verification build uses a separate identifier.

Check the affected interactions. For launch changes, hide the player and reopen it from Finder to confirm it appears again.

## Package for Apple silicon

Install [uv](https://docs.astral.sh/uv/) and run `./scripts/package-macos.sh` on an Apple silicon Mac. The script verifies the app and writes a DMG, a ZIP and their SHA-256 checksums to `dist/`.

For installer changes, open the DMG in Finder and check the icon layout. Copy TuneBar to a temporary folder to avoid replacing your installed app.

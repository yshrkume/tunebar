# TuneBar · YouTube Music in your Mac menu bar

Search for a playlist, start a song, then click back into your work. The player hides and the music keeps playing. You can pause it from a Raycast script without reopening the player.

[Install on Apple silicon](#install) · [Build from source](#build-from-source) · [Watch the 10-second demo](https://github.com/yshrkume/tunebar/raw/refs/heads/main/.github/assets/demo.mp4) · [日本語](README.ja.md)

<p><img src=".github/assets/search.png" width="200" alt="Search results for lofi piano with the Lofi Loft playlist"><img src=".github/assets/menu-player.png" width="200" alt="TuneBar open below the headphones icon in the macOS menu bar"></p>

## Install

TuneBar is free, unofficial and [MIT licensed](LICENSE). It targets current macOS. The prebuilt app is for Apple silicon.

**Before you download** — TuneBar is ad-hoc signed. Apple has not notarized it. Gatekeeper rejected this build in our assessment. If macOS blocks the app, keep your security settings on and [build from source](#build-from-source). A checksum checks file integrity only.

1. Download [TuneBar 0.2.1 for Apple silicon (ZIP, 7 MB)](https://github.com/yshrkume/tunebar/releases/download/v0.2.1/TuneBar-0.2.1-arm64.zip) and its [SHA-256 checksum](https://github.com/yshrkume/tunebar/releases/download/v0.2.1/TuneBar-0.2.1-arm64.zip.sha256).
2. Run `cd ~/Downloads && shasum -a 256 -c TuneBar-0.2.1-arm64.zip.sha256`. Stop if it fails.
3. Unzip the archive. Quit any running copy before moving TuneBar to Applications. Open it from Finder.

<details>
<summary>Homebrew (same unnotarized download)</summary>

Review the [cask](Casks/tunebar.rb) before trusting it. Run these commands only if you trust the publisher and have no existing copy in Applications.

```sh
brew tap yshrkume/tunebar https://github.com/yshrkume/tunebar.git
brew trust --cask yshrkume/tunebar/tunebar
brew install --cask yshrkume/tunebar/tunebar
```

Quit TuneBar before running `brew uninstall --cask yshrkume/tunebar/tunebar`. We verified the download and checksum with `brew fetch`. Gatekeeper still applies.

</details>

### Build from source

Install Xcode Command Line Tools, Rust and the Node version in [.node-version](.node-version).

```sh
git clone https://github.com/yshrkume/tunebar.git
cd tunebar
npm ci
npm run check
npm run tauri build -- --bundles app -- --locked
./install.sh --dry-run
./install.sh
```

The installer checks the signature and backs up an existing app under `~/Library/Application Support/TuneBar/Backups`. Quit TuneBar before installing.

## Try it without signing in

Open TuneBar and search for **lofi piano**. Pick a public playlist and press Play. Click outside to hide the player. Click the menu bar icon or reopen TuneBar from Finder to bring it back. Availability depends on YouTube Music and your region.

TuneBar loads [YouTube Music](https://music.youtube.com/) in a macOS web view. Google receives your requests. TuneBar injects [scripts](src/scripts) to control playback, hide ads and skip video ads. Reloading keeps cookies and sign-in data. Service changes can affect playback.

Right-click the icon for **Reload YouTube Music**, **Launch at Login**, **Picture in Picture** and **Quit TuneBar**. You can also use the Mac media keys.

### Control playback from Raycast or Terminal

With TuneBar running, put this line in a Raycast Script Command or run it in Terminal.

```sh
/Applications/TuneBar.app/Contents/MacOS/tunebar --remote toggle
```

Replace `toggle` with `play`, `pause`, `next` or `previous`.

## Uninstall

Sign out first if needed. Turn off **Launch at Login**, quit TuneBar and move the app to Trash. This leaves local WebKit data and backups in place.

## Contribute

[Separate system CA maintenance notes](scripts/system-ca.md) are unrelated to installation.

Use [the isolated verification guide](.agents/skills/verify-tunebar/SKILL.md) to test alongside an installed copy. A normal development build shares its identifier. Maintainers can run `./scripts/package-macos.sh` on Apple silicon to create a checked ZIP and checksum in `dist/`.

If TuneBar fits your workflow, [star the project](https://github.com/yshrkume/tunebar) or [report a problem](https://github.com/yshrkume/tunebar/issues) with your macOS version and steps to reproduce it.

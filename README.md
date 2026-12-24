<h1 align="center">TuneBar</h1>

<p align="center">
  <a href="https://github.com/yshrkume/tunebar/actions/workflows/ci.yml"><img src="https://github.com/yshrkume/tunebar/actions/workflows/ci.yml/badge.svg?branch=main&amp;event=push" alt="Tests and dependency audits"></a>
  <a href="https://github.com/yshrkume/tunebar/actions/workflows/package.yml"><img src="https://github.com/yshrkume/tunebar/actions/workflows/package.yml/badge.svg?branch=main&amp;event=push" alt="Package checks"></a>
</p>

<p align="center">
  <strong>YouTube Music in your Mac menu bar</strong><br>
  Pick a playlist, click back to work and control playback from Raycast or Terminal.
</p>

<p align="center"><a href="#install">Download for macOS</a> · <a href="#build-from-source">Build from source</a> · <a href="https://github.com/yshrkume/tunebar/raw/refs/heads/main/.github/assets/demo.mp4">10-second demo</a> · <a href="README.ja.md">日本語</a></p>

<p align="center"><img src=".github/assets/search.png" width="200" hspace="6" alt="Search results for lofi piano"> <img src=".github/assets/lofi.png" width="200" hspace="6" alt="Playing Still in TuneBar"></p>

## Install

TuneBar is a free, unofficial app for macOS. The download requires Apple silicon.

**[Download TuneBar](https://github.com/yshrkume/tunebar/releases/download/v0.2.5/TuneBar-0.2.5-arm64.dmg)** · DMG

1. Open the DMG and drag **TuneBar** to **Applications**. If updating, quit TuneBar first and choose **Replace** when prompted.
2. Eject the disk and open TuneBar from Applications. Look for the headphones in the menu bar. TuneBar has no Dock icon.

<details>
<summary>Verify the download with SHA-256</summary>

Save the [checksum](https://github.com/yshrkume/tunebar/releases/download/v0.2.5/TuneBar-0.2.5-arm64.dmg.sha256) alongside the DMG in Downloads. Run this in Terminal and continue only if it prints `OK`.

```sh
cd ~/Downloads && shasum -a 256 -c TuneBar-0.2.5-arm64.dmg.sha256
```

</details>

<details>
<summary>Install with Homebrew</summary>

Review the [cask](Casks/tunebar.rb) before trusting it. Start with no copy of TuneBar in Applications.

```sh
brew tap yshrkume/tunebar https://github.com/yshrkume/tunebar.git
brew trust --cask yshrkume/tunebar/tunebar
brew install --cask yshrkume/tunebar/tunebar
```

</details>

## Play your first song

Search for **lofi piano** and play a public playlist. You can try this without signing in where YouTube Music allows it.

- Click outside the player to hide it. Click the headphones or reopen TuneBar from Finder to bring it back.
- Use the Mac media keys to control playback. Right-click the headphones to reload YouTube Music, enable **Launch at Login**, use **Picture in Picture** or quit.

### Raycast

1. [Download the Raycast commands](https://raw.githubusercontent.com/yshrkume/tunebar/814312886e9cd55cc0e21840ed93347ca323a9fd/raycast/TuneBar-Raycast.zip) and unzip them. Move the **TuneBar** folder somewhere permanent.
2. In Raycast Settings, open **Extensions** → **Scripts** → **Add Script Directory** and select that folder.
3. Start a track in TuneBar. Search for **TuneBar** in Raycast and choose **Play/Pause**, **Play**, **Pause**, **Next Track** or **Previous Track**. You can assign a hotkey to each command.

These commands expect TuneBar in `/Applications`. They send playback requests without opening the player. [View the script template](scripts/package-raycast.py).

### Terminal

Run this while TuneBar is open to toggle playback.

```sh
/Applications/TuneBar.app/Contents/MacOS/tunebar --remote toggle
```

Replace `toggle` with `play`, `pause`, `next` or `previous` to send a specific command.

## Privacy

TuneBar opens [YouTube Music](https://music.youtube.com/) in a WebKit view. Google receives your requests. Reloading preserves cookies and your sign-in session. TuneBar runs [scripts](src/scripts) to control playback, hide ads and skip video ads.

## Uninstall

Sign out if needed, turn off **Launch at Login** and quit TuneBar. Move the app to Trash or, for Homebrew, run `brew uninstall --cask yshrkume/tunebar/tunebar`. Local WebKit data and backups remain.

## Build from source

Install Xcode Command Line Tools, Rust 1.92 or newer with rustfmt and Clippy, and the Node.js version in [.node-version](.node-version). Quit TuneBar before installing.

```sh
git clone https://github.com/yshrkume/tunebar.git
cd tunebar
npm ci
npm run check
npm run tauri build -- --bundles app -- --locked
./install.sh --dry-run
./install.sh
```

The installer checks the signature and backs up an existing app under `~/Library/Application Support/TuneBar/Backups`.

## Contribute

[Report a problem](https://github.com/yshrkume/tunebar/issues) with your macOS version and steps to reproduce it, or [read the contributor guide](CONTRIBUTING.md). TuneBar is [MIT licensed](LICENSE).

If TuneBar makes it easier to listen while you work, consider [starring the project](https://github.com/yshrkume/tunebar).

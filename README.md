<p align="center"><img src=".github/assets/icon.png" width="128" height="128" alt="TuneBar app icon"></p>

<h1 align="center">TuneBar</h1>

macOS menu bar player for YouTube Music, built with [Tauri v2](https://v2.tauri.app/).
It is validated on the current macOS only.

## Usage

| Action | Behavior |
|--------|----------|
| Launch / reopen app | Open YouTube Music (also works before the first tray click) |
| Left-click tray icon | Toggle YouTube Music popover |
| Right-click tray icon | Context menu (Open / Reload / Launch at Login / PiP / Quit) |
| Click outside popover | Auto-hide |
| Media keys | Play/Pause/Next/Previous |

Ads are hidden and video ads are skipped. If loading fails, use **Reload YouTube Music** in the
tray menu; cookies and sign-in are kept.

### Remote commands

Control playback from external tools such as Raycast:

```bash
/Applications/TuneBar.app/Contents/MacOS/tunebar --remote toggle   # or play, pause, next, previous
```

## Development

Requires Node (version in `.node-version`), Rust and Xcode Command Line Tools.

```bash
npm ci
npm run check        # JS tests, cargo fmt, clippy and cargo test
npm run tauri dev    # quit the installed TuneBar first: both share one app identifier
npm run tauri build
./install.sh         # verifies the ad-hoc signed bundle, backs up and replaces /Applications/TuneBar.app
```

## System CA mitigation

`scripts/harden-system-ca.py` removes emSign ECC Root CA - G3 and AAA Certificate Services from
the CLI bundle `/etc/ssl/cert.pem`, per [Apple's advisory](https://support.apple.com/en-us/149555).
It keeps a backup and does not change Keychain trust. A macOS update can restore the bundle, so
rerun the dry run after each update until Apple ships the fix:

```sh
python3 scripts/harden-system-ca.py --dry-run
sudo /usr/bin/python3 scripts/harden-system-ca.py
```

## License

MIT

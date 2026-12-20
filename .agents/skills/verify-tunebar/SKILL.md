---
name: verify-tunebar
description: Launch and drive an isolated build of TuneBar (the macOS menu bar YouTube Music player in this repo) to prove user-facing behavior — native launch/reopen, the player window's YouTube Music page, playback, `--remote` commands, and the tray menu — via the macOS Accessibility tree, capturing AX/PNG evidence. Use after changing src-tauri/src, src/scripts, capabilities or tauri.conf.json, or whenever asked to confirm TuneBar works in the real app rather than only in tests.
---

# Verify TuneBar

TuneBar is a native macOS app: a tray icon plus a frameless 400x600 WKWebView window
that loads `https://music.youtube.com`. There is no CDP or test endpoint. You drive it
the way a user would, through the real native entry points (process launch, second
launch, `open`, `--remote`, tray icon) and through the macOS Accessibility (AX) tree,
which exposes YouTube Music's own ARIA labels (`Play`, `Pause`, `Next`, `Sign in`, ...).

Everything goes through one helper, run from the repo root:

```sh
.agents/skills/verify-tunebar/scripts/tunebar-verify <command>
```

Below, `tv` means that path. `tv help` lists every command.

## Isolation: read this first

- **Never drive or kill the installed `/Applications/TuneBar.app`.** It is usually
  running and playing the user's music. It shares the shipped identifier
  `com.yshrkume.tunebar`, so a plain `npm run tauri dev` or a raw build would connect
  to its single-instance socket (`/tmp/com_yshrkume_tunebar_si.sock`), forward its
  arguments to *the user's* app and exit.
- `tv build` instead builds **`TuneBar Verify.app`** with
  `scripts/verify.conf.json` (`productName: "TuneBar Verify"`,
  `identifier: com.yshrkume.tunebar.verify`). That gives it its own socket
  (`/tmp/com_yshrkume_tunebar_verify_si.sock`), its own WebKit data
  (`~/Library/{WebKit,Caches}/com.yshrkume.tunebar.verify`,
  `~/Library/HTTPStorages/com.yshrkume.tunebar.verify.binarycookies`) and its own
  autostart LaunchAgent name (`TuneBar Verify.plist`). App code is identical.
- Only one verify instance at a time. `tv launch` refuses if any
  `TuneBar Verify` process exists. It will not adopt one it did not start.
- **No global input.** Never use `osascript ... keystroke`, `key code`, or synthetic
  media keys. They go to whatever app is frontmost or to the user's Now Playing app.
  Use AX actions on the verify PID only (`tv ax press ...`). The helper posts only two
  kinds of synthetic event: keys sent with `tv ax key`, which go to the verify PID
  alone (`CGEvent.postToPid`), and a real left or right click on the verify tray icon,
  only when that icon is inside the menu bar strip.
- Playback is audible on the user's speakers. Pause (`tv remote pause`) as soon as a
  proof is captured.

## Launch

Prerequisites: Node from `.node-version` (`fnm use`), Rust, Xcode CLT, and
Accessibility permission for the terminal host (`tv doctor` prints it).

```sh
tv build                 # npm ci if needed, then a debug "TuneBar Verify.app" (~1-3 min incremental)
tv launch --fresh        # wipe verify-only WebKit data, start, wait until usable
```

- The bundle lands at `src-tauri/target/debug/bundle/macos/TuneBar Verify.app`.
  Rebuild after any change to `src-tauri/`, `src/scripts/` or config. `include_str!`
  embeds the injected JS at compile time, so a stale bundle runs old scripts. `tv doctor`
  flags sources newer than the build.
- Ready means usable: `tv launch` prints `READY (player window shows YouTube Music)`
  once the AX tree has an `AXWebArea` named `YouTube Music` containing a `Home` or
  `Sign in` link. That is the rendered page, not just a live process. Times out after 60 s.
- From empty data the page is signed out. It still lists playlists with
  `Play <name>` buttons, and they play. That is the baseline. Signing in is optional
  and persists in the verify data store until `--fresh` or `tv reset-data`.
- `tv launch --background` starts with `--background` (the login-item path). Ready
  means the single-instance socket exists. No window should appear.
- The PID, log (`app.log`) and run id live in `$TMPDIR/tunebar-verify/`.

## Doctor

```sh
tv doctor
```

Read-only. Checks: AX/Screen Recording grants, the bundle exists and its
`CFBundleIdentifier` is `com.yshrkume.tunebar.verify`, no sources newer than the build,
the tracked PID is alive and is this checkout's verify binary, the socket exists. It
also reports the window list, whether the tray icon is visible in the menu bar, and a
page summary. It names any installed TuneBar it found as `untouched`. Ends with
`DOCTOR OK` or `DOCTOR FAIL`. Run it first whenever anything looks off.

## Drive

| User action | Command | Notes |
| --- | --- | --- |
| Launch the app | `tv launch` | Setup calls `show_popover`. The window appears unfocused. |
| Launch again / Raycast-style relaunch | `tv show` | Runs the binary with no args. Single-instance shows the player without stealing focus. |
| Reopen from Finder/Dock | `tv reopen` | `open` the bundle → `RunEvent::Reopen`. Activates the app. The window hides as soon as another app takes focus again. |
| Remote command | `tv remote toggle\|play\|pause\|next\|previous` | Same path as `tunebar --remote <cmd>`. Exits 0 and delivers to the verify instance only. |
| Press a page control | `tv ax press "<label>" [AXRole]` | Exact AXTitle/AXDescription/AXValue match. E.g. `tv ax press "Play Christmas Hits" AXButton`, `tv ax press Pause AXButton`, `tv ax press "Sign in" AXLink`. |
| Press an unlabeled control | `tv ax press-child "<label>" <role> <childRole>` | Presses the first `<childRole>` under the labeled element, e.g. `tv ax press-child Settings AXGroup AXButton`. |
| Type into a field | `tv ax set "<label>" <role> "<text>"`, then `tv ax key return` | Search: `tv ax press "Initiate search" AXButton`, `tv ax set "" AXComboBox "yoasobi idol"`, `tv ax key return`. |
| Keyboard shortcut | `tv ax key cmd+[` (also `cmd+]`, `cmd+shift+h`, `escape`, `pagedown`, ...) | Delivered to the verify PID only. Prove delivery with a positive control (type a letter into a focused field) before reading a "no effect" result. |
| Current page | `tv ax url` | The top document's `location.href` (AXURL of the web area). Off `music.youtube.com` it prints only origin and path, so sign-in query values never reach evidence. |
| Window width | `tv ax resize <w> <h>` | Only to measure YouTube Music's responsive layout. The app always opens at 400x600. |
| Find / inspect | `tv ax find "<label>" [role]`, `tv ax dump [depth]`, `tv state` | `tv state` prints the web area, player heading (track title), seek value and the Play/Pause button. |
| Overlap check | `tv ax overlaps "<label>" [role]` | Lists the controls, text and images on top whose frame intersects the element's frame, and exits 1 if there are any. An element counts only when a hit test inside its frame reaches it, so content the player page covers prints as `unseen`. Hit tests are 2px apart, so a strip narrower than 2px can also print as `unseen`; check the PNG when one sits beside the element. |
| Tray left click | `tv ax tray-press` | Toggles the player. Works only when the tray icon is visible (`tv ax tray-frame`). AXPress does not take focus from the player. |
| Real tray click | `tv ax tray-click [hold_ms 0-5000]` | Moves the pointer to the icon and clicks. Use it for anything that depends on focus, such as "a second click hides the player". It refuses (exit 3) when another app's element is under the icon's center, such as a menu bar manager or the frontmost app's menus. |
| Tray right-click menu | `tv ax tray-menu`, `tv ax tray-menu-press "<item>"` | Items: `Open TuneBar`, `Reload YouTube Music`, `Launch at Login`, `Picture in Picture`, `Quit TuneBar`. |

Stable handles are YouTube Music's ARIA labels and the native menu titles above. Do
not use coordinates. Playlist names on the home page change daily. Pick one from
`tv ax dump | grep 'AXButton title="Play '` rather than hard-coding it.

Window visibility is the AX window list: `tv ax windows` prints
`window title="TuneBar" frame=...` while the player is shown and nothing while it is
hidden. AX cannot see into a hidden window, so run `tv show` before pressing page
controls and before every read. `tv state` prints `WINDOW HIDDEN ...` instead of page
data when it is hidden. Pressing some page controls (`Play <playlist>`, `Sign in`)
activates TuneBar Verify. When the user's own app takes focus back, the player
auto-hides by design. Expect this mid-journey and re-run `tv show` (it never steals
focus). Proven loop: `tv remote <cmd>; sleep 2; tv show; tv state`.

## Evidence

```sh
tv evidence <step-name> "what was just done"
```

This writes `.verify-artifacts/tunebar/<run-id>/<step-name>.txt` with the time, commit,
PID, window list, URL, state summary and full AX tree. When Screen Recording is granted,
it also writes `<step-name>.png`, a capture of the player window alone
(`screencapture -l <window id>`), so dialogs or windows stacked above it never leak in.
`.verify-artifacts/` is gitignored and survives `tv stop`.

Proof standards:

- Exercise the real user path: native launch, `--remote`, AX presses on the page's own
  controls, the tray. Never call `window.__MUSIC_BRIDGE__` or Rust internals directly.
- Capture before and after. Run `tv evidence` before the action and again after it,
  so the proof shows the transition (for example `Pause` → `Play`).
- Prove state with a second observable, not just one label. Playback proof is the
  Play/Pause button plus `Seek slider` value/elapsed time advancing (playing) or
  frozen across ≥2 s (paused). Track change is the `AXHeading` title changing.
- Check side effects where they exist: the single-instance socket, the autostart
  plist (`~/Library/LaunchAgents/TuneBar Verify.plist`) for Launch at Login, the
  process exiting for Quit, and `pgrep` showing no second process after `tv show`.
- Not observable here: macOS Now Playing metadata/state (`update_track_info` /
  `update_playback_state`). MediaRemote is closed to unentitled processes, and the
  Control Center widget would also show the user's own player. Report these as
  unverified, never as passed. Hardware media keys likewise go to whichever app owns
  Now Playing, so they cannot be targeted at the verify instance.

## Cleanup

```sh
tv stop          # SIGTERM (then SIGKILL) only the PID this tool started; removes $TMPDIR/tunebar-verify
tv reset-data    # optional: delete verify-only WebKit/cookie/prefs data
```

`tv stop` never kills by process name and never touches the installed TuneBar. It
removes the verify socket only when no verify process remains, and prints
`evidence kept: <dir>`. If a drive toggled **Launch at Login** on, toggle it off again
before stopping, so `~/Library/LaunchAgents/TuneBar Verify.plist` does not outlive the
run. Run `tv stop` after every failed attempt too.

## Helpers

- `scripts/tunebar-verify`: the entry point above (bash, executable).
- `scripts/ax.swift`: the AX driver. `tunebar-verify` compiles it on demand to
  `src-tauri/target/verify-tunebar/ax` and always passes the verify PID. Run it via
  `tv ax <sub> ...`, not directly.
- `scripts/verify.conf.json`: the Tauri config overlay that isolates the build.

## Feature map

`features/README.md` indexes the user-facing features, one recipe each. A proof that
drives one convenient entry point is incomplete when the map lists others. Keep the map
current with `/pstack:maintain-verification-skill`.

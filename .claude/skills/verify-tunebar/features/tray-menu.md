# Tray menu

TuneBar lives in the menu bar. A left click on its icon shows or hides the player next to the icon. A right click opens a menu to open the player, reload YouTube Music, toggle Launch at Login, start Picture in Picture, or quit.

## Sub-features

- `tray-toggle` shows and hides the player with left clicks, positioned below the icon.
- `tray-open` opens the player from `Open TuneBar`.
- `tray-reload` navigates the player back to YouTube Music from `Reload YouTube Music`, keeping login data.
- `tray-login` toggles `Launch at Login`, with its check mark matching the LaunchAgent.
- `tray-pip` starts Picture in Picture for the playing video from `Picture in Picture`.
- `tray-quit` exits the app from `Quit TuneBar`.

## How to get to it (user POV)

- Left-click the TuneBar icon in the menu bar.
- Right-click the icon and choose an item.

## Driving it with tunebar-verify

Preconditions:

- Baseline launch is ready.
- `tv ax tray-frame` prints `visible_in_menu_bar=true`. If it prints `false`, every step below fails with the helper's `tray icon is not visible in the menu bar` error. Report that and stop.

- **Toggle.** Left-click twice. Run `tv ax tray-press`, then `tv ax windows`. The window is shown, and its frame's x center is near the tray icon's x center from `tv ax tray-frame`. Run `tv ax tray-press` again. `tv ax windows` prints nothing. Capture `tv evidence tray-toggle` after each.
- **Menu contents.** Open the menu. Run `tv ax tray-menu`. It lists `Open TuneBar`, `Reload YouTube Music`, `Launch at Login`, `Picture in Picture`, a separator, and `Quit TuneBar`, then closes the menu. Save the output alongside the evidence.
- **Open.** Hide the window, then run `tv ax tray-menu-press "Open TuneBar"`. The `TuneBar` window is listed. Capture `tv evidence tray-open`.
- **Reload.** Navigate away first (`tv ax press "Sign in" AXLink`, so the web area becomes `YouTube` with heading `Sign in`), then run `tv ax tray-menu-press "Reload YouTube Music"`. Within 10 s, `tv state` shows `AXWebArea desc="YouTube Music"`. Capture `tv evidence tray-reload`.
- **Launch at Login.** Run `tv ax tray-menu-press "Launch at Login"`. `tv ax tray-menu` shows `Launch at Login` with `checked=true`, and `~/Library/LaunchAgents/TuneBar Verify.plist` exists with `--background` in `ProgramArguments`. Press it again. `checked=false` and the plist is gone. Capture `tv evidence tray-login` and the `plutil -p` output.
- **Picture in Picture.** With a track playing (see in-player-playback), run `tv ax tray-menu-press "Picture in Picture"`. A second AX window, the PiP panel, appears in `tv ax windows` or in the WebKit PiP process. Capture `tv evidence tray-pip`.
- **Quit.** Run `tv ax tray-menu-press "Quit TuneBar"`. Within 2 s, `tv doctor` says no instance is running and `/tmp/com_yshrkume_tunebar_verify_si.sock` is gone (a clean exit removes it). Then run `tv stop` to clear state.

## Gotchas

- On this Mac (macOS 27, verified 2026-12-19), the verify build's tray icon reported frame `-1,944 36x24` (off-screen) while the installed TuneBar's icon was visible. AXPress on the hidden item returned success but did nothing. The likely fix is to allow `TuneBar Verify` under System Settings > Menu Bar. That is the user's setting, so ask them instead of changing it.
- `tray-press` returning `pressed tray icon` is not proof. Always confirm with `tv ax windows`.
- Opening the right-click menu posts a real right click at the icon's position. The helper refuses to click unless the icon is inside the menu bar strip, so a hidden icon cannot misdirect the click.
- `Launch at Login` writes a real LaunchAgent for the verify bundle. Always toggle it back off before `tv stop`.
- `Picture in Picture` does nothing without a playing video. Start playback first.

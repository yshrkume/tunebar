# Launch and reopen

Opening TuneBar shows the YouTube Music player window even before anyone clicks the tray icon. Launching it again, or reopening it from Finder, brings the same window back without starting a second app. A login-item launch stays hidden. The window hides itself when the user switches to another app.

## Sub-features

- `launch-cold` shows the player on a normal launch.
- `launch-background` keeps the player hidden when launched with `--background` (Launch at Login path).
- `launch-second` shows the existing player when the app is launched again, and no second process remains.
- `launch-reopen` shows the player on a Finder/Dock reopen of the running app.
- `launch-autohide` hides the player after it had focus and another app takes focus.

## How to get to it (user POV)

- Double-click the app in Finder or run its binary.
- Log in with Launch at Login enabled (the app starts with `--background`).
- Launch the app again while it is running (Finder, Spotlight, Raycast, or the binary).
- Click away to another app while the player is focused.

## Driving it with tunebar-verify

Preconditions:

- No verify instance is running (`tv doctor` says `instance: none started by this tool`).
- The bundle is fresh (`tv doctor` reports no stale sources).

- **Cold launch.** Start the app. Run `tv launch --fresh`. It prints `READY (player window shows YouTube Music)`. `tv ax windows` prints `window title="TuneBar" frame=... 400x600`. Capture `tv evidence launch-cold "cold launch"`.
- **Background launch.** Stop, then start as a login item. Run `tv stop` and `tv launch --background`. It prints `READY (background, no window)`. `tv ax windows` prints nothing, and `ls /tmp/com_yshrkume_tunebar_verify_si.sock` exists. Capture `tv evidence launch-background "--background launch"`.
- **Second launch.** Launch again. Run `tv show`. It exits 0 within a second. `tv ax windows` now prints the `TuneBar` window, and `pgrep -fl 'TuneBar Verify.app/Contents/MacOS/tunebar'` lists exactly one PID, the one in `tv doctor`. After about 5 s, `tv state` shows `AXWebArea desc="YouTube Music"`. Capture `tv evidence launch-second "second launch"`.
- **Finder reopen.** Hide the window first by letting another app take focus (see autohide), then reopen. Run `tv reopen` and, within 1 s, `tv ax windows`. The `TuneBar` window is listed and `lsappinfo info -only name $(lsappinfo front)` names `TuneBar Verify`. Capture `tv evidence launch-reopen "open bundle (Reopen)"` immediately.
- **Autohide.** Right after `tv reopen`, wait for the user's previous app to take focus back, then poll `tv ax windows` every 0.25 s. Once `lsappinfo front` no longer names `TuneBar Verify`, the window list goes empty. Capture `tv evidence launch-autohide "focus moved away"`.
- **Proof.** The evidence files under `.verify-artifacts/tunebar/<run>/launch-*.txt` show the window list for each step, and the shell output shows one PID and the socket.

## Gotchas

- `tv reopen` activates the app and steals focus from the user. Run it once per proof, not in a loop.
- Autohide needs the window to have had focus first. A window shown by `tv launch` or `tv show` is unfocused and stays visible indefinitely. Only the `tv reopen` path exercises autohide.
- If nothing takes focus back after `tv reopen` (an idle desktop), autohide never triggers. That is correct behavior, not a failure. Report it as not exercised.
- `--background` then `tv remote play` creates the window hidden. Remote commands never show the window.
- A SIGTERM'd instance leaves the socket behind. The next launch clears it, and `tv stop` removes it.

# Remote commands

External tools such as Raycast control playback by running `tunebar --remote <command>`. The running TuneBar plays, pauses, toggles, or skips tracks, and the invoking process exits right away without opening a second app.

## Sub-features

- `remote-pause` pauses the current track.
- `remote-play` resumes the current track.
- `remote-toggle` flips between playing and paused.
- `remote-next` skips to the next track in the queue.
- `remote-previous` goes back (restarts the track, or the previous track near its start).
- `remote-idle` accepts a command while no track is loaded, without crashing or opening a window.
- `remote-media-keys` routes hardware media keys to the same commands (not targetable here).

## How to get to it (user POV)

- Run `/Applications/TuneBar.app/Contents/MacOS/tunebar --remote <toggle|play|pause|next|previous>` from a terminal or a Raycast script command.
- Press the keyboard's media keys while TuneBar owns macOS Now Playing.

## Driving it with tunebar-verify

Preconditions:

- Baseline launch is ready and the player window is shown (`tv show`).
- A track is playing. Start one with `tv ax press "<Play playlist>" AXButton`, using a name from `tv ax dump | grep 'AXButton title="Play '`. After 3 s, `tv state` shows a track `AXHeading` and `AXButton title="Pause"`.

- **Before.** Capture the playing state. Run `tv evidence remote-before "playing"`. The state lists `Pause` and a `Seek slider` value.
- **Pause.** Send pause. Run `tv remote pause` and expect exit code 0. After 1 s, `tv state` shows `AXButton title="Play"`. Two `tv state` calls 2 s apart show the same `Seek slider` value. Capture `tv evidence remote-pause "--remote pause"`.
- **Play.** Send play. Run `tv remote play`. After 2 s, `tv state` shows `Pause` and a `Seek slider` value higher than before. Capture `tv evidence remote-play "--remote play"`.
- **Toggle.** Send toggle twice. Run `tv remote toggle`. The button becomes `Play`. Run `tv remote toggle` again. The button becomes `Pause`. Capture after each with `tv evidence remote-toggle-1` and `tv evidence remote-toggle-2`.
- **Next.** Note the `AXHeading` title, then skip. Run `tv remote next`. After 3 s, the `AXHeading` title differs and the `Seek slider` value is near 0. Capture `tv evidence remote-next "--remote next"`.
- **Previous.** Send previous. Run `tv remote previous`. After 3 s, the `Seek slider` value is near 0 (restart) or the heading returns to the earlier track. Capture `tv evidence remote-previous "--remote previous"`.
- **Idle.** Relaunch with nothing loaded. Run `tv stop`, `tv launch`, and `tv remote play`. Exit code is 0, the process stays alive in `tv doctor`, no track starts (`tv state` shows no `Pause` button), and `pgrep -fl 'TuneBar Verify.app/Contents/MacOS/tunebar'` lists one PID. Capture `tv evidence remote-idle "--remote play with no track"`.
- **Proof.** Finish with `tv remote pause`. The `remote-*.txt` files show the button and seek value at each step.

## Gotchas

- `next` while paused starts playing the next track (YouTube Music autoplays). Pause again before stopping.
- Remote commands do not show the window. Run `tv show` before reading AX state if the window was hidden.
- `--remote` with an unknown command (for example `--remote stop`) is not a remote command: the second process shows the player instead. Do not count it as a pass for any `remote-*` ID.
- `remote-media-keys` and the Now Playing metadata it feeds cannot be targeted at the verify instance or read back. Report them as unverified.
- A player bar that shows `Pause` immediately after `play` can still be buffering. Use the advancing `Seek slider` value, not the label alone.
- Open question (2026-12-19, seen once, not reproduced): `pause` → `play` → `pause` was sent while the player had auto-hidden after `Play <playlist>` activated it. After `tv show`, the track was playing with the seek advancing, although `pause` was the last command. The same sequence with the window visible paused correctly, and so did play/pause on an unfocused visible window. If it reproduces, it is a candidate bug in delivering commands to a hidden player. Capture `tv evidence` right after `tv show` and report it rather than retrying.
- Proven on 2026-12-19: `--remote play`, `pause` and `next` against a visible, unfocused player. `toggle`, `previous` and the idle case are mapped but have not been run yet.

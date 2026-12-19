# TuneBar verification map

This directory is the maintained source for verifying TuneBar's user-facing behavior. Read the index before driving the app, then use the matching feature file as the recipe. `tv` below means `.claude/skills/verify-tunebar/scripts/tunebar-verify`, run from the repo root.

## Baseline preconditions

- `tv build` has produced `src-tauri/target/debug/bundle/macos/TuneBar Verify.app` from the current checkout, and `tv doctor` reports no stale sources.
- `tv launch --fresh` printed `READY (player window shows YouTube Music)`. The page is signed out and the home feed lists `Play <playlist>` buttons.
- `tv doctor` ends with `DOCTOR OK` and shows `accessibility=true`.
- The installed `/Applications/TuneBar.app` is never driven, stopped or reconfigured. `tv doctor` lists it as `untouched`.
- Never drive a `TuneBar Verify` process that this run's `tv launch` did not start.

## Driving conventions

- Start every recipe from the baseline unless its preconditions say otherwise.
- Use YouTube Music's ARIA labels and the native tray menu titles through `tv ax press` / `tv ax find`. Never use coordinates, global keystrokes or synthetic media keys.
- Run `tv show` before touching page controls. AX cannot see into a hidden window.
- Home-feed playlist names change daily. Choose one from `tv ax dump | grep 'AXButton title="Play '`.
- Pause playback (`tv remote pause`) when a proof is captured. Audio plays on the user's speakers.
- Restore anything a recipe changed in persistent state (Launch at Login, sign-in) unless the run is about to `tv reset-data`.

## Proof and skip reporting

- Capture the action and the resulting state with `tv evidence <feature-id>-<step> "<action>"` before and after each action.
- Playback proof pairs the Play/Pause button with the `Seek slider` value moving or frozen over at least 2 s.
- Native side effects (socket, LaunchAgent plist, process exit, no second process) are checked with the shell and quoted in the report.
- Record the feature ID and entry point used with every artifact.
- Report an unreachable path with the attempted command, its output, and the unmet precondition. Do not report it as verified through a different entry point.
- macOS Now Playing metadata and hardware media keys cannot be observed or targeted here. Always list them as unverified.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with tunebar-verify` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Launch and reopen](./launch-and-reopen.md) covers cold launch, background launch, second launch, Finder reopen, and auto-hide on focus loss.
- [Remote commands](./remote-commands.md) covers `--remote toggle|play|pause|next|previous` against a playing and an idle player.
- [In-player playback](./in-player-playback.md) covers starting a playlist from the page and the player's own Pause/Play/Next/Previous controls.
- [Tray menu](./tray-menu.md) covers the tray left-click toggle and every right-click menu item.
- [Sign-in and navigation](./sign-in-navigation.md) covers Google sign-in staying inside the player blocked off-site navigation, and new-window links opening in the browser.
- [Way back home](./navigation-home.md) covers the `⌂ Home` button on the player page, `⇧⌘H` / `⌘[` / `⌘]`, and the browser hand-off for new-window links.

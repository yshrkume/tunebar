# TuneBar bench

Measures a release build of TuneBar the way a user runs it: launched through
LaunchServices, driven through the macOS Accessibility tree, with CPU and memory
summed over the app and the WebKit helper processes macOS attributes to it.

## Build

```sh
CI=true npm run tauri build -- --bundles app,dmg --config scripts/bench/bench.conf.json
```

`bench.conf.json` renames the build to `TuneBar Bench` (`com.yshrkume.tunebar.bench`).
It gets its own single-instance socket and WebKit data store, so it never talks
to the installed TuneBar or to a `TuneBar Verify` instance from the
verify-tunebar skill. `CI=true` stops the dmg script from driving Finder.

To compare builds, copy each `TuneBar Bench.app` somewhere stable first, since
every build overwrites `src-tauri/target/release/bundle`.

## Run

```sh
scripts/bench/tunebar-bench compare <launches> <steady_secs> <rounds> <appA> <appB> [appC...]
```

`compare` interleaves every measurement across the builds (A, B, C, A, B, C, ...)
so other load on the machine hits every side alike, writes the raw log to
`src-tauri/target/bench/compare-*.log`, and prints a median (min-max) table.
`python3 scripts/bench/summarize.py <log>` reprints the table from a log. The
single commands are `size`, `launch`, `show`, `steady` and `stop`;
`tunebar-bench` with no arguments lists them.

| Metric | What is timed or sampled |
| --- | --- |
| `launch window_ms` / `ready_ms` | `open -g -n` until the first AX window, then until the page shows an `AXWebArea` "YouTube Music" with a `Home` or `Sign in` link (warm data store) |
| `show_ms` | app hidden (AXHidden), then a second launch with no arguments until the AX window list is non-empty. Includes spawning the second process |
| `<state> cpu_pct` | CPU time of the app plus its WebKit helpers over the sample, as % of one core |
| `<state> wakeups_per_s` | idle plus interrupt wakeups over the same processes |
| `<state> footprint_mib` | summed physical footprint at the end of the sample |

States: `paused_visible`, `paused_hidden`, `playing_visible`, `playing_hidden`.
Playback starts from the first `Play <playlist>` button on the signed-out home
page. The sample starts only once the seek slider is past 0 s, and the log
records the seek position before and after. Pressing a page control can activate
the app, and the player hides when focus returns to another app, so each sample
checks the window state at both ends and is labelled `_INVALID` when it changed.
A sample is also `_INVALID` when one of the processes exited during it, because
that process's counters drop out of the total.
A launch that times out prints what the page showed instead.

## Silent playback

The 400px player has no volume control, and global keys or system volume would
reach the user's own player. Before the first `steady` run, preset the bench
data store to muted while no bench instance runs:

```sh
python3 -I - <<'EOF'
import glob, json, os, sqlite3, time
db = glob.glob(os.path.expanduser(
    "~/Library/WebKit/com.yshrkume.tunebar.bench/WebsiteData/Default/*/*/LocalStorage/localstorage.sqlite3"))[0]
now = int(time.time() * 1000)
value = json.dumps({"data": json.dumps({"volume": 0, "muted": True}),
                    "expiration": now + 365 * 86400 * 1000, "creation": now}, separators=(",", ":"))
with sqlite3.connect(db) as c:
    c.execute("insert into ItemTable(key, value) values(?, ?)", ("yt-player-volume", value.encode("utf-16-le")))
EOF
```

The data store exists after the first `launch`.

## Limits

- The tray click is not timed. The probe can only press the tray icon while it
  is inside the visible menu bar, and on a crowded menu bar it is not. `show_ms`
  times the same `show_popover` path through a second launch instead.
- Page readiness depends on the network. Compare builds with `compare`, not against
  numbers from another day.
- Now Playing metadata and media keys are not observable from here; see the
  verify-tunebar skill.

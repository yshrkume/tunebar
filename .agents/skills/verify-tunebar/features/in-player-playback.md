# In-player playback

Inside the popover, the user browses YouTube Music, starts a playlist, and controls playback with the page's own buttons. The ad blocker keeps the player usable.

## Sub-features

- `play-start` starts a playlist from a home-feed `Play <playlist>` button.
- `play-pause` pauses and resumes with the player's `Pause` / `Play` button.
- `play-next` and `play-previous` move through the queue with the player's `Next` / `Previous` buttons.
- `play-search` opens search from `Initiate search` and returns with `Back`.

## How to get to it (user POV)

- Open the player (launch, tray click, or second launch) and choose a playlist's play button on the home feed.
- Use the transport buttons on the now-playing screen.
- Choose the search icon at the top of the page.

## Driving it with tunebar-verify

Preconditions:

- Baseline launch is ready and the window is shown (`tv show`).
- `tv ax dump | grep 'AXButton title="Play '` lists at least one playlist. Call it `<P>`.

- **Start.** Choose the playlist. Run `tv evidence play-before "home feed"`, then `tv ax press "Play <P>" AXButton`. After 3 s, `tv state` shows a track `AXHeading`, `AXButton title="Pause"`, and a `Seek slider` value that grows across two calls 2 s apart. Capture `tv evidence play-start "pressed Play <P>"`.
- **Pause.** Choose Pause. Run `tv ax press Pause AXButton`. `tv state` shows `AXButton title="Play"` with a frozen `Seek slider`. Capture `tv evidence play-pause`.
- **Resume.** Choose Play. Run `tv ax press Play AXButton`. `Pause` returns and the seek value advances. Capture `tv evidence play-resume`.
- **Next.** Choose Next. Run `tv ax press Next AXButton`. After 3 s, the `AXHeading` title changes. Capture `tv evidence play-next`.
- **Previous.** Choose Previous. Run `tv ax press Previous AXButton`. After 3 s, the seek value is near 0 or the previous title returns. Capture `tv evidence play-previous`.
- **Search.** Run `tv ax press "Initiate search" AXButton`. `tv ax find "Back" AXButton` succeeds and the dump shows `Search songs, albums, artists, podcasts`. Run `tv ax press Back AXButton`. The home feed's `Play <...>` buttons return. Capture `tv evidence play-search`.
- **Proof.** End with `tv remote pause`. The `play-*.txt` files show each transition.

## Gotchas

- The home feed also has carousel `Previous` / `Next` buttons. On the now-playing screen the player-bar ones come first, but on the home feed `tv ax press Next AXButton` scrolls a carousel. Confirm with `tv state` that a track `AXHeading` with a `Seek slider` is present before using them.
- Pressing `Play <P>` can activate TuneBar Verify. When the user's app takes focus back, the player auto-hides and `tv state` prints `WINDOW HIDDEN`. Run `tv show` and read again. Playback continues while hidden.
- The 400 px-wide layout has no volume or mute control on the now-playing screen. You cannot silence playback without pausing.
- Playlist names and order change daily. Never hard-code `<P>` in a report without the dump that listed it.
- Signed-out playback may show ads. The ad blocker should skip video ads. If a run stalls on an ad, report the ad and the stuck `Seek slider` instead of retrying until it passes.

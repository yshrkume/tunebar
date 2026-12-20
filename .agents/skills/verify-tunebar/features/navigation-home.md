# Way back home

At the player's 400px width, YouTube Music's full player page and its tabs sheet (Up next, Lyrics, Comments, Related) cover the header and its Home link, and Google sign-in has no link back at all. From every page the user reaches YouTube Music's home page (`https://music.youtube.com/`) in one action: the `⌂` button TuneBar shows over the player page, YouTube Music's own Home link everywhere else, or the native shortcuts. On the Music page, going home keeps playback going.

## Sub-features

- `home-button` shows `⌂` (`Back to Home`) while the full player page or its tabs sheet is open, without covering any of YouTube Music's controls or text, and returns home without stopping playback.
- `home-key` returns home with `⇧⌘H` from any page, Google sign-in included.
- `home-history` goes back and forward with `⌘[` and `⌘]`.
- `home-new-window` sends links that ask for a new window (sign-in's Privacy Policy, the video's channel watermark) to the default browser instead of dropping them.

## How to get to it (user POV)

- Play any song or playlist. The player page opens. Choose `⌂` next to the collapse chevron (top left, or top right in right-to-left languages), or open the Lyrics or Related tab and choose `⌂` between the mini player and the tabs.
- With the player in front, press `⇧⌘H`, `⌘[` or `⌘]`.
- Choose `Sign in`, then press `⇧⌘H` or `⌘[`.
- Choose a link marked "opens in a new window".

## Driving it with tunebar-verify

Preconditions:

- Baseline launch with `--fresh`, window shown (`tv show`), `tv ax url` prints `https://music.youtube.com/`.

- **Player page.** Run `tv ax press "Initiate search" AXButton`, `tv ax set "" AXComboBox "yoasobi idol"`, `tv ax key return`, then `tv ax press "アイドル - Idol" AXLink`. After 5 s, `tv ax url` is a `/watch?v=` URL, `tv ax find Home AXLink` fails, and `tv ax find "Back to Home" AXButton` succeeds. `tv ax overlaps "Back to Home" AXButton` prints `no overlaps`. Capture `tv evidence home-watch`. Run `tv ax press "Back to Home" AXButton`. `tv ax url` prints `https://music.youtube.com/`, and two `Seek slider` reads 2 s apart still advance (playback continued). Capture `tv evidence home-button`.
- **Toggle row.** YouTube Music centers a Song/Video toggle in the player page's top row, and Home must stay clear of it. Signed out, only podcasts show it (as Audio/Video). Search `rebuild.fm podcast episode`, run `tv ax press "<episode title>" AXLink`, then `tv ax press "Play <episode title> - Rebuild Podcast" AXButton`. If `Minimize player page` is missing, run `tv ax press "Player bar" AXToolbar`. `tv ax find Audio AXCheckBox` succeeds, and `tv ax overlaps "Back to Home" AXButton` prints `no overlaps`. Capture `tv evidence home-toggle`.
- **Long toggle labels.** The toggle widens with its translated labels, and Home narrows to stay clear of it (down to 24px). Set the verify app's language, relaunch, and repeat **Toggle row**: `tv stop`, `tv reset-data`, `defaults write com.yshrkume.tunebar.verify AppleLanguages '(sl)'`, `tv launch` (it reports not ready, because the page has no English `Home` or `Sign in` label; continue anyway). Labels are translated: `Iskanje` for search and `Predvajaj <episode> - Rebuild Podcast` for play in Slovenian. Expect `Zvok`/`Videoposnetek` and `no overlaps`. Also run `lt` (Garsas) and `he` (right-to-left: Home sits left of the chevron at the top right). Afterwards, run `tv stop`, `defaults delete com.yshrkume.tunebar.verify AppleLanguages` and `tv reset-data`.
- **Tabs sheet.** From the player page, run `tv ax press Lyrics AXRadioButton` (also `Related`). `Minimize player page` is gone, and `Back to Home` is present. `tv ax overlaps "Back to Home" AXButton` prints `no overlaps`. Pressing it lands on the home URL.
- **Sheet left open.** With the Related tab open, run `tv ax key cmd+shift+h`, then search for and open another track (for example `yoasobi yoru ni kakeru`, `tv ax press "夜に駆ける" AXLink`). The sheet shows again with no `Minimize player page`, even though YouTube Music reports the full player page. `tv ax overlaps "Back to Home" AXButton` prints `no overlaps`. Before the fix, Home sat on the mini player's title here.
- **Shortcut.** From the player page or the open search box, run `tv ax key cmd+shift+h`. `tv ax url` prints the home URL.
- **Sign-in.** Run `tv ax press "Sign in" AXLink` and wait 5 s. `tv ax url` is on `accounts.google.com`. Run `tv ax key cmd+shift+h` (or `tv ax key 'cmd+['`). After 3 s, `tv ax url` prints the home URL and `tv ax find "Sign in" AXLink` succeeds.
- **New window.** On sign-in, run `tv ax press "Privacy Policy (external, opens in a new window)" AXLink`. The player stays on sign-in, and the default browser shows the policy (`lsappinfo info -only name $(lsappinfo front)` names the browser). This opens a tab in the user's browser, so run it only when the change touches new-window handling.
- **Width.** Not a user path. `tv ax resize <w> 600` shows that YouTube Music keeps its header on the player page from about 630px and hides it at 615px and below. At 615px the overlap checks above still pass. From 630px, the sheet moves the Audio/Video toggle into the band Home uses on the sheet.

## Gotchas

- `tv ax key` reaches the page even while `tv ax windows` reports `focused=false`. Prove it with a positive control (`tv ax set` focus on the search box, then `tv ax key h` adds an `h`) before reading a shortcut as broken.
- Pressing page controls and sign-in fields activates the verify app, and another app taking focus auto-hides the player. Check `tv ax windows` before every AX read and run `tv show` again.
- `Back to Home` is TuneBar's control. YouTube Music's own logo is `Home` (AXLink). Don't mix them up when deciding which one was reachable.
- Going home from Google sign-in loads the page again, so nothing is playing afterward. Only Music-page navigation keeps playback.
- Signed out, YouTube Music hides the Song/Video toggle on songs and music videos (no `has-av-switcher` on `ytmusic-player-page`) and disables the podcast Audio/Video toggle (`toggle-disabled`), so pressing it does not switch. `tv ax overlaps` checks only that Home's frame stays off the toggle, not that a click reaches the toggle or switches it. Both need a signed-in verify app.
- `tv ax overlaps` only sees what has an AX frame. Check the PNG when Home moves into a new spot.

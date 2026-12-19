# Sign-in and navigation

The player is locked to YouTube Music and the Google pages it needs. Signing in opens Google's sign-in page inside the player, and the login persists across relaunches. Links to other sites go nowhere inside the player. Links that ask for a new window open in the default browser.

## Sub-features

- `nav-signin` opens Google sign-in inside the player from the page's `Sign in` link.
- `nav-persist` keeps a completed sign-in across a relaunch (verify data store only).
- `nav-blocked` refuses non-Google/YouTube destinations inside the player. The player stays on its current page.
- `nav-new-window` hands https links that ask for a new window to the default browser. The player stays on its current page.

## How to get to it (user POV)

- Choose `Sign in` at the top right of YouTube Music.
- Choose any link that leads off YouTube/Google, or one that opens a new window.

## Driving it with tunebar-verify

Preconditions:

- Baseline launch with `--fresh`, window shown (`tv show`). `tv ax find "Sign in" AXLink` succeeds.

- **Sign in.** Choose `Sign in`. Run `tv evidence nav-before "signed-out home"`, then `tv ax press "Sign in" AXLink`. After 5 s, `tv ax dump 8` shows `AXWebArea desc="YouTube"` with `AXHeading title="Sign in"`. `tv ax windows` still lists only the `TuneBar` window, and no other app came to the front with a Google page (`lsappinfo info -only name $(lsappinfo front)` names `TuneBar Verify`). Capture `tv evidence nav-signin "pressed Sign in"`.
- **Return.** Leave sign-in without credentials. Run `tv stop` and `tv launch`. It reaches `READY` on the YouTube Music page and still shows `Sign in` (no session was created). Capture `tv evidence nav-return`.
- **Persist.** Only with the user's own account, entered by the user. Sign in in the verify window, then run `tv stop` and `tv launch` without `--fresh`. `tv ax find "Sign in" AXLink` fails and an account avatar button is present. Capture `tv evidence nav-persist`. Never type credentials from the agent.
- **Blocked.** No stable in-page link leaves Google/YouTube on the signed-out home page. When a change touches navigation rules, find an external link in the dump (for example under `Settings` or the page footer), press it, and check that `tv state` still shows the same web area and that `lsappinfo front` did not switch to a browser. Report `nav-blocked` as unverified when no such link exists, and rely on the Rust `navigation_requires_https_and_real_google_domain_boundaries` test for the rule table.
- **New window.** On the sign-in page, run `tv ax press "Privacy Policy (external, opens in a new window)" AXLink`. `tv ax url` still shows sign-in, and the default browser opens the policy. The Rust `new_windows_open_only_https_pages_in_the_browser` test covers which URLs are handed over.

## Gotchas

- Pressing `Sign in` focuses a text field, which activates `TuneBar Verify` and takes focus from the user's app. The window then auto-hides when the user clicks elsewhere. Run `tv show` before reading AX again.
- Google sign-in has no in-page link back. Use `tv ax key cmd+shift+h` or `tv ax key 'cmd+['` (see [Way back home](./navigation-home.md)).
- Sign-in uses the verify data store only. `--fresh` and `tv reset-data` erase it. The installed app's login is never touched.
- The agent must not enter, request, or store Google credentials. `nav-persist` needs the user at the keyboard.

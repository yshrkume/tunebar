# AGENTS.md

- Target only the current macOS. Backward compatibility is not required.
- Run `npm run check` before handing back a change.
- Prove user-facing behavior in the real app with the verify-tunebar skill. Finder reopen (`RunEvent::Reopen`) must show the player, and no unit test reaches it. Never launch with a plain `npm run tauri dev` or a raw build: it shares the installed TuneBar's identifier and drives the user's app.

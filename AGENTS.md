# AGENTS.md

- Target only the current macOS. Backward compatibility is not required.
- Run `npm run check` before handing back a change.
- Prove user-facing behavior in the real app with the verify-tunebar skill. Finder reopen (`RunEvent::Reopen`) must show the player, and no unit test reaches it. Never launch with a plain `npm run tauri dev` or a raw build: it shares the installed TuneBar's identifier and drives the user's app.
- Before publishing images or video, inspect the final files for private details. Use window-only captures. Exclude the macOS menu bar, notifications, other apps, account details and identifying metadata. Verify the published media after upload.
- Before publishing a README change or release, preview both READMEs in a browser at desktop and phone widths. Check alignment, spacing, wrapping, media and links, then confirm the live GitHub rendering.
- When improving UX, look for friction across the full user journey. Verify the changed steps and affected paths.

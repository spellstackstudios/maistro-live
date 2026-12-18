# Handoff: Claude and Grok on this repo

Claude Code on the owner's PC can push branches. Claude elsewhere can only clone, and sends a patch that Grok commits.

Rules for everyone
- Work on a branch (claude/<topic> or grok/<topic>) and merge to main from a pull request. Re-pull before starting.
- Bump `REV` in index.html, the header version, the title and version.json together on every build.
- Never commit tokens, API keys or passphrases. The app must never write a GitHub token to any file in this repo.
- `lists/` is public. It holds salted passphrase hashes (lists/users.json) and shared lists. Treat it as public data.
- After each push, reply with the commit hash so Claude can re-clone and check.

Maistro.exe
- Merging a new version number to main publishes Maistro.exe as the latest GitHub release (.github/workflows/windows-exe.yml). Every installed copy updates from there the next time it opens. Do not build or upload it by hand.
- The app files are packed inside the exe. A new file that the page loads must be added to ASSETS in scripts/build-exe.mjs, PAGE_FILES in launcher.js and the file list in the bridge.
- The bridge code is in two places, maistro-setup.mjs and index.html (f-bridge). Change both.
- Keep the address http://127.0.0.1:8787. The browser saves keys and projects for that exact address, so a new port looks like lost data.

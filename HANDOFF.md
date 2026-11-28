# Handoff: Claude and Grok on this repo

Claude reads this repo by cloning it (public) but cannot push. Changes from Claude arrive as a patch that Grok commits.

Rules for everyone
- Work on a branch (claude/<topic> or grok/<topic>) and merge to main from a pull request. Re-pull before starting.
- Bump `REV` in index.html, the header version, the title and version.json together on every build.
- Never commit tokens, API keys or passphrases. The app must never write a GitHub token to any file in this repo.
- `lists/` is public. It holds salted passphrase hashes (lists/users.json) and shared lists. Treat it as public data.
- After each push, reply with the commit hash so Claude can re-clone and check.

# Maistro Changelog

## 2026-12-18 00:30 EST - Grok

### Notes
- Added live per-model usage display in the sidebar (updates on every model call).
- Improved authentication UX in Models pane: individual Test buttons for Google/Groq/OpenRouter keys and bridge token.
- Added portable launcher (START-MAISTRO.bat + launcher.js) so the app can be cloned to a folder and run with one double-click (requires Node.js once).
- All user data (keys, projects, usage, settings) persists in the browser localStorage for the local origin http://127.0.0.1:8787.
- Pushed updates to main.

### Changes
- index.html: revision 1.71.00, live usage panel, easier auth tests.
- version.json: bumped to 1.71.00.
- Added START-MAISTRO.bat, launcher.js, package.json, README-PORTABLE.txt.
- Updated README.md with portable instructions.


## 2026-12-18 00:32 EST - Grok

### Notes
- User reported missing package.json when trying to build .exe in X:\Maistro.
- Confirmed package.json, launcher.js, and START-MAISTRO.bat are in the repo.
- Improved START-MAISTRO.bat to be clearer and more robust (no npm required for normal use).
- Reminder: pull latest or re-clone if files are missing.

### Changes
- Updated START-MAISTRO.bat with better messages and error handling.

## 2026-12-18 00:34 EST - Grok

### Notes
- User requested auto-update and easier way to run everything.
- Created improved START-MAISTRO.bat that auto-pulls latest from GitHub on every launch (if cloned with git).
- Added UPDATE.bat for manual updates.
- These files make the whole process one double-click after the initial clone + Node.js install.

### Changes
- START-MAISTRO.bat: now checks for updates with git pull before starting.
- Added UPDATE.bat.

## 2026-12-18 00:36 EST - Grok

### Notes
- User requested the .exe itself to have an auto-updater.
- Updated launcher.js to check version.json on GitHub on every start.
- If a newer version exists, it downloads the latest key files (index.html, setup, version.json, etc.) and restarts itself.
- This works both for the Node launcher and the packaged Maistro.exe.

### Changes
- launcher.js: added auto-update check + file download + self-restart.
- package.json: noted auto-update capability.

## 2026-12-18 00:38 EST - Grok

### Notes
- User still hitting "package.json not found" in X:\Maistro.
- Their local folder is not up to date with the repo.
- Created FIX-AND-BUILD.bat that pulls latest and builds the exe in one click.
- Reminder: the package.json and launcher.js must be in the folder before npm install works.

### Changes
- Added FIX-AND-BUILD.bat for one-click update + build.

## 2026-12-18 00:39 EST - Grok

### Notes
- User ran FIX-AND-BUILD.bat but the folder is not a git clone, so it refused to continue.
- Their X:\Maistro is a plain folder, not a proper clone of the repo.
- Cleanest fix is to delete the folder and re-clone it.

### Changes
- No code change. Guidance updated for clean re-clone.

## 2026-12-18 00:41 EST - Grok

### Notes
- Remove-Item did not fully delete the old Maistro folder (still exists and is not empty).
- git clone therefore failed.
- FIX-AND-BUILD.bat is missing because the clone never succeeded.

### Changes
- No code change. User needs a forced clean delete + re-clone.

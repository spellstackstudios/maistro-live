# Maistro Changelog

## 2026-12-18 - Claude (Claude Code, Opus 5.5) - 1.75.00

### Notes
- Models: every AI has a Set up button. It installs the AI's app if it is missing, opens its sign-in and checks that it answers.
- Open a card for the other ways: another app, one OpenRouter sign-in for many AIs, or an API key that connects as soon as you paste it.

### Changes
- Bridge: /ai/setup installs and signs in to an AI app, /ai/openrouter is the OpenRouter sign-in (PKCE).
- index.html: 1.75.00. The setup part of each card in Models (names start with su).
- scripts/test-api.mjs: tests both with pretend apps and a pretend OpenRouter.

## 2026-12-18 05:00 EST - Claude (Claude Code, Opus 5.5) - 1.74.00

### Notes
- Maistro runs in its own window now, not in your browser. There is no black window any more. Close the window to stop Maistro.
- Your keys, projects and settings come over from your browser with one press, the first time you open it. Nothing is removed from the browser.
- The microphone writes down what you say with Whisper on this computer. Words appear after each short pause.
- The Maistro button in Unreal brings the window to the front. Links to websites and sign-in pages still open in your browser.

### Changes
- window/MaistroWindow.cs, scripts/build-window.mjs: new. The window uses WebView2, which is part of Windows 11. If it is missing, Maistro opens in the browser as before.
- launcher.js: starts the window, shows updates and errors in it. Maistro.exe no longer has a console.
- Bridge: /move copies the saved data from the browser, with a code that works once.
- index.html: 1.74.00. WinSpeech, and the question about the browser data.
- scripts/test-window.mjs: new, part of npm test.


## 2026-12-18 03:44 EST - Claude (Claude Code, Opus 5.5) - 1.73.00

### Notes
- New Prompt gen tab: a rough idea, a recording, a video or a text file becomes a clear prompt. Choose Dodaios, Spec Kit, BMad Method, Task Master, Otter, DeepL, or a blend of all. Choose one AI or a blend of all your AIs.
- Maistro has a natural voice (Kokoro) and understands speech (Whisper). Both run on this computer and are downloaded the first time.
- Everything in Maistro can be used by other programs, through a web API and as an MCP server for Claude Code, Codex and Cursor. New API tab under Connect.
- Optional sign-in for Otter and DeepL, or a DeepL key.
- New Library tab: everything you do in Maistro is kept on this computer and can be searched. The AI is told only the few earlier lines that matter, and the same question is not paid for twice.

### Changes
- bridge/maistro-api.mjs, maistro-voice.cjs, maistro-services.mjs: new. npm run pack now packs every script in bridge/.
- Bridge: Claude and Codex can see attached pictures. The API has its own key, which cannot answer permission questions or read keys.
- index.html: 1.73.00. A long request that contains "from scratch" no longer opens the new project wizard.
- bridge/maistro-library.mjs: new. Token counts for every AI call. Level listings and step results are sent to the AI in a shorter form.
- Undo through the API now marks the job as undone too.
- scripts/test-api.mjs and scripts/test-library.mjs: new, part of npm test.


## 2026-12-18 02:33 EST - Claude (Claude Code, Opus 5.5) - 1.72.00

### Notes
- Connecting is now one click. Maistro finds your Unreal projects and the AI apps you are signed in to, adds its plugin, opens the project and connects by itself. No port, token or key to type.
- New Unreal plugin for 5.8 and 5.9. It adds a Maistro menu and toolbar button, and reconnects by itself after a restart.
- Jobs are real. Send builds in your open level, shows each step and a picture, and Undo takes back exactly that job. A request sent before anything is connected is kept and starts by itself.
- Every feature from 1.71 is still here, grouped into Build, Connect, Test, Team and Cost. New people start in Simple view; View switches to Advanced.

### Changes
- unreal-plugin/: new. Releases also carry MaistroUnrealPlugin.zip for adding it by hand.
- bridge/ and unity/: the bridge and the Unity script now have their own source files. maistro-setup.mjs is generated from them with npm run pack.
- Bridge: finds engines, projects and AI apps; makes and opens Unreal projects; runs jobs; falls back to the next AI when one fails or is slow. It refuses calls from other websites.
- index.html: 1.72.00. New Connect page, first-time setup, New Unreal Project, run cards with Undo, Show me and Save level, live sessions that build for real, one key box that works out which service a key is for, phone layout.
- Maistro.exe: one failed request no longer closes the app.
- scripts/test-exe.mjs: also connects a pretend Unreal editor and builds the sample.


## 2026-12-18 00:47 EST - Claude (Claude Code, Opus 5.5) - 1.71.01

### Notes
- Maistro.exe is now one file with everything inside. It needs no Node.js, git or npm.
- It updates itself from the latest GitHub release when opened. The download is checked before it replaces the old file, and any problem starts the version you already have.
- GitHub builds, tests and publishes the exe when a new version number reaches main.

### Changes
- launcher.js: rewritten. The old one used Node's install folder as the app folder, still needed Node.js, never updated the exe itself, and kept serving the first page it copied.
- scripts/build-exe.mjs, scripts/test-exe.mjs, .github/workflows/windows-exe.yml: added. package.json no longer uses pkg, which is discontinued.
- index.html: 1.71.01. Download for Windows button on the sign-in page and in Local setup. Opened from the exe, the page says when an update is out instead of reloading every 20 seconds.
- Bridge (maistro-setup.mjs and index.html): serves the app icons, which were broken when running locally.
- README.md: download link at the top. HANDOFF.md: how releases work.
- Removed START-MAISTRO.bat, UPDATE.bat, FIX-AND-BUILD.bat and README-PORTABLE.txt. The exe replaces them.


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

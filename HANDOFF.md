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
- maistro-setup.mjs is generated. Edit bridge/, unity/ or unreal-plugin/, then run `npm run pack`. `npm run check` fails if you forget.
- Keep the address http://127.0.0.1:8787. Keys and projects are saved for that exact address, so a new port looks like lost data.

The window (1.74)
- window/MaistroWindow.cs is a small C# program that shows the page with WebView2. scripts/build-window.mjs compiles it with the csc.exe that is part of Windows (C# 5 only), and it is packed inside Maistro.exe. launcher.js starts it with --pipe and sends it lines (say, go, fail). Closing the window ends Maistro.exe, and the other way round.
- Maistro.exe has no console. Start every program with windowsHide, or a black window flashes. Anything the person must know goes to the window with tell().
- There is no speech service in WebView2. WinSpeech in index.html has the same shape as the browser's SpeechRecognition and uses Whisper. Use WINDOWED in the page for what differs from a browser.
- Links to other websites open in the person's browser. For a link that is only known later, use chrome.webview.postMessage('open ' + url).
- The page's storage is in %LOCALAPPDATA%\Maistro\window-data. Never delete or rename that folder: the keys and projects are in it. The file from-browser next to it means the page still offers to copy them from the browser (/move).
- MAISTRO_WINDOW_ARGS adds browser arguments, for example --remote-debugging-port, as scripts/test-window.mjs does.

How it connects
- The bridge (bridge/maistro-bridge.mjs) writes its port, token and exe path to %LOCALAPPDATA%\Maistro\link.json. The Unreal plugin reads that file and calls the bridge (long poll on /editor/poll), so nobody types a port or a token and no port is opened in Unreal.
- The plugin is Python only, so it needs no compiling and works on every Unreal 5 version with Python. Tools are in maistro_tools.py, the connection is in maistro_link.py.
- Every tool that changes the level is one undo step with a number. Undo goes back to the number from before the job, never "the last N steps". Anything that creates an asset must run before the undo step starts (see `_colors`), or Undo breaks that asset for later jobs.
- A tool that only partly works must return `problems`. The bridge then reports it and the AI fixes the rest. Never report success for something that did not happen.
- AI apps run in an empty folder with their own tools switched off. They only answer with JSON steps, and the bridge carries them out. Deleting things and running code ask the person first.
- If an AI takes over 100 seconds the next one starts next to it. A paid key is never started for that reason.
- After a plugin change, test in a real editor and look at the picture. Build, undo, then build again in a new project.

API, voice and services (1.73)
- bridge/maistro-api.mjs is /api and /mcp. Actions live in two places: `own` in maistro-bridge.mjs (work without the page) and `can(...)` in index.html (run in the open page, which asks the bridge for work on /page/poll). A new feature should get a `can(...)` line. New buttons and fields are already reachable through controls, press and fill.
- Two keys: the page token opens everything, the API key (mk_...) opens only /api and /mcp. Anything only the person may do needs `data-own` on the element, or its name in `OWN` for a setting. Put it on every question that asks for permission and every address that keys are sent to.
- bridge/maistro-voice.cjs downloads Kokoro and Whisper from fixed versions and checks each SHA-256. It runs in a second process (Maistro.exe --voice). Use the q4 voice model: fp16 and q4f16 give silence for some sentences, q8 is about four times slower.
- phonemizer.js contains eSpeak NG (GPL 3). It is downloaded to the person's computer. Do not add it to this repo or to the exe.
- bridge/maistro-services.mjs is the sign-in for Otter and DeepL. Their tools are found by name, because nobody has tested it with a real account yet.
- The prompt recipes (PGM in index.html) are in our own words. Do not paste text from those projects, and do not use their logos.

One-click setup in Models (1.75)
- SETUP in maistro-bridge.mjs has the maker's own installer and sign-in command for each AI app. The sign-in runs in its own window, and the bridge goes on when that window closes.
- OpenRouter's callback uses localhost, not 127.0.0.1, because their docs only promise localhost. The key goes to the page once and is kept there with the other keys.

Library (1.73)
- No `await` at the top level of any file in bridge/: the exe loads them with require() and would not start. `npm start` does not show this, `npm test` does.
- bridge/maistro-library.mjs is one SQLite file (node:sqlite) in the folder `library` next to the bridge. The page sends jobs, notes, prompts, playtests, the list and the roadmap by comparing them with what it sent last (lbState in index.html). Things that happen once, such as a chat or a recording, need an lbPut(). Give every entry a `ref` that never changes, or it is stored twice.
- context() picks what the AI is told. It goes after the system prompt, in the last message, so the start of every prompt stays the same and the AI services can cache it. Failed, rejected and undone jobs are left out.
- Saved answers: the key is the AI, the messages and the earlier work that went along, so any change there means a new question. Questions about "now", "last" or "today" are never answered from the library, and neither are jobs that build.
- The AI gets the level as lines (levelText) and step results without the names it chose itself (resultText). When you add a field to `look` in the plugin, it shows up by itself.
- Deleting is for the person only (`data-own`). What was deleted is remembered in the table `gone`, so it does not come back at the next start.

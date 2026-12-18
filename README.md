# Maistro

## [⬇ Download Maistro for Windows](https://github.com/spellstackstudios/maistro-live/releases/latest/download/Maistro.exe)

1. Click the link above to get **Maistro.exe**. Put it anywhere you like.
2. Double-click it. Your browser opens with Maistro ready to use.
3. Keep the small black window open while you work. Close it to stop.

There is nothing else to install, and it updates itself when you open it.

**If Windows says "Windows protected your PC":** click **More info**, then **Run anyway**. It shows because the file is not signed with a paid certificate.

**What gets saved:** your keys, projects and settings stay in your browser, so use the same browser each time. Clearing that browser's site data erases them. Bridge settings are in `%LOCALAPPDATA%\Maistro`.

**On a phone or without the download:** open https://spellstackstudios.github.io/maistro-live/

## Build something in Unreal

1. Open Maistro. It finds your Unreal projects and the AI apps you are signed in to.
2. Press **Connect** next to your project. Maistro adds its plugin and opens the project. It connects by itself.
3. Say what to build and press **Send**. You get a picture of the result, and **Undo** takes back exactly that job.

- **No project yet?** Press **+ New or open**, then **New Unreal Project**. Maistro makes it, opens it and connects it.
- **Project already open?** Maistro adds the plugin and tells you to close Unreal. It then opens the project again for you, because Unreal only loads a new plugin when it starts.
- **Nothing connected yet?** Send your request anyway. Maistro keeps it and starts it as soon as it can.
- **Which AI does it use?** Antigravity, Claude, Grok, Codex or Gemini if you are signed in to one on this computer, so you need no key. You can also paste a key, or use Ollama.

Works with Unreal 5.8 and 5.9 on Windows. Opening a project for the first time can take a few minutes while Unreal prepares it.

### The Unreal plugin

You do not have to install it. **Connect** copies it into `YourProject\Plugins\Maistro` and keeps it up to date. It adds a **Maistro** menu and a toolbar button to Unreal.

To add it by hand, unzip [MaistroUnrealPlugin.zip](https://github.com/spellstackstudios/maistro-live/releases/latest/download/MaistroUnrealPlugin.zip) into your project's `Plugins` folder and restart Unreal. It only talks to Maistro on your own computer, so keep Maistro open.

### Unity

In **Connect**, choose your Unity project folder. Maistro adds one editor script to it.

## For developers

- `npm start` runs it from source (Node.js 24).
- `npm ci`, then `npm run build` makes `dist/Maistro.exe` and the plugin zip, and `npm test` runs the exe, its updater and a pretend Unreal editor.
- The bridge is in `bridge/`, the Unreal plugin in `unreal-plugin/` and the Unity script in `unity/`. After changing them run `npm run pack`.
- To ship an update, raise the version and merge to `main`. GitHub builds, tests and publishes the exe in a few minutes. See [HANDOFF.md](HANDOFF.md).

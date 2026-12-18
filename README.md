# Maistro

## [⬇ Download Maistro for Windows](https://github.com/spellstackstudios/maistro-live/releases/latest/download/Maistro.exe)

1. Click the link above to get **Maistro.exe**. Put it anywhere you like.
2. Double-click it. Maistro opens in its own window.
3. Close the window to stop Maistro.

There is nothing else to install, and it updates itself when you open it.

**If Windows says "Windows protected your PC":** click **More info**, then **Run anyway**. It shows because the file is not signed with a paid certificate.

**What gets saved:** everything stays on your computer, in `%LOCALAPPDATA%\Maistro`. Your keys, projects and settings are in the folder `window-data` there. If you used Maistro in your browser before version 1.74, it offers once to bring your keys and projects over.

**On a phone or without the download:** open https://spellstackstudios.github.io/maistro-live/

## Build something in Unreal

1. Open Maistro. It finds your Unreal projects and the AI apps you are signed in to.
2. Press **Connect** next to your project. Maistro adds its plugin and opens the project. It connects by itself.
3. Say what to build and press **Send**. You get a picture of the result, and **Undo** takes back exactly that job.

- **No project yet?** Press **+ New or open**, then **New Unreal Project**. Maistro makes it, opens it and connects it.
- **Project already open?** Maistro adds the plugin and tells you to close Unreal. It then opens the project again for you, because Unreal only loads a new plugin when it starts.
- **Nothing connected yet?** Send your request anyway. Maistro keeps it and starts it as soon as it can.
- **Which AI does it use?** Antigravity, Claude, Grok, Codex or Gemini if you are signed in to one on this computer, so you need no key. To connect another one, set **View** to **Advanced**, open **Connect**, **Models** and press **Set up** next to it. You can also paste a key, or use Ollama.

Works with Unreal 5.8 and 5.9 on Windows. Opening a project for the first time can take a few minutes while Unreal prepares it.

### The Unreal plugin

You do not have to install it. **Connect** copies it into `YourProject\Plugins\Maistro` and keeps it up to date. It adds a **Maistro** menu and a toolbar button to Unreal.

To add it by hand, unzip [MaistroUnrealPlugin.zip](https://github.com/spellstackstudios/maistro-live/releases/latest/download/MaistroUnrealPlugin.zip) into your project's `Plugins` folder and restart Unreal. It only talks to Maistro on your own computer, so keep Maistro open.

### Unity

In **Connect**, choose your Unity project folder. Maistro adds one editor script to it.

## Turn an idea, a recording or a video into a prompt

Open **Build**, then **Prompt gen**. Write it roughly, press **Record**, or drop in an audio, video or text file. Choose a method, or leave it on **Blend of all**, and press **Make the prompt**. **Build it** sends the result straight to your project.

- **Methods:** Dodaios, Spec Kit, BMad Method, Task Master, Otter and DeepL. Maistro follows each way of working with its own short instructions. Nothing from these tools has to be installed, and Maistro is not made or endorsed by them.
- **AI:** automatic, one AI you pick, or a blend where all your AIs write a version and one puts them together.
- **Otter and DeepL accounts** are optional. Sign in under **Connect**, **Voice and services**.

Speech is written down and read out loud on your own computer, with Whisper and [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). The first time, Maistro downloads what it needs: about 80 MB to understand speech and 325 MB for the voice. This part needs Windows on an Intel or AMD processor.

## Everything is kept, and the AI needs fewer tokens

Open **Build**, then **Library**. Jobs with their pictures, chats, prompts, recordings, notes and playtests are all there, by project, and you can search them.

- **The AI knows your project.** With each request Maistro sends the few earlier lines that matter, at most about 400 tokens, instead of the whole history. Under **Always tell the AI** you can write down facts, such as "lamps are always amber".
- **Nothing is paid for twice.** The same question, prompt, recording or DeepL text is answered from the library while nothing that matters has changed. **Ask again** gets a new answer.
- **It stays on your computer**, in `%LOCALAPPDATA%\Maistro\library`, with a safety copy. It is not encrypted. Anything that looks like a key or password is left out. You can delete any entry.

## Use Maistro from other programs

Open **Connect**, then **API**. Press **Add to Claude Code**, or copy the example for Codex, Cursor, PowerShell, curl, Python or JavaScript.

- `http://127.0.0.1:8787/api` takes plain web calls. `http://127.0.0.1:8787/mcp` is an MCP server for AI apps. Both use the key shown in the API tab and only work on your own computer.
- About 40 actions cover sending requests, jobs, undo, projects, the library, prompts, voice, notes and settings. `controls`, `press`, `fill` and `read` reach every other button and field.
- Some things stay yours: pressing **Allow**, switching that question off, raising the paid limit, and seeing your keys.

## For developers

- `npm start` runs it from source (Node.js 24).
- `npm ci`, then `npm run build` makes `dist/Maistro.exe` and the plugin zip, and `npm test` runs the API, the exe, its updater and a pretend Unreal editor.
- The bridge is in `bridge/`, the Unreal plugin in `unreal-plugin/` and the Unity script in `unity/`. After changing them run `npm run pack`.
- To ship an update, raise the version and merge to `main`. GitHub builds, tests and publishes the exe in a few minutes. See [HANDOFF.md](HANDOFF.md).

# Maistro

## [⬇ Download Maistro for Windows](https://github.com/spellstackstudios/maistro-live/releases/latest/download/Maistro.exe)

1. Click the link above to get **Maistro.exe**. Put it anywhere you like.
2. Double-click it. Your browser opens with Maistro ready to use.
3. Keep the small black window open while you work. Close it to stop.

There is nothing else to install, and it updates itself when you open it.

**If Windows says "Windows protected your PC":** click **More info**, then **Run anyway**. It shows because the file is not signed with a paid certificate.

**What gets saved:** your keys, projects and settings stay in your browser, so use the same browser each time. Clearing that browser's site data erases them. Bridge settings are in `%LOCALAPPDATA%\Maistro`.

**On a phone or without the download:** open https://spellstackstudios.github.io/maistro-live/

## Link a Unity or Unreal project

Run this once from a terminal in the folder that has Maistro.exe. Use either option or both.

```
.\Maistro.exe --unity "C:\path\to\UnityProject" --unreal "C:\path\to\UnrealProject"
```

## For developers

- `npm start` runs it from source (Node.js 24).
- `npm ci`, then `npm run build` makes `dist/Maistro.exe`, and `npm test` runs it and its updater.
- To ship an update, raise the version and merge to `main`. GitHub builds, tests and publishes the exe in a few minutes. See [HANDOFF.md](HANDOFF.md).

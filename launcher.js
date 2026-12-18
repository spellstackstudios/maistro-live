// Maistro.exe runs this file (scripts/build-exe.mjs packs it). It also works as: node launcher.js
// 1) update the exe from the latest GitHub release  2) write the app to %LOCALAPPDATA%\Maistro  3) start the bridge and open the Maistro window
// The exe has no console. What it has to say goes to the window (window/MaistroWindow.cs), and closing the window stops Maistro.
// Flags: --version  --no-update  --no-browser (no window)  --unity <project>  --unreal <project>
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const sea = require('node:sea');
const { spawn, spawnSync, exec } = require('node:child_process');
const { createRequire } = require('node:module');

const FEED = process.env.MAISTRO_UPDATE_URL || 'https://github.com/spellstackstudios/maistro-live/releases/latest/download/';
const DIR = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'), 'Maistro');
const WINDOW_FILES = ['MaistroWindow.exe', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll', 'WebView2-LICENSE.txt'];
const PAGE_FILES = ['icon.png', 'icon-192.png', 'icon-512.png', 'manifest.json'];
const args = process.argv.slice(2);
const bundled = n => sea.isSea() ? Buffer.from(sea.getRawAsset(n)) : fs.readFileSync(path.join(__dirname, n));
const REV = JSON.parse(bundled('version.json')).rev;
const wait = ms => new Promise(r => setTimeout(r, ms));

function newer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

// Antivirus often holds a new exe for a moment, so a rename gets a few tries.
async function rename(from, to) {
  for (let i = 0; ; i++) {
    try { return fs.renameSync(from, to); } catch (e) { if (i >= 20) throw e; await wait(250); }
  }
}

// Returns true when a newer exe is in place. Any problem leaves the current exe as it was.
async function update() {
  const exe = process.execPath, base = exe.replace(/\.exe$/i, ''), fresh = base + '.new.exe', old = base + '.old.exe';
  for (const f of [fresh, old]) try { fs.rmSync(f, { force: true }); } catch {}
  if (args.includes('--no-update')) return false;
  try {
    const r = await fetch(FEED + 'latest.json', { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const latest = await r.json();
    if (!newer(latest.rev, REV)) return false;

    const d = await fetch(FEED + 'Maistro.exe', { signal: AbortSignal.timeout(900000) });
    if (!d.ok) throw new Error('HTTP ' + d.status);
    const hash = crypto.createHash('sha256'), out = fs.openSync(fresh, 'w');
    let got = 0, shown = -1;
    try {
      for await (const c of d.body) {
        fs.writeSync(out, c); hash.update(c); got += c.length;
        const pct = Math.min(100, Math.floor(got / latest.size * 100));
        if (pct !== shown) { shown = pct; process.stdout.write(`\rUpdating to ${latest.rev}... ${pct}%`); tell('say', `Updating to version ${latest.rev}… ${pct}%`); }
      }
    } finally { fs.closeSync(out); process.stdout.write('\n'); }
    if (hash.digest('hex') !== latest.sha256) throw new Error('the download was damaged');
    const t = spawnSync(fresh, ['--version'], { encoding: 'utf8', timeout: 60000, windowsHide: true });
    if (String(t.stdout).trim() !== latest.rev) throw new Error('the new version did not start');

    await rename(exe, old);
    try { await rename(fresh, exe); } catch (e) { await rename(old, exe); throw e; }
    return true;
  } catch (e) {
    console.log(`Could not update (${e.message}). Starting version ${REV}.`);
    try { fs.rmSync(fresh, { force: true }); } catch {}
    return false;
  }
}

const QUIET = args.includes('--no-browser');
function openBrowser(url) {
  if (QUIET) return;
  exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`, { windowsHide: true });
}

// The window program is written next to the app files. Every version has its own folder, because a file that is in use cannot be replaced.
let win = null;
function windowCmd() {
  if (!sea.isSea()) return null;
  try {
    const files = WINDOW_FILES.map(f => [f, bundled(f)]), hash = crypto.createHash('sha256');
    for (const [, b] of files) hash.update(b);
    const all = path.join(DIR, 'window'), name = hash.digest('hex').slice(0, 12), dir = path.join(all, name);
    fs.mkdirSync(dir, { recursive: true });
    for (const [f, b] of files) { const p = path.join(dir, f); if (!fs.existsSync(p) || !fs.readFileSync(p).equals(b)) fs.writeFileSync(p, b); }
    for (const d of fs.readdirSync(all)) if (d !== name) try { fs.rmSync(path.join(all, d), { recursive: true, force: true }); } catch {}
    return [path.join(dir, 'MaistroWindow.exe'), '--data', path.join(DIR, 'window-data'), '--exe', process.execPath];
  } catch (e) { console.log('No window: ' + e.message); return null; }
}
const tell = (what, text) => { if (win) win.stdin.write(what + ' ' + String(text).replace(/\s+/g, ' ') + '\n'); };
function openWindow(cmd) {
  win = spawn(cmd[0], [...cmd.slice(1), '--pipe'], { stdio: ['pipe', 'ignore', 'ignore'] });
  win.stdin.on('error', () => {});
  win.on('error', e => { console.log('No window: ' + e.message); win = null; if (started) openBrowser(home); });
  win.on('exit', () => { if (win) process.exit(0); }); // the person closed it
}
// Maistro already runs: bring its window to the front.
function showWindow(cmd, url) { spawn(cmd[0], [...cmd.slice(1), '--url', url], { detached: true, stdio: 'ignore' }).on('error', () => openBrowser(url)).unref(); }

const alive = url => fetch(url + '/ping', { signal: AbortSignal.timeout(1500) }).then(r => r.json()).then(j => j.maistro === 1, () => false).catch(() => false);

function fail(e) {
  const why = 'Maistro could not start: ' + (e && e.code === 'EADDRINUSE' ? `another program is using port ${e.port}. Close it and try again.` : (e && e.message) || e);
  console.error('\n' + why);
  if (win) return tell('fail', why); // it stays until the person closes it
  process.exit(1);
}

async function main() {
  if (args.includes('--version')) return console.log(REV);
  if (args.includes('--voice')) return createRequire(path.join(DIR, 'x.js'))('./maistro-voice.cjs'); // the bridge starts this one for speech
  console.log('Maistro ' + REV);

  let port = 8787;
  try { port = JSON.parse(fs.readFileSync(path.join(DIR, 'maistro.config.json'), 'utf8')).port || port; } catch {}
  const url = home = 'http://127.0.0.1:' + port, linking = args.includes('--unity') || args.includes('--unreal');
  if (!linking && await alive(url)) {
    console.log('Maistro is already running.');
    const cmd = !QUIET && windowCmd();
    return cmd ? showWindow(cmd, url) : openBrowser(url);
  }
  const cmd = !QUIET && windowCmd();
  if (cmd) {
    // Before 1.74 the page ran in the browser, and what it saved is still there. The page offers to bring it over once.
    if (!fs.existsSync(path.join(DIR, 'window-data')) && fs.existsSync(path.join(DIR, 'maistro.config.json'))) fs.writeFileSync(path.join(DIR, 'from-browser'), '');
    openWindow(cmd);
  }

  if (sea.isSea() && await update()) {
    // This process waits for the new one, which opens its own window.
    const w = win; win = null; if (w) w.stdin.end();
    return spawn(process.execPath, [...args, '--no-update'], { stdio: 'inherit' }).on('exit', c => process.exit(c || 0)).on('error', fail);
  }

  // The app files are rewritten on every start, so they always match this version. maistro.config.json is never touched here.
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(path.join(DIR, 'maistro.html'), bundled('index.html'));
  for (const f of [...PAGE_FILES, 'maistro-setup.mjs']) fs.writeFileSync(path.join(DIR, f), bundled(f));
  const load = createRequire(path.join(DIR, 'x.js')), log = console.log;
  process.argv = [process.execPath, 'maistro-setup.mjs', '--out', DIR, ...args];
  if (!linking) console.log = () => {};
  try { load('./maistro-setup.mjs'); } finally { console.log = log; }
  if (linking && await alive(url)) return console.log('Project linked. Maistro is already running.');

  if (QUIET) process.env.MAISTRO_NO_BROWSER = '1';
  if (sea.isSea()) process.env.MAISTRO_EXE = process.execPath; // so the Maistro button in Unreal can start this app
  if (cmd) process.env.MAISTRO_WINDOW = JSON.stringify(cmd); // so the bridge can bring the window to the front
  load('./maistro-bridge.mjs');
  for (let i = 0; i < 40 && !await alive(url); i++) await wait(250);
  started = true;
  console.log('\nMaistro is ready.');
  if (win) tell('go', url); else openBrowser(url);
}

// Once the app runs, one failed request must not take it down.
let started = false, home = '';
process.on('uncaughtException', e => started ? console.log('Something went wrong, but Maistro keeps running: ' + ((e && e.message) || e)) : fail(e));
main().catch(fail);

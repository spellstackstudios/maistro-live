// Opens the real Maistro window of the built exe and looks inside it:  npm run build && node scripts/test-window.mjs
// Uses its own port and data folder, so a Maistro that is already open is left alone. A window appears for a few seconds.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';

const PORT = 18789, DEBUG = 18790, URL_ = 'http://127.0.0.1:' + PORT, EXE = path.resolve('dist/Maistro.exe');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'maistro window & ')), data = path.join(tmp, 'Maistro'), sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(data); fs.writeFileSync(path.join(data, 'maistro.config.json'), JSON.stringify({ port: PORT, token: 't' }));
const env = { ...process.env, LOCALAPPDATA: tmp, MAISTRO_UPDATE_URL: 'http://127.0.0.1:1/', MAISTRO_NO_BROWSER: '1', MAISTRO_WINDOW_ARGS: `--remote-debugging-port=${DEBUG} ${process.env.MAISTRO_TEST_ARGS || ''}` };
const until = async (f, what, n = 120) => { for (let i = 0; i < n; i++) { const r = await Promise.resolve().then(f).catch(() => null); if (r) return r; await sleep(250); } throw new Error('timed out: ' + what); };
const post = (p, b) => fetch(URL_ + p, { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify(b || {}) }).then(r => r.json());
// Only the windows of this test: their command line has the test's folder in it.
const windows = () => execFileSync('powershell.exe', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='MaistroWindow.exe'" | ForEach-Object { "$($_.ProcessId) $($_.CommandLine)" }`], { encoding: 'utf8' }).split('\n').filter(l => l.includes(path.basename(tmp))).map(l => +l.split(' ')[0]);

let app = null;
async function open() {
  const p = app = spawn(EXE, [], { env, stdio: 'ignore' }); p.gone = new Promise(r => p.on('exit', r));
  const t = await until(async () => (await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json()).find(x => x.type === 'page' && x.url.startsWith(URL_)), 'the page in the window');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, n) => { ws.onopen = r; ws.onerror = n; });
  let n = 0; const w = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); if (w.has(d.id)) { w.get(d.id)(d.result); w.delete(d.id); } };
  const cdp = (method, params) => new Promise(r => { w.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async e => { const r = await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
  await until(() => js('document.readyState==="complete"'), 'the page to load');
  return { p, js, cdp, ws };
}
// Like pressing X: the window closes and Maistro stops by itself.
async function close(a) { a.ws.close(); for (const id of windows()) execFileSync('taskkill', ['/pid', String(id)], { stdio: 'ignore' }); await Promise.race([a.p.gone, sleep(15000).then(() => { throw new Error('Maistro kept running after its window was closed'); })]); }

let bad = 0;
try {
  let a = await open();
  await until(() => a.js('!!document.getElementById("moveold")'), 'the offer to bring over what the browser kept');
  assert.ok(await a.js('SpeechRecognition.name==="WinSpeech"'));
  assert.equal(windows().length, 1);

  const { page } = await post('/move/start'), html = await (await fetch(URL_ + page)).text();
  assert.match(html, /localStorage/); assert.equal((await fetch(URL_ + '/move?code=wrong')).status, 403);
  assert.ok((await post('/move/put', { code: 'wrong', data: {} })).error);
  await a.js(`[].find.call(document.querySelectorAll('#moveold button'),function(b){return /Bring/.test(b.textContent)}).click()`); await sleep(700);
  if (process.env.MAISTRO_TEST_HOOK) await (await import(process.env.MAISTRO_TEST_HOOK)).default({ a, post, URL_, until, sleep });
  await a.js('document.title'); // still alive
  const again = await post('/move/start'); await post('/move/put', { code: again.page.split('=')[1], data: { 'maistro.recent': '["tester"]', other: 'x' } });
  await until(() => a.js('localStorage.getItem("maistro.recent")==="[\\"tester\\"]"&&!document.getElementById("moveold")'), 'the browser data to arrive');
  assert.equal(await a.js('localStorage.getItem("other")'), null);
  console.log('PASS the window opens and takes over what the browser kept');

  const second = spawn(EXE, [], { env, stdio: 'ignore' }); await new Promise(r => second.on('exit', r)); await sleep(1500);
  assert.equal(windows().length, 1); console.log('PASS a second start shows the same window');

  await close(a); assert.equal(windows().length, 0);
  assert.ok(await fetch(URL_ + '/ping').then(() => false, () => true)); console.log('PASS closing the window stops Maistro');

  a = await open(); assert.equal(await a.js('localStorage.getItem("maistro.recent")'), '["tester"]'); assert.ok(!await a.js('!!document.getElementById("moveold")'));
  execFileSync('taskkill', ['/pid', String(a.p.pid), '/f'], { stdio: 'ignore' }); a.ws.close();
  await until(() => !windows().length, 'the window to close after Maistro stopped', 40); console.log('PASS everything is still there the next time, and no window is left behind');
} catch (e) { bad = 1; console.log('FAIL the window\n', e); }
try { if (app && app.exitCode === null) execFileSync('taskkill', ['/pid', String(app.pid), '/t', '/f'], { stdio: 'ignore' }); } catch {}
await sleep(1500); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {}
process.exit(bad);

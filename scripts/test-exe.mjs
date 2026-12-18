// Runs the built exe the way a person would:  npm run build && npm test
// Uses its own port and data folder, so a Maistro that is already open is left alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { build } from './build-exe.mjs';

const PORT = 18787, URL_ = 'http://127.0.0.1:' + PORT;
const REV = JSON.parse(fs.readFileSync('version.json', 'utf8')).rev;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'maistro test & ')); // a space and an & on purpose
const data = path.join(tmp, 'Maistro'), conf = path.join(data, 'maistro.config.json');
fs.mkdirSync(data);
fs.writeFileSync(conf, JSON.stringify({ port: PORT, token: 'keep-me', mcp: { unity: { url: 'http://127.0.0.1:1/mcp' } } }));

let latest = fs.readFileSync('dist/latest.json');
const feed = http.createServer((q, s) => { if (q.url === '/latest.json') return s.end(latest); if (q.url === '/Maistro.exe') return fs.createReadStream('dist/Maistro.exe').pipe(s); s.writeHead(404); s.end(); });
await new Promise(r => feed.listen(0, '127.0.0.1', r));
const FEED = `http://127.0.0.1:${feed.address().port}/`;
const version = exe => execFileSync(exe, ['--version'], { encoding: 'utf8' }).trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Starts an exe, waits for the app, runs the checks, then stops it and anything it started.
async function run(exe, feedUrl, check) {
  let out = '';
  const p = spawn(exe, ['--no-browser'], { env: { ...process.env, LOCALAPPDATA: tmp, MAISTRO_UPDATE_URL: feedUrl } });
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  try {
    let page = '';
    for (let i = 0; i < 240 && !page; i++) { await sleep(250); page = await fetch(URL_ + '/').then(r => r.text()).catch(() => ''); }
    assert.ok(page, 'the app never answered. Output:\n' + out);
    for (let i = 0; i < 40 && !out.includes('Keep this window open'); i++) await sleep(250);
    await check(page, out);
  } finally {
    try { execFileSync('taskkill', ['/pid', String(p.pid), '/t', '/f'], { stdio: 'ignore' }); } catch {}
    for (let i = 0; i < 40 && await fetch(URL_ + '/ping').then(() => true, () => false); i++) await sleep(250);
  }
}

const tests = {
  async 'starts, serves the app and keeps the saved settings'() {
    await run(path.resolve('dist/Maistro.exe'), FEED, async (page, out) => {
      assert.ok(page.includes(`var REV="${REV}"`) && page.includes('"token":"keep-me"'));
      for (const f of ['icon.png', 'icon-192.png', 'manifest.json']) assert.equal((await fetch(`${URL_}/${f}`)).status, 200, f);
      for (const f of ['maistro.config.json', '..%2fx', 'status']) assert.equal((await fetch(`${URL_}/${f}`)).status, 401, f);
      assert.ok(!out.includes('Could not update'), out);
      const again = execFileSync(path.resolve('dist/Maistro.exe'), ['--no-browser'], { encoding: 'utf8', env: { ...process.env, LOCALAPPDATA: tmp } });
      assert.match(again, /already running/);
    });
    const c = JSON.parse(fs.readFileSync(conf, 'utf8'));
    assert.equal(c.token, 'keep-me'); assert.equal(c.mcp.unity.url, 'http://127.0.0.1:1/mcp');
  },
  async 'finds the plugin, connects an editor and builds the sample'() {
    await run(path.resolve('dist/Maistro.exe'), FEED, async () => {
      const link = JSON.parse(fs.readFileSync(path.join(data, 'link.json'), 'utf8'));
      assert.deepEqual([link.port, link.token, link.exe], [PORT, 'keep-me', path.resolve('dist/Maistro.exe')], 'what the Unreal plugin reads');
      assert.equal(JSON.parse(fs.readFileSync(path.join(data, 'unreal-plugin', 'Maistro', 'Maistro.uplugin'), 'utf8')).VersionName, REV);
      const post = (p, b) => fetch(URL_ + p, { method: 'POST', headers: { Authorization: 'Bearer keep-me' }, body: JSON.stringify(b || {}) });
      const me = { id: 'fake', project: 'Fake', path: 'C:/Fake/Fake.uproject', engine: '5.9.0', level: 'Main', idle: 0 }, did = [];
      let on = true; // a pretend Unreal editor that says yes to everything
      const answers = { look: { count: 1, things: [] }, add: { added: ['Dock'], undo: 4 }, view: {}, picture: {} };
      const editor = (async () => { while (on) for (const j of await post('/editor/poll', me).then(r => r.json()).then(r => Array.isArray(r) ? r : r.jobs || [], () => [])) { did.push(j.tool); await post('/editor/result', { job: j.id, ok: true, result: answers[j.tool] }); } })();
      let s; for (let i = 0; i < 40 && !(s && s.editors.length); i++) { await sleep(100); s = await post('/status').then(r => r.json()); }
      assert.equal(s.editors[0].project, 'Fake');
      const last = JSON.parse((await post('/sample').then(r => r.text())).trim().split('\n').pop());
      on = false; await editor;
      assert.deepEqual(did.slice(0, 3), ['look', 'add', 'view']);
      assert.deepEqual([last.k, last.t, last.edits, last.undoTo], ['done', 'ok', 1, 4]);
      await post('/lib/save', { root: 'C:/Fake', project: 'Fake', items: [{ kind: 'job', state: 'done', title: 'Add a dock', body: 'Add a dock' }] }); // the library works inside the exe
      assert.equal((await post('/lib/search', { text: 'dock' }).then(r => r.json())).total, 1); assert.ok(fs.existsSync(path.join(data, 'library', 'library.db')));
      assert.equal((await fetch(URL_ + '/status', { method: 'POST' })).status, 401, 'nothing works without the token');
    });
  },
  async 'an old exe replaces itself with the new one'() {
    const exe = await build(path.join(tmp, 'old'), '0.0.1');
    await run(exe, FEED, (page, out) => { assert.match(out, /Updating to/); assert.ok(out.includes('Maistro ' + REV), out); });
    assert.equal(version(exe), REV);
    await run(exe, FEED, () => {});
    assert.deepEqual(fs.readdirSync(path.dirname(exe)).filter(f => f.endsWith('.exe')), ['Maistro.exe'], 'leftovers are cleaned up');
  },
  async 'a damaged download or no internet still starts the current version'() {
    const exe = await build(path.join(tmp, 'bad'), '0.0.1'), good = latest;
    latest = JSON.stringify({ ...JSON.parse(good), sha256: 'bad' });
    await run(exe, FEED, (page, out) => assert.match(out, /download was damaged.*Starting version 0\.0\.1/));
    latest = good;
    await run(exe, 'http://127.0.0.1:1/', (page, out) => assert.match(out, /Could not update/));
    assert.equal(version(exe), '0.0.1');
    assert.deepEqual(fs.readdirSync(path.dirname(exe)).filter(f => f.endsWith('.exe')), ['Maistro.exe']);
  }
};
let bad = 0;
for (const [name, t] of Object.entries(tests)) { try { await t(); console.log('PASS', name); } catch (e) { bad++; console.log('FAIL', name, '\n', e); } }
feed.close();
try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {}
process.exit(bad ? 1 : 0);

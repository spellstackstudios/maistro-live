// Tests the API, the MCP server and the sign-in to services, without the exe:  node scripts/test-api.mjs
// A pretend page answers the calls and a pretend service plays Otter and DeepL, so nothing leaves this computer.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';

const PORT = 18788, B = 'http://127.0.0.1:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maistro api & ')), sleep = ms => new Promise(r => setTimeout(r, ms));
execFileSync(process.execPath, ['maistro-setup.mjs', '--out', dir]);
const conf = path.join(dir, 'maistro.config.json'); fs.writeFileSync(conf, JSON.stringify({ port: PORT, token: 'page-token' }));

/* a service with an MCP server and an OAuth sign-in, strict about every step */
const svc = { tokens: new Set(), codes: new Map(), clients: new Map(), refreshes: 0, life: 3600, refresh: 'r1', S: '' };
const service = http.createServer(async (q, s) => {
  let body = ''; for await (const c of q) body += c; const u = new URL(q.url, svc.S), js = (o, c = 200, h = {}) => { s.writeHead(c, { 'Content-Type': 'application/json', ...h }); s.end(JSON.stringify(o)); };
  const issue = () => { const t = 'a-' + crypto.randomUUID(); svc.tokens = new Set([t]); return { access_token: t, token_type: 'Bearer', expires_in: svc.life, refresh_token: svc.refresh }; };
  if (u.pathname === '/mcp') {
    if (!svc.tokens.has((q.headers.authorization || '').slice(7))) return js({ error: 'invalid_token' }, 401, { 'WWW-Authenticate': `Bearer resource_metadata="${svc.S}/.well-known/oauth-protected-resource/mcp"` });
    const m = JSON.parse(body); if (m.id === undefined) { s.writeHead(202); return s.end(); }
    if (m.method === 'initialize') return js({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'pretend', version: '1' } } }, 200, { 'Mcp-Session-Id': 's1' });
    if (q.headers['mcp-session-id'] !== 's1') return js({ error: 'no session' }, 400);
    if (m.method === 'tools/list') return js({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'search', description: 'Search', inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } }, { name: 'fetch', inputSchema: { type: 'object', properties: { id: { type: 'string' } } } }, { name: 'translate_text', inputSchema: { type: 'object', properties: { text: { type: 'array' }, target_lang: { type: 'string' } } } }] } });
    const a = m.params.arguments, out = { search: () => ({ results: [{ id: '7', title: 'Standup about ' + a.query }] }), fetch: () => ({ id: a.id, title: 'Standup', text: 'We decided to add a pause menu.' }), translate_text: () => ({ translations: [{ text: a.target_lang + ':' + a.text[0] }] }) }[m.params.name];
    return js({ jsonrpc: '2.0', id: m.id, result: out ? { content: [{ type: 'text', text: JSON.stringify(out()) }] } : { isError: true, content: [{ type: 'text', text: 'no such tool' }] } });
  }
  if (u.pathname === '/.well-known/oauth-protected-resource/mcp') return js({ resource: svc.S + '/mcp', authorization_servers: [svc.S], scopes_supported: ['read'] });
  if (u.pathname === '/.well-known/oauth-authorization-server') return js({ issuer: svc.S, authorization_endpoint: svc.evil || svc.S + '/authorize', token_endpoint: svc.S + '/token', registration_endpoint: svc.S + '/register' });
  if (u.pathname === '/register') { const r = JSON.parse(body), id = 'c-' + crypto.randomUUID(); svc.clients.set(id, r); return js({ client_id: id }, 201); }
  if (u.pathname === '/token') {
    const f = new URLSearchParams(body); if (!svc.clients.has(f.get('client_id'))) return js({ error: 'invalid_client' }, 401);
    if (f.get('grant_type') === 'refresh_token') { if (f.get('refresh_token') !== svc.refresh) return js({ error: 'invalid_grant' }, 400); svc.refreshes++; return js(issue()); }
    const c = svc.codes.get(f.get('code')); svc.codes.delete(f.get('code'));
    if (!c || c.redirect !== f.get('redirect_uri') || crypto.createHash('sha256').update(f.get('code_verifier') || '').digest('base64url') !== c.challenge) return js({ error: 'invalid_grant' }, 400);
    return js(issue());
  }
  if (u.pathname === '/api/v1/auth/keys') { const f = JSON.parse(body); return crypto.createHash('sha256').update(f.code_verifier).digest('base64url') === svc.orWant && f.code === 'good' ? js({ key: 'sk-or-pretend' }) : js({ error: 'no' }, 403); }
  js({}, 404);
});
await new Promise(r => service.listen(0, '127.0.0.1', r)); svc.S = 'http://127.0.0.1:' + service.address().port;
// The person presses Allow on the service's page.
function allow(url) { const q = new URL(url).searchParams, code = crypto.randomUUID(); assert.equal(q.get('code_challenge_method'), 'S256'); assert.equal(q.get('redirect_uri'), svc.clients.get(q.get('client_id')).redirect_uris[0]); svc.codes.set(code, { challenge: q.get('code_challenge'), redirect: q.get('redirect_uri') }); return q.get('redirect_uri') + '?' + new URLSearchParams({ code, state: q.get('state') }); }

// Pretend AI apps that come first in PATH: claude is signed out until its sign-in has run, codex is at its limit.
const apps = path.join(dir, 'apps'), signed = path.join(apps, 'signed.txt'); fs.mkdirSync(apps);
fs.writeFileSync(path.join(apps, 'claude.cmd'), `@echo off\r\nif "%~1"=="auth" (echo %1 %2>"%~dp0signed.txt"& exit /b 0)\r\nif exist "%~dp0signed.txt" (echo OK) else (echo Please log in 1>&2& exit /b 1)\r\n`);
fs.writeFileSync(path.join(apps, 'codex.cmd'), '@echo off\r\nif "%~1"=="login" echo x>"%~dp0codex-login.txt"\r\necho usage limit reached 1>&2\r\nexit /b 1\r\n');
let p, key;
async function up(env = {}) {
  p = spawn(process.execPath, [path.join(dir, 'maistro-bridge.mjs')], { env: { ...process.env, MAISTRO_LINK: path.join(dir, 'link.json'), MAISTRO_NO_BROWSER: '1', MAISTRO_TEST_SERVICE: svc.S + '/mcp', MAISTRO_TEST_OPENROUTER: svc.S, PATH: apps + path.delimiter + process.env.PATH, ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 80 && !await fetch(B + '/ping').then(() => true, () => false); i++) await sleep(100);
  key = JSON.parse(fs.readFileSync(conf, 'utf8')).api.key;
}
const down = async () => { p.kill(); await new Promise(r => p.once('exit', r)); };
const post = (u, b, t = 'page-token', h = {}) => fetch(B + u, { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', ...h }, body: typeof b === 'string' ? b : JSON.stringify(b || {}) });
const api = async (name, b) => { const r = await post('/api/' + name, b, key); return [r.status, await r.json()]; };
const mcp = async (method, params, id = 1) => { const r = await post('/mcp', { jsonrpc: '2.0', ...(id ? { id } : {}), method, params }, key, { Accept: 'application/json, text/event-stream' }); return r.status === 202 ? 202 : r.json(); };
const ACTS = [{ name: 'echo', about: 'Says it back', args: { text: 'string! What', n: 'number', mode: 'a|b' }, ro: true }, { name: 'boom', about: 'Fails', args: {} }, { name: 'status', about: 'Never replaces nothing', args: {}, ro: true }, { name: 'speak', about: 'Must not replace the built-in one', args: {} }];
function page(id) { // a pretend Maistro page
  const me = { on: true, gone: false, got: [] };
  me.done = (async () => { while (me.on) { const r = await post('/page/poll', { id, acts: ACTS }).then(r => r.json()).catch(() => ({ calls: [] })); if (r.gone) { me.gone = true; break; } for (const c of r.calls || []) { me.got.push(c); await post('/page/result', c.name === 'boom' ? { call: c.id, ok: false, result: 'It broke.' } : { call: c.id, ok: true, result: { you: c.args, page: id } }); } } })();
  return me;
}

const tests = {
  async 'the API key opens only the two doors'() {
    assert.match(key, /^mk_[0-9a-f]{40}$/);
    assert.equal((await fetch(B + '/api')).status, 401); assert.equal((await post('/mcp', {}, 'wrong')).status, 401);
    for (const u of ['/status', '/chat', '/agent', '/agent/answer', '/mcp/config', '/mcp/call', '/api/info', '/api/set', '/api/add', '/ai/setup', '/ai/setup/state', '/ai/openrouter', '/ai/openrouter/take', '/link/list', '/page/poll', '/page/file', '/page/result', '/voice/say', '/voice/hear']) assert.equal((await post(u, {}, key)).status, 401, u);
    const st = await new Promise(r => http.get({ port: PORT, agent: false, path: '/api', headers: { Host: 'evil.example', Authorization: 'Bearer ' + key } }, x => { x.resume(); r(x.statusCode); }).on('error', r)); assert.equal(st, 403, 'another website cannot reach it');
  },
  async 'without a page the built-in actions work and the rest says what to do'() {
    const l = await (await post('/api', {}, key)).json(); assert.equal(l.open, false); assert.ok(l.actions.some(a => a.name === 'connections'));
    const [c, r] = await api('connections'); assert.equal(c, 200); assert.ok(r.mcp.otter);
    const [c2, r2] = await api('echo', { text: 'x' }); assert.equal(c2, 404); assert.match(r2.error, /Open Maistro once/);
  },
  async 'calls reach the page and come back, also through MCP'() {
    const a = page('one'); await sleep(300);
    assert.deepEqual(await api('echo', { text: 'hi', n: '3' }), [200, { you: { text: 'hi', n: 3 }, page: 'one' }]);
    assert.deepEqual(await api('boom'), [422, { error: 'It broke.' }]);
    for (const [b, why] of [[{}, /"text" is missing/], [{ text: 'x', mode: 'c' }, /one of: a, b/], [{ text: 5 }, /must be a string/], [{ text: 'x', zzz: 1 }, /no "zzz"/]]) { const [c, r] = await api('echo', b); assert.equal(c, 400); assert.match(r.error, why); }
    assert.equal((await post('/api/echo', '{oops', key)).status, 400);
    assert.equal((await fetch(B + '/api/echo?text=hey', { headers: { Authorization: 'Bearer ' + key } }).then(r => r.json())).you.text, 'hey');
    assert.equal((await fetch(B + '/api/boom', { headers: { Authorization: 'Bearer ' + key } })).status, 405, 'a link cannot change things');
    const hi = await mcp('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test' } }); assert.equal(hi.result.protocolVersion, '2025-06-18'); assert.equal(hi.result.serverInfo.name, 'maistro'); assert.ok(hi.result.serverInfo.version);
    assert.equal(await mcp('notifications/initialized', {}, 0), 202);
    const t = (await mcp('tools/list')).result.tools, e = t.find(x => x.name === 'echo'); assert.deepEqual(e.inputSchema.required, ['text']); assert.deepEqual(e.inputSchema.properties.mode.enum, ['a', 'b']); assert.equal(t.filter(x => x.name === 'speak').length, 1); for (const x of t) assert.match(x.name, /^[a-zA-Z0-9_-]{1,64}$/);
    assert.deepEqual(JSON.parse((await mcp('tools/call', { name: 'echo', arguments: { text: 'yo' } })).result.content[0].text).you, { text: 'yo' });
    const f = (await mcp('tools/call', { name: 'boom', arguments: {} })).result; assert.equal(f.isError, true); assert.equal(f.content[0].text, 'It broke.');
    assert.equal((await mcp('nope')).error.code, -32601); assert.equal((await fetch(B + '/mcp', { headers: { Authorization: 'Bearer ' + key } })).status, 405);
    const o = await (await post('/api/openapi.json', {}, key)).json(); assert.ok(o.paths['/api/echo'].post);
    const b = page('two'); await sleep(300); assert.equal(a.gone, true, 'the newest window takes over'); assert.equal((await api('echo', { text: 'x' }))[1].page, 'two');
    const log = (await (await post('/api/info')).json()).log; assert.equal(log[0].name, 'echo'); assert.equal(log[0].ok, true);
    b.on = false; await api('echo', { text: 'bye' }); await b.done;
  },
  async 'the switch and the new key work, and the list survives a restart'() {
    const old = key; await post('/api/set', { on: false }); assert.equal((await post('/api', {}, key)).status, 403); await post('/api/set', { on: true, new: true });
    assert.equal((await post('/api', {}, old)).status, 401); await down(); await up(); assert.notEqual(key, old);
    assert.ok((await (await post('/api', {}, key)).json()).actions.some(a => a.name === 'echo'));
  },
  async 'signing in to a service, using it and renewing the sign-in'() {
    const { url } = await (await post('/link/start', { id: 'otter' })).json(), r = await fetch(allow(url)); assert.equal(r.status, 200); assert.match(await r.text(), /Otter is connected/);
    let o = (await (await post('/link/list')).json()).find(x => x.id === 'otter'); assert.deepEqual([o.signed, o.ok, o.tools.length], [true, true, 3]);
    assert.deepEqual((await (await post('/otter/find', { q: 'menus' })).json()).list, [{ id: '7', title: 'Standup about menus', when: '' }]);
    assert.equal((await (await post('/otter/text', { id: '7' })).json()).text, 'We decided to add a pause menu.');
    svc.tokens.clear(); assert.equal((await (await post('/otter/text', { id: '7' })).json()).title, 'Standup'); assert.equal(svc.refreshes, 1, 'renewed by itself');
    await down(); await up(); for (let i = 0; i < 50 && !(o = (await (await post('/link/list')).json()).find(x => x.id === 'otter')).ok; i++) await sleep(100); assert.equal(o.ok, true, 'still signed in after a restart');
    assert.ok(!JSON.stringify(await api('services', { do: 'list' })).includes([...svc.tokens][0]), 'no token in an answer');
    svc.tokens.clear(); svc.refresh = 'r2'; const gone = await (await post('/otter/text', { id: '7' })).json(); assert.match(gone.error, /sign-in has ended/); assert.equal((await (await post('/link/list')).json()).find(x => x.id === 'otter').signed, false);
    const d = await (await post('/link/start', { id: 'deepl' })).json(); await fetch(allow(d.url)); assert.equal((await (await post('/deepl', { do: 'translate', text: 'hello', lang: 'DE' })).json()).text, 'DE:hello');
    await post('/link/stop', { id: 'deepl' }); assert.equal((await (await post('/deepl', { do: 'translate', text: 'hello', lang: 'DE' })).json()).text, 'DE:hello', 'the same text comes from the library');
    assert.match((await (await post('/deepl', { do: 'translate', text: 'good morning', lang: 'DE' })).json()).error, /not connected/);
  },
  async 'a sign-in cannot be faked or sent elsewhere'() {
    assert.equal((await fetch(B + '/oauth/callback?code=x&state=made-up')).status, 400);
    const { url } = await (await post('/link/start', { id: 'otter' })).json(), back = allow(url); assert.equal((await fetch(back)).status, 200); assert.equal((await fetch(back)).status, 400, 'a link works once');
    const no = await (await post('/link/start', { id: 'deepl' })).json(), q = new URL(no.url).searchParams; const r = await fetch(q.get('redirect_uri') + '?error=access_denied&error_description=<script>&state=' + q.get('state')); assert.match(await r.text(), /not allowed/);
    svc.evil = 'https://evil.example/authorize'; assert.match((await (await post('/link/start', { id: 'deepl' })).json()).error, /not its own/); svc.evil = '';
  },
  async 'one press signs in to an AI app'() {
    const run = async id => { let d = await (await post('/ai/setup', { id })).json(); for (let i = 0; i < 200 && d.busy; i++) { await sleep(100); d = await (await post('/ai/setup/state', { id })).json(); } return d; };
    let d = await run('claude'); assert.deepEqual([d.busy, d.ok, d.text], [false, true, 'Claude is connected.']); assert.match(fs.readFileSync(signed, 'utf8'), /auth.*login/);
    fs.rmSync(signed); fs.writeFileSync(signed, 'before'); d = await run('claude'); assert.equal(d.ok, true); assert.equal(fs.readFileSync(signed, 'utf8'), 'before', 'no second sign-in when it already works');
    d = await run('codex'); assert.equal(d.ok, false); assert.match(d.text, /usage limit/); assert.ok(!fs.existsSync(path.join(apps, 'codex-login.txt')), 'a limit does not ask for a sign-in');
    assert.match((await (await post('/ai/setup', { id: 'constructor' })).json()).error, /no such app/);
  },
  async 'the OpenRouter sign-in gives the page a key once'() {
    const go = async code => { const q = new URL((await (await post('/ai/openrouter')).json()).url).searchParams; svc.orWant = q.get('code_challenge'); assert.equal(q.get('callback_url'), `http://localhost:${PORT}/openrouter/callback`); return B + '/openrouter/callback?' + new URLSearchParams({ code, state: q.get('state') }); }, take = async () => (await post('/ai/openrouter/take')).json();
    let u = await go('good'); assert.equal((await take()).wait, true); assert.equal((await fetch(B + '/openrouter/callback?code=good&state=made-up')).status, 400);
    const r = await fetch(u); assert.equal(r.status, 200); assert.ok(!(await r.text()).includes('sk-or')); assert.equal((await fetch(u)).status, 400, 'works once');
    assert.equal((await take()).key, 'sk-or-pretend'); assert.ok(!(await take()).key, 'handed over once'); assert.ok(!fs.readFileSync(conf, 'utf8').includes('sk-or'));
    await fetch(await go('bad')); assert.match((await take()).err, /did not finish/);
  }
};
let bad = 0; await up();
for (const [name, t] of Object.entries(tests)) { try { await t(); console.log('PASS', name); } catch (e) { bad++; console.log('FAIL', name, '\n', e); } }
await down(); service.close(); service.closeAllConnections(); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {}
process.exit(bad ? 1 : 0);

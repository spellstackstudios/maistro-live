// Maistro's API: other programs use Maistro the way you do. Two doors, the same actions and the same key:
//   http://127.0.0.1:8787/api   plain web calls (GET /api lists every action, POST /api/<name> runs one)
//   http://127.0.0.1:8787/mcp   an MCP server for AI apps such as Claude Code, Codex and Cursor
// Most actions run in the open Maistro page, because your projects, jobs and settings live there. The page asks for work here (pagePoll).
// The API key opens these two doors only. It cannot answer "Allow", and the page refuses a short list of things that are yours to decide.
import crypto from 'node:crypto';

const MCP_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
// "string! What to build" -> JSON Schema. Types: string, number, boolean, object, array, or a|b|c. The ! means it must be there.
export function schema(args = {}) {
  const properties = {}, required = [];
  for (const [k, v] of Object.entries(args)) {
    const [, t, must, about] = /^(\S+?)(!?)(?:\s+([\s\S]*))?$/.exec(v), p = t.includes('|') ? { type: 'string', enum: t.split('|') } : t === 'array' ? { type: 'array', items: {} } : { type: t };
    if (about) p.description = about; properties[k] = p; if (must) required.push(k);
  }
  return { type: 'object', properties, ...(required.length ? { required } : {}) };
}
export function wrongArgs(act, a) {
  const s = schema(act.args);
  for (const k of s.required || []) if (a[k] === undefined || a[k] === '') return `"${k}" is missing. ${s.properties[k].description || ''}`.trim();
  for (const k of Object.keys(a)) {
    const p = s.properties[k]; if (!p) return `There is no "${k}" here. Use: ${Object.keys(s.properties).join(', ') || 'nothing'}`;
    if (p.enum && !p.enum.includes(String(a[k]))) return `"${k}" must be one of: ${p.enum.join(', ')}`;
    if (p.type === 'number' && typeof a[k] === 'string' && a[k].trim() && !isNaN(a[k])) a[k] = +a[k];
    if (p.type === 'boolean' && /^(true|false)$/.test(a[k])) a[k] = a[k] === 'true' || a[k] === true;
    const t = Array.isArray(a[k]) ? 'array' : typeof a[k]; if (p.type !== t) return `"${k}" must be ${p.type === 'object' ? 'an object' : p.type === 'array' ? 'a list' : 'a ' + p.type}`;
  }
  return '';
}

// own: actions the bridge does by itself { name: { about, args, ro, run } }. open(): opens the Maistro page. known/remember: the page's list from last time.
export function createApi({ own, open, known, remember, rev, instructions, file }) {
  const CALLS = new Map(), LOG = []; let page = null, acts = known() || [], waiters = [];
  const on = () => !!page && (!!page.hold || Date.now() - page.seen < 15000);
  const list = () => [...Object.entries(own).map(([name, a]) => ({ name, about: a.about, args: a.args || {}, ro: !!a.ro })), ...acts];
  const give = () => { if (page.hold && page.q.length) { const h = page.hold; page.hold = null; h(page.q.splice(0)); } };

  function poll(b, res, send) {
    if (!page || page.id !== b.id) { if (page && page.hold) page.hold([], true); page = { id: b.id, q: page ? page.q : [] }; }
    const me = page; me.seen = Date.now();
    if (Array.isArray(b.acts) && JSON.stringify(b.acts) !== JSON.stringify(acts)) { acts = b.acts.filter(a => a && /^[a-z_]{2,40}$/.test(a.name) && !own[a.name]); remember(acts); }
    if (me.hold) me.hold([]);
    const h = (calls, gone) => { clearTimeout(t); send({ calls, gone: !!gone }); }, t = setTimeout(() => { if (me.hold === h) { me.hold = null; h([]); } }, 20000);
    me.hold = h; res.on('close', () => { clearTimeout(t); if (me.hold === h) me.hold = null; me.seen = Date.now(); });
    waiters.splice(0).forEach(f => f()); give();
  }
  function result(b) { const c = CALLS.get(b.call); if (c) { CALLS.delete(b.call); b.ok ? c.ok(b.result) : c.no(new Error(String(b.result || 'That did not work.'))); } return { ok: !!c }; }
  async function inPage(name, args) {
    if (!on()) {
      if (!open()) throw Object.assign(new Error('The Maistro window is not open. Open it and try again.'), { code: 503 });
      await new Promise(r => { waiters.push(r); setTimeout(r, 30000); });
      if (!on()) throw Object.assign(new Error('Maistro\'s window did not open in time. Open it and try again.'), { code: 503 });
    }
    const id = crypto.randomUUID(), ms = Math.max(330, (+args.wait || 0) + 60) * 1000;
    return new Promise((ok, no) => {
      const t = setTimeout(() => { CALLS.delete(id); no(new Error('Maistro took too long to answer.')); }, ms), end = f => v => { clearTimeout(t); f(v); };
      CALLS.set(id, { ok: end(ok), no: end(no) }); page.q.push({ id, name, args }); give();
    });
  }
  async function call(name, args, via) {
    args = args && typeof args === 'object' && !Array.isArray(args) ? { ...args } : {};
    const act = list().find(a => a.name === name), note = { t: Date.now(), name, via: String(via || 'a program').slice(0, 60), ok: null }; LOG.unshift(note); LOG.length = Math.min(LOG.length, 40);
    try {
      if (!act) throw Object.assign(new Error(`There is no action called "${name}". ` + (list().length > Object.keys(own).length ? 'GET /api lists them all.' : 'Open Maistro once, so it can tell which actions there are.')), { code: 404 });
      const bad = wrongArgs(act, args); if (bad) throw Object.assign(new Error(bad), { code: 400 });
      const r = own[name] ? await own[name].run(args) : await inPage(name, args); note.ok = true; return r;
    } catch (e) { note.ok = false; note.why = e.message.slice(0, 200); throw e; }
  }

  const json = (s, h, o, code = 200, more) => { s.writeHead(code, { ...h, ...more, 'Content-Type': 'application/json' }); s.end(JSON.stringify(o ?? null)); };
  function openapi(base) {
    const paths = {};
    for (const a of list()) paths['/api/' + a.name] = { post: { operationId: a.name, summary: a.about, requestBody: { content: { 'application/json': { schema: schema(a.args) } } }, responses: { 200: { description: 'What happened' }, 400: { description: 'Something is wrong with the request' } } } };
    return { openapi: '3.1.0', info: { title: 'Maistro', version: rev() }, servers: [{ url: base }], security: [{ key: [] }], components: { securitySchemes: { key: { type: 'http', scheme: 'bearer' } } }, paths };
  }
  async function http(rq, s, u, h, body) {
    const name = u.pathname.slice(5).replace(/\/$/, ''), via = /^(curl|python|node|PowerShell|Mozilla)/i.exec(rq.headers['user-agent'] || '');
    if (!name) return json(s, h, { maistro: rev(), open: on(), how: 'POST /api/<name> with a JSON body. Every call needs the header Authorization: Bearer <your key>.', actions: list().map(a => ({ name: a.name, about: a.about, args: a.args, ...(a.ro ? { get: true } : {}) })) });
    if (name === 'openapi.json') return json(s, h, openapi('http://' + rq.headers.host));
    let args = {};
    if (rq.method === 'GET') { const a = list().find(x => x.name === name); if (a && !a.ro) return json(s, h, { error: 'This action changes something, so call it with POST.' }, 405); args = Object.fromEntries(u.searchParams); }
    else if (body.trim()) try { args = JSON.parse(body); } catch { return json(s, h, { error: 'The body is not valid JSON.' }, 400); }
    try {
      const r = await call(name, args, via ? via[1] : 'a program');
      if (r && r.$file) { s.writeHead(200, { ...h, 'Content-Type': r.$file.type }); return s.end(r.$file.data); }
      return json(s, h, r ?? { ok: true });
    } catch (e) { return json(s, h, { error: e.message }, e.code >= 400 && e.code < 600 ? e.code : 422); }
  }
  // MCP over HTTP: one JSON-RPC message in, one JSON answer out.
  let client = 'an AI app';
  async function mcpOne(m) {
    const answer = result => ({ jsonrpc: '2.0', id: m.id, result }), no = (code, message) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } });
    if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return m && (m.result || m.error) ? null : no(-32600, 'Not a JSON-RPC 2.0 message');
    if (m.id === undefined) return null; // a notification needs no answer
    const p = m.params || {};
    if (m.method === 'initialize') { client = String((p.clientInfo && (p.clientInfo.title || p.clientInfo.name)) || 'an AI app').slice(0, 60); return answer({ protocolVersion: MCP_VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : MCP_VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'maistro', title: 'Maistro', version: rev() }, instructions }); }
    if (m.method === 'ping') return answer({});
    if (m.method === 'tools/list') return answer({ tools: list().map(a => ({ name: a.name, description: a.about, inputSchema: schema(a.args), annotations: { readOnlyHint: !!a.ro, openWorldHint: false } })) });
    if (m.method === 'tools/call') {
      if (!list().some(a => a.name === p.name)) return no(-32602, 'There is no tool called ' + p.name);
      try {
        const r = await call(p.name, p.arguments, client), f = r && r.$file;
        if (f && /^image\//.test(f.type)) return answer({ content: [{ type: 'image', data: f.data.toString('base64'), mimeType: f.type }] });
        if (f) return answer({ content: [{ type: 'text', text: 'Saved as ' + (f.path || file(f.data)) }] });
        return answer({ content: [{ type: 'text', text: typeof r === 'string' ? r : JSON.stringify(r ?? { ok: true }, null, 1) }] });
      } catch (e) { return answer({ content: [{ type: 'text', text: e.message }], isError: true }); }
    }
    return no(-32601, 'Maistro does not have ' + m.method);
  }
  async function mcp(rq, s, h, body) {
    if (rq.method !== 'POST') { s.writeHead(405, { ...h, Allow: 'POST' }); return s.end(); }
    let m; try { m = JSON.parse(body); } catch { return json(s, h, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Not valid JSON' } }, 400); }
    const r = Array.isArray(m) ? (await Promise.all(m.slice(0, 50).map(mcpOne))).filter(Boolean) : await mcpOne(m);
    if (!r || (Array.isArray(r) && !r.length)) { s.writeHead(202, h); return s.end(); }
    return json(s, h, r);
  }
  return { poll, result, call, http, mcp, on, list, log: () => LOG };
}

// Services with a sign-in: Otter (your meetings and voice notes) and DeepL (translation and clear writing).
// Each one has an MCP server with the standard OAuth sign-in, so there is no key to copy: the person signs in on the service's own page.
import crypto from 'node:crypto';

export const SERVICES = { otter: { n: 'Otter', url: 'https://mcp.otter.ai/mcp', site: 'otter.ai' }, deepl: { n: 'DeepL', url: 'https://mcp.deepl.com/v1/mcp', site: 'deepl.com' } };
if (process.env.MAISTRO_TEST_SERVICE) for (const s of Object.values(SERVICES)) Object.assign(s, { url: process.env.MAISTRO_TEST_SERVICE, site: '127.0.0.1' });
const b64u = b => Buffer.from(b).toString('base64url');

// C: the saved settings. M: the MCP servers by name. J: fetch that answers { ok, status, body }.
export function createServices({ C, save, M, Mcp, J }) {
  const PENDING = new Map(), BACK = () => `http://127.0.0.1:${C.port}/oauth/callback`;
  // Only talk to the service's own addresses, whatever its answers say.
  const onSite = (s, u) => { const x = new URL(u); if ((x.protocol !== 'https:' && s.site !== '127.0.0.1') || (x.hostname !== s.site && !x.hostname.endsWith('.' + s.site))) throw new Error(s.n + ' pointed to an address that is not its own: ' + x.host); return x.href; };
  const form = (s, u, o) => J(onSite(s, u), { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString() }, 20000);
  function keep(id, l, b) { Object.assign(l, { access: b.access_token, refresh: b.refresh_token || l.refresh || '', exp: Date.now() + (+b.expires_in || 3600) * 1000 }); C.links[id] = l; save(); }

  // An MCP connection that renews its sign-in by itself.
  function linked(id) {
    let busy = null; const s = SERVICES[id];
    return new Mcp({ url: s.url, token: async again => {
      const l = C.links[id]; if (!l || !l.access) throw new Error('not signed in'); if (!again && Date.now() < l.exp - 60000) return l.access;
      busy = busy || (async () => {
        const r = l.refresh ? await form(s, l.token_url, { grant_type: 'refresh_token', refresh_token: l.refresh, client_id: l.client_id, client_secret: l.client_secret, resource: s.url }) : { ok: false, status: 400 };
        if (r.ok && r.body.access_token) return keep(id, l, r.body);
        if (r.status >= 400 && r.status < 500) { l.access = l.refresh = ''; save(); M[id] = new Mcp({}); throw new Error('the sign-in has ended. Sign in again'); }
        throw new Error('could not be reached');
      })().finally(() => { busy = null; });
      await busy; return l.access;
    } });
  }
  // Finds out how the service wants people to sign in, introduces Maistro, and returns the page to open.
  async function start(id) {
    const s = SERVICES[id]; if (!s) throw new Error('There is no such service.');
    const get = async u => { const r = await J(onSite(s, u), { redirect: 'error', headers: { Accept: 'application/json' } }, 12000); return r.ok && r.body && typeof r.body === 'object' ? r.body : null; };
    const hi = await fetch(s.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: '{"jsonrpc":"2.0","id":1,"method":"ping"}', signal: AbortSignal.timeout(12000) }).catch(() => { throw new Error(s.n + ' could not be reached. Check the internet connection.'); });
    const u = new URL(s.url), told = (/resource_metadata="?([^",\s]+)/.exec(hi.headers.get('www-authenticate') || '') || [])[1], well = u.origin + '/.well-known/oauth-protected-resource';
    const res = (told && await get(told)) || await get(well + u.pathname) || await get(well) || {};
    const as = new URL((res.authorization_servers || [])[0] || u.origin), sub = as.pathname.replace(/\/$/, '');
    const meta = await get(as.origin + '/.well-known/oauth-authorization-server' + sub) || await get(as.origin + sub + '/.well-known/openid-configuration');
    if (!meta || !meta.authorization_endpoint || !meta.token_endpoint) throw new Error(s.n + ' did not say how to sign in. Try again later.');
    const scope = (res.scopes_supported || meta.scopes_supported || []).join(' ');
    let l = C.links[id] || {};
    if (!l.client_id || l.back !== BACK() || l.token_url !== meta.token_endpoint) {
      if (!meta.registration_endpoint) throw new Error(s.n + ' does not let new apps connect by themselves.');
      const r = await J(onSite(s, meta.registration_endpoint), { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_name: 'Maistro', redirect_uris: [BACK()], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', ...(scope ? { scope } : {}) }) }, 15000);
      if (!r.ok || !r.body.client_id) throw new Error(s.n + ' did not accept Maistro' + (r.body && r.body.error_description ? ': ' + String(r.body.error_description).slice(0, 200) : '.'));
      l = { client_id: r.body.client_id, client_secret: r.body.client_secret || '', back: BACK() };
    }
    l = { ...l, token_url: meta.token_endpoint };
    const state = b64u(crypto.randomBytes(24)), verifier = b64u(crypto.randomBytes(48)), go = new URL(onSite(s, meta.authorization_endpoint));
    for (const [k, v] of PENDING) if (Date.now() - v.t > 900000) PENDING.delete(k);
    PENDING.set(state, { id, verifier, l, t: Date.now() });
    const ask = { response_type: 'code', client_id: l.client_id, redirect_uri: BACK(), state, code_challenge: b64u(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', scope, resource: s.url };
    for (const [k, v] of Object.entries(ask)) if (v) go.searchParams.set(k, v);
    return { url: go.href };
  }
  // The service sends the person back here with a code.
  async function back(q) {
    const p = PENDING.get(q.get('state') || ''); if (!p) throw new Error('This sign-in is too old. Press Sign in again in Maistro.');
    PENDING.delete(q.get('state')); const s = SERVICES[p.id];
    if (q.get('error') || !q.get('code')) throw new Error(s.n + ' was not connected' + (q.get('error') === 'access_denied' ? ' because access was not allowed.' : '. ' + String(q.get('error_description') || q.get('error') || '').slice(0, 200)));
    const r = await form(s, p.l.token_url, { grant_type: 'authorization_code', code: q.get('code'), redirect_uri: p.l.back, client_id: p.l.client_id, client_secret: p.l.client_secret, code_verifier: p.verifier, resource: s.url });
    if (!r.ok || !r.body.access_token) throw new Error(s.n + ' did not finish the sign-in. Press Sign in again in Maistro.');
    keep(p.id, p.l, r.body); M[p.id] = linked(p.id); await M[p.id].start(); return s.n;
  }
  function stop(id) { if (!SERVICES[id]) throw new Error('There is no such service.'); delete C.links[id]; save(); M[id] = new Mcp({}); return { ok: true }; }
  const list = () => Object.entries(SERVICES).map(([id, s]) => { const l = C.links[id], m = M[id], signed = !!(l && l.access); return { id, name: s.n, signed, ok: m.up, detail: signed ? (m.up ? m.tools.length + ' tools' : m.err) : '', tools: m.tools.map(t => ({ name: t.name, about: t.description, args: t.inputSchema })) }; });
  for (const id in SERVICES) M[id] = C.links[id] && C.links[id].access ? linked(id) : new Mcp({});

  /* What Maistro uses them for. The tools are found by name, because a service can rename or add tools at any time. */
  const said = r => { const t = ((r && r.content) || []).filter(x => x.type === 'text').map(x => x.text).join('\n'); if (r && r.isError) throw new Error(t.slice(0, 300) || 'it answered with an error'); return r && r.structuredContent ? JSON.stringify(r.structuredContent) : t; };
  function use(id, re, fill) {
    const m = M[id], n = SERVICES[id].n; if (!m.up) throw new Error(n + ' is not connected. Sign in under Connect.');
    const t = m.tools.find(x => re.test(x.name)); if (!t) throw new Error(n + ' has no tool for this. It offers: ' + m.tools.map(x => x.name).join(', '));
    const i = t.inputSchema || {}; return m.call(t.name, fill(i.properties || {}, i.required || [])).then(said);
  }
  const call = async (id, tool, args) => { if (!SERVICES[id]) throw new Error('"service" must be otter or deepl.'); if (!M[id].up) throw new Error(SERVICES[id].n + ' is not signed in.'); return said(await M[id].call(tool, args || {})); };
  const pick = (props, re, req) => Object.keys(props).find(k => re.test(k)) || req[0] || Object.keys(props)[0];
  const as = (p, v) => p && p.type === 'array' ? [v] : v;
  const deep = x => Array.isArray(x) && x.some(y => y && typeof y === 'object') ? x : x && typeof x === 'object' ? Object.values(x).map(deep).find(Boolean) : null;

  async function otterFind(q) {
    const t = await use('otter', /search|list/i, (p, req) => { const k = pick(p, /query|^q$|search|keyword|text/i, req); return k ? { [k]: as(p[k], q || '') } : {}; });
    let j; try { j = JSON.parse(t); } catch { return { list: [], text: t }; }
    const l = deep(j); if (!l) return { list: [], text: t };
    return { list: l.map(x => ({ id: String(x.id || x.otid || x.conversation_id || x.speech_id || x.url || ''), title: String(x.title || x.name || 'Untitled'), when: String(x.date || x.created_at || x.start_time || '') })).filter(x => x.id).slice(0, 50), text: '' };
  }
  async function otterText(id) {
    const t = await use('otter', /fetch|transcript|get_?(conversation|speech)/i, (p, req) => { const k = pick(p, /id$|^id|url/i, req); return { [k]: as(p[k], id) }; });
    try { const j = JSON.parse(t); return { title: j.title || '', text: String(j.text || j.transcript || t) }; } catch { return { title: '', text: t }; }
  }
  // DeepL with a key (free or paid), or through the sign-in above. what: translate, or write (clearer wording in the same language).
  async function deepl({ key, text, lang, do: what }) {
    text = String(text || ''); if (!text.trim()) throw new Error('There is no text.'); const tr = what === 'translate';
    if (!key) {
      const t = await use('deepl', tr ? /translate(?!.*(doc|file|lang))/i : /rephrase|improve|correct|write/i, (p, req) => { const k = pick(p, /^texts?$|text/i, req), g = Object.keys(p).find(x => /target/i.test(x)); return { [k]: as(p[k], text), ...(g && lang ? { [g]: lang } : {}) }; });
      try { const j = JSON.parse(t), x = j.translations || j.improvements || j.results || j; return { text: String((Array.isArray(x) ? x.map(y => y.text || y).join('\n') : x.text) || t) }; } catch { return { text: t }; }
    }
    const r = await J(`https://${/:fx$/.test(key) ? 'api-free' : 'api'}.deepl.com/v2/` + (tr ? 'translate' : 'write/rephrase'), { method: 'POST', headers: { Authorization: 'DeepL-Auth-Key ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: [text], ...(lang ? { target_lang: lang } : {}) }) }, 30000);
    if (!r.ok) throw new Error(r.status === 403 ? (tr ? 'DeepL did not accept the key' : 'this DeepL key does not include DeepL Write') : r.status === 456 ? 'the DeepL limit for this month is used up' : 'DeepL ' + (r.status ? 'answered with an error (' + r.status + ')' : 'could not be reached'));
    return { text: (r.body.translations || r.body.improvements).map(x => x.text).join('\n') };
  }
  return { start, back, stop, list, call, otterFind, otterText, deepl };
}

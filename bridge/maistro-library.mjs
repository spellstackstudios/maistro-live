// Maistro's library: everything done in Maistro, kept on this computer, so it can be found again and never has to be paid for twice.
//   item    what you did: jobs, chats, prompts, transcripts, notes, playtests, pages. Searchable, one entry each, by project
//   answer  what an AI answered to exactly the same question, or what was heard in exactly the same sound
//   spent   tokens used and saved, per day
// The AI does not get the whole library. context() picks the few lines that matter for one request, inside a small limit.
// It is one SQLite file (library/library.db). SQLite is part of Node 22.13 and newer, so there is nothing to install.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const tokens = t => Math.ceil(String(t || '').length / 4); // a close enough guess without asking each AI
const KEYS = [/\b(?:sk|gsk|xai|mk|rk|pk)[-_][A-Za-z0-9_-]{16,}/g, /\bAIza[\w-]{20,}/g, /\bgh[pousr]_[A-Za-z0-9]{20,}/g, /\bgithub_pat_\w{20,}/g, /\bBearer\s+[\w.~+/-]{16,}=*/gi, /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}:fx\b/gi, /\b(?:api[_ -]?key|password|passwd|secret|token)\s*[:=]\s*["']?(?=[^\s"',;]*\d)[^\s"',;]{8,}/gi];
export const clean = t => KEYS.reduce((s, re) => s.replace(re, '[key removed]'), String(t ?? ''));
export const norm = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, ' ').replace(/\.(?=\s|$)/g, '').trim();
const COMMON = new Set('the and for with that this from into onto what how why who when where which can could would should please add make build put place create set get give have has are was were will just some any all not but you your our its let want need like also then than them they there here about more one two new now use using und der die das ein eine mit für el la los las con para les des une pour avec'.split(' '));
// lamps and lamp, brighter and bright are the same thing here. Words of four letters and more also find longer ones.
const stem = w => { const s = w.replace(/(?:ing|ers?|est|ed|es|ly|s)$/, ''); return s.length > 3 ? s : w; };
const words = t => [...new Set(norm(t).split(/[ .]/).filter(w => (w.length > 2 || /\d/.test(w)) && !COMMON.has(w)).map(stem))].slice(0, 24);
const has = (list, w) => w.length > 3 ? list.some(x => x.startsWith(w)) : list.includes(w);
const day = t => new Date(t).toLocaleDateString('sv'); // 2026-12-18
const cut = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const KIND = { job: 'built', chat: 'answered', note: 'note', playtest: 'playtest', transcript: 'said', prompt: 'prompt', fact: 'fact' };

// Not async: Maistro.exe loads the bridge with require(), and that cannot wait.
export function openLibrary(dir) {
  const warn = process.emitWarning; process.emitWarning = (w, ...a) => /SQLite/.test(String((w && w.message) || w)) ? undefined : warn.call(process, w, ...a);
  let Db; try { Db = process.getBuiltinModule('node:sqlite').DatabaseSync; } catch { return null; }
  const file = path.join(dir, 'library.db'); fs.mkdirSync(path.join(dir, 'log'), { recursive: true });
  const open = () => {
    const d = new Db(file); try {
    d.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=4000;
      CREATE TABLE IF NOT EXISTS item(id INTEGER PRIMARY KEY, ref TEXT UNIQUE, t INTEGER NOT NULL, project TEXT, root TEXT, kind TEXT NOT NULL, state TEXT DEFAULT '', title TEXT, body TEXT, who TEXT, tokens INTEGER DEFAULT 0, pin INTEGER DEFAULT 0, data TEXT, pic BLOB);
      CREATE INDEX IF NOT EXISTS item_t ON item(t); CREATE INDEX IF NOT EXISTS item_root ON item(root, t);
      CREATE VIRTUAL TABLE IF NOT EXISTS find USING fts5(title, body, content='item', content_rowid='id', tokenize='unicode61 remove_diacritics 2');
      CREATE TRIGGER IF NOT EXISTS item_i AFTER INSERT ON item BEGIN INSERT INTO find(rowid, title, body) VALUES (new.id, new.title, new.body); END;
      CREATE TRIGGER IF NOT EXISTS item_d AFTER DELETE ON item BEGIN INSERT INTO find(find, rowid, title, body) VALUES ('delete', old.id, old.title, old.body); END;
      CREATE TRIGGER IF NOT EXISTS item_u AFTER UPDATE OF title, body ON item BEGIN INSERT INTO find(find, rowid, title, body) VALUES ('delete', old.id, old.title, old.body); INSERT INTO find(rowid, title, body) VALUES (new.id, new.title, new.body); END;
      CREATE TABLE IF NOT EXISTS answer(key TEXT PRIMARY KEY, t INTEGER, last INTEGER, uses INTEGER DEFAULT 0, kind TEXT, who TEXT, text TEXT, tokens INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS gone(ref TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS spent(day TEXT, kind TEXT, calls INTEGER DEFAULT 0, used INTEGER DEFAULT 0, hits INTEGER DEFAULT 0, saved INTEGER DEFAULT 0, PRIMARY KEY(day, kind));`);
    d.prepare('SELECT count(*) n FROM item').get(); return d; } catch (e) { d.close(); throw e; }
  };
  let db; try { db = open(); } catch (e) { // a damaged file is kept next to the new one, never deleted
    for (const x of ['', '-wal', '-shm']) try { fs.renameSync(file + x, file.replace('.db', '.broken-' + Date.now() + '.db') + x); } catch {}
    try { const b = path.join(dir, 'library.copy.db'); if (fs.existsSync(b)) fs.copyFileSync(b, file); db = open(); } catch { return null; }
  }
  const Q = {}, q = sql => Q[sql] || (Q[sql] = db.prepare(sql));
  q('DELETE FROM answer WHERE last < ?').run(Date.now() - 90 * 864e5);
  // A safety copy at every start, and every six hours.
  const copy = path.join(dir, 'library.copy.db'), backup = () => { try { if (!db.prepare('SELECT 1 FROM item LIMIT 1').get()) return; fs.rmSync(copy + '.new', { force: true }); db.prepare('VACUUM INTO ?').run(copy + '.new'); fs.renameSync(copy + '.new', copy); } catch {} };
  backup(); const every = setInterval(backup, 216e5); every.unref();

  let here = { root: '', project: '' };
  const key = r => String(r || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  // ref names the same thing again, so a job that moves from waiting to done stays one entry. Fields that are left out keep their value.
  function save(x) {
    const t = +x.t || Date.now(), v = { project: x.project ?? here.project, root: key(x.root ?? here.root), kind: String(x.kind || 'note').slice(0, 20), state: x.state, title: x.title === undefined ? undefined : clean(cut(x.title, 300)), body: x.body === undefined ? undefined : clean(String(x.body).slice(0, 400000)), who: x.who, tokens: x.tokens, pin: x.pin === undefined ? undefined : x.pin ? 1 : 0, data: x.data === undefined ? undefined : clean(JSON.stringify(x.data)).slice(0, 2000000), pic: x.pic ? Buffer.from(String(x.pic).replace(/^data:[^,]*,/, ''), 'base64') : undefined };
    const old = x.ref && q('SELECT id, data FROM item WHERE ref = ?').get(x.ref);
    if (old) {
      if (x.data !== undefined && old.data) try { v.data = clean(JSON.stringify({ ...JSON.parse(old.data), ...x.data })); } catch {}
      if (x.project === undefined) v.project = undefined; if (x.root === undefined) v.root = undefined; if (!x.kind) v.kind = undefined;
      const ks = Object.keys(v).filter(k => v[k] !== undefined && v[k] !== null); if (ks.length) q(`UPDATE item SET ${ks.map(k => k + ' = ?').join(', ')} WHERE id = ?`).run(...ks.map(k => v[k]), old.id); return old.id;
    }
    if ((!v.title && !v.body) || (x.ref && q('SELECT 1 FROM gone WHERE ref = ?').get(x.ref))) return 0; // what was deleted here stays deleted
    return Number(q('INSERT INTO item(ref, t, project, root, kind, state, title, body, who, tokens, pin, data, pic) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(x.ref || null, t, v.project || '', v.root, v.kind, v.state || '', v.title || cut(v.body, 120), v.body || '', v.who || '', v.tokens || 0, v.pin || 0, v.data ?? null, v.pic ?? null).lastInsertRowid);
  }
  function saveAll({ items = [], log = [], root, project }) {
    if (root !== undefined) here = { root, project: project || '' }; let n = 0;
    db.exec('BEGIN'); try { for (const x of items.slice(0, 2000)) if (save(x)) n++; db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    if (log.length) fs.appendFileSync(path.join(dir, 'log', day(Date.now()) + '.txt'), log.map(l => clean(l).replace(/\r?\n/g, ' ') + '\n').join(''));
    return { saved: n };
  }
  const match = (w, how) => w.map(x => '"' + x.replace(/"/g, '') + '"' + (how === 'AND' || x.length > 3 ? '*' : '')).join(` ${how} `);
  const row = r => ({ id: r.id, t: r.t, project: r.project, kind: r.kind, state: r.state, title: r.title, who: r.who, pin: !!r.pin, tokens: r.tokens, ...(r.pic_ ? { pic: true } : {}), ...(r.bit ? { bit: r.bit } : {}) });
  function search({ text = '', kind = '', root, pin, limit = 40, skip = 0 } = {}) {
    const w = norm(text).split(' ').filter(Boolean).slice(0, 12), c = [], a = []; if (w.length) { c.push('find MATCH ?'); a.push(match(w, 'AND')); } if (kind) { c.push('i.kind = ?'); a.push(kind); } if (root) { c.push('i.root = ?'); a.push(key(root)); } if (pin) c.push('i.pin = 1');
    const from = w.length ? 'find JOIN item i ON i.id = find.rowid' : 'item i', cond = c.length ? ' WHERE ' + c.join(' AND ') : '';
    const list = q(`SELECT i.id, i.t, i.project, i.kind, i.state, i.title, i.who, i.pin, i.tokens, i.pic IS NOT NULL pic_${w.length ? ", snippet(find, 1, '', '', '…', 14) bit" : ''} FROM ${from}${cond} ORDER BY ${w.length ? 'bm25(find, 4, 1), ' : 'i.pin DESC, '}i.t DESC LIMIT ? OFFSET ?`).all(...a, Math.min(200, +limit || 40), +skip || 0).map(row);
    return { list, total: q(`SELECT count(*) n FROM ${from}${cond}`).get(...a).n };
  }
  function read(id) { const r = q('SELECT *, pic IS NOT NULL pic_ FROM item WHERE id = ?').get(+id); if (!r) throw new Error('That entry is not in the library any more.'); let data = null; try { data = JSON.parse(r.data); } catch {} return { ...row(r), body: r.body, data }; }

  // The few earlier things that matter for this request, as short lines. Never longer than max tokens.
  function context({ text = '', root, max = 400, skip = [] } = {}) {
    const rt = key(root ?? here.root), w = words(text), same = norm(text), told = new Set(skip.map(x => norm(cut(x, 300)))), out = [], used = [], seen = new Set(), lim = Math.max(0, Math.min(4000, +max || 0)) * 4; let size = 0;
    const put = r => {
      if (seen.has(r.id) || told.has(norm(r.title)) || (r.kind === 'chat' && norm(r.title) === same)) return; seen.add(r.id);
      let d = {}; try { d = JSON.parse(r.data) || {}; } catch {} const tail = r.kind === 'job' ? cut(d.result || '', 140) + (d.made && d.made.length ? ' (' + cut([].concat(d.made).join(', '), 120) + ')' : '') : r.kind === 'fact' || r.kind === 'note' ? (norm(r.body) === norm(r.title) ? '' : cut(r.body, 260)) : bit(r.body, w, 260);
      const l = `- ${day(r.t)} ${KIND[r.kind] || r.kind}: ${cut(r.title, 120)}${tail ? ' -> ' + tail : ''}`; if (size + l.length > lim) return; size += l.length + 1; out.push(l); used.push(r.id);
    };
    for (const r of q("SELECT * FROM item WHERE pin = 1 AND (root = ? OR root = '') ORDER BY t DESC LIMIT 20").all(rt)) put(r);
    const OK = "state NOT IN ('failed','undone','deleted','waiting','running','rejected','refused') AND kind IN ('job','chat','note','playtest','transcript','fact')";
    if (w.length) {
      const hits = q(`SELECT i.* FROM find JOIN item i ON i.id = find.rowid WHERE find MATCH ? AND (i.root = ? OR i.root = '') AND ${OK} ORDER BY bm25(find, 4, 1) LIMIT 40`).all(match(w, 'OR'), rt);
      const need = w.length > 2 ? 2 : 1; hits.filter(r => { const l = [...new Set(norm(r.title + ' ' + r.body).split(/[ .]/))]; return w.filter(x => has(l, x)).length >= need; }).slice(0, 8).forEach(put);
    }
    for (const r of q(`SELECT * FROM item WHERE root = ? AND kind = 'job' AND ${OK} ORDER BY t DESC LIMIT 3`).all(rt)) put(r);
    return { text: out.join('\n'), ids: used, tokens: tokens(out.join('\n')) };
  }
  // The part of a long text around the words that were asked about.
  function bit(body, w, n) { const t = String(body || '').replace(/\s+/g, ' '), low = t.toLowerCase(), at = w.map(x => low.indexOf(x)).filter(i => i >= 0).sort((a, b) => a - b)[0] || 0, s = Math.max(0, at - 60); return (s ? '…' : '') + cut(t.slice(s), n); }

  const count = (kind, f, n) => { const d = day(Date.now()); q('INSERT OR IGNORE INTO spent(day, kind) VALUES (?, ?)').run(d, kind); q(f === 'used' ? 'UPDATE spent SET calls = calls + 1, used = used + ? WHERE day = ? AND kind = ?' : 'UPDATE spent SET hits = hits + 1, saved = saved + ? WHERE day = ? AND kind = ?').run(Math.round(n) || 0, d, kind); };
  const hash = (...a) => { const h = crypto.createHash('sha256'); for (const x of a) h.update(typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x)).update('\0'); return h.digest('hex'); };
  function recall(k) { const r = q('SELECT * FROM answer WHERE key = ?').get(k); if (!r) return null; q('UPDATE answer SET uses = uses + 1, last = ? WHERE key = ?').run(Date.now(), k); count(r.kind, 'saved', r.tokens); return { text: r.text, who: r.who, t: r.t, tokens: r.tokens }; }
  function keep(k, { kind, who = '', text, tokens: n = 0 }) { if (clean(text) !== text) return; q('INSERT OR REPLACE INTO answer(key, t, last, uses, kind, who, text, tokens) VALUES (?, ?, ?, 0, ?, ?, ?, ?)').run(k, Date.now(), Date.now(), kind, who, text, n); }

  return {
    file, save, saveAll, search, read, context, count, hash, recall, keep, here: () => here,
    pin: (id, on) => { q('UPDATE item SET pin = ? WHERE id = ?').run(on ? 1 : 0, +id); return read(id); },
    remove: id => { const r = q('SELECT ref FROM item WHERE id = ?').get(+id); if (r && r.ref) q('INSERT OR IGNORE INTO gone VALUES (?)').run(r.ref); q('DELETE FROM item WHERE id = ?').run(+id); return { ok: true }; },
    picture: id => { const r = q('SELECT pic FROM item WHERE id = ?').get(+id); return r && r.pic ? Buffer.from(r.pic) : null; },
    stats: () => ({ kinds: Object.fromEntries(q('SELECT kind, count(*) n FROM item GROUP BY kind ORDER BY n DESC').all().map(r => [r.kind, r.n])), projects: q("SELECT project, root, count(*) n, max(t) t FROM item WHERE root <> '' GROUP BY root ORDER BY t DESC LIMIT 60").all().map(r => ({ ...r })), answers: q('SELECT count(*) n FROM answer').get().n, ...q('SELECT coalesce(sum(calls),0) calls, coalesce(sum(used),0) used, coalesce(sum(hits),0) hits, coalesce(sum(saved),0) saved FROM spent').get(), days: q('SELECT day, sum(calls) calls, sum(used) used, sum(hits) hits, sum(saved) saved FROM spent GROUP BY day ORDER BY day DESC LIMIT 30').all().map(r => ({ ...r })), bytes: ['', '-wal'].reduce((n, x) => { try { return n + fs.statSync(file + x).size; } catch { return n; } }, 0), file }),
    forgetAnswers: () => { q('DELETE FROM answer').run(); return { ok: true }; },
    all: () => q('SELECT id, t, project, root, kind, state, title, body, who, tokens, pin, data FROM item ORDER BY t').all().map(r => { let data = null; try { data = JSON.parse(r.data); } catch {} return { ...r, when: new Date(r.t).toISOString(), data }; }),
    close: () => { clearInterval(every); db.close(); }
  };
}

/* ---------- shorter words for the AI: the same facts, fewer tokens ---------- */
// A level as lines instead of JSON. Turned and scaled things say so, the rest stays short.
export function levelText(l) {
  if (!l || !Array.isArray(l.things)) return JSON.stringify(l);
  const n = a => (a || []).map(v => Math.round(v * 10) / 10).join(','), known = new Set(['name', 'type', 'class', 'at', 'size', 'rotate', 'scale']);
  const line = r => [r.name, r.type || r.class || '', n(r.at), n(r.size), ...(r.rotate && r.rotate.some(v => v) ? ['rotate ' + n(r.rotate)] : []), ...(r.scale && r.scale.some(v => v !== 1) ? ['scale ' + n(r.scale)] : []), ...Object.keys(r).filter(k => !known.has(k) && r[k] !== null && r[k] !== '' && r[k] !== false).map(k => k + ' ' + (typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]))].join(' | ');
  const rest = Object.keys(l).filter(k => !['things', 'level', 'count', 'kinds', 'more', 'selected', 'camera'].includes(k));
  return `Level "${l.level || ''}", ${l.count} things` + (l.kinds ? ' (' + Object.entries(l.kinds).map(([k, v]) => k + ' ' + v).join(', ') + ')' : '') + (l.selected && l.selected.length ? '\nSelected: ' + l.selected.join(', ') : '') + (l.camera ? '\nCamera: at ' + n(l.camera.at) + ', yaw ' + l.camera.yaw + ', pitch ' + l.camera.pitch : '') + rest.map(k => '\n' + k + ': ' + JSON.stringify(l[k])).join('') + '\nname | type | at x,y,z | size x,y,z\n' + l.things.map(line).join('\n') + (l.more ? `\n(${l.more} more are not listed. Use look with find.)` : '');
}
// What one step gave back. Names the AI chose itself are not repeated.
export function resultText(tool, args, r, max = 4000) {
  if (tool === 'look') { const t = levelText(r); return t.length > max ? t.slice(0, t.lastIndexOf('\n', max)) + '\n(cut off here. Use look with find.)' : t; }
  const gave = (args.items || [args]).map(x => x.name);
  for (const k of ['added', 'changed']) if (r && Array.isArray(r[k]) && r[k].length > 2 && JSON.stringify(r[k]) === JSON.stringify(gave)) r = { ...r, [k]: 'all ' + gave.length + ', with the names you gave' };
  return JSON.stringify(r ?? null).slice(0, max);
}
export const resultsText = res => res.map((r, i) => `${i + 1}. ${r.tool} ${r.ok ? 'worked' : r.partly ? 'worked only in part: ' + r.error : 'FAILED: ' + r.error}${r.result && !['null', '{}', '{"ok":true}'].includes(r.result) ? '\n' + r.result : ''}`).join('\n');

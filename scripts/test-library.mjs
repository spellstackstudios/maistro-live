// The library: keeps everything once, finds it again, gives the AI only what matters, and never keeps a key.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { openLibrary, levelText, resultText } from '../bridge/maistro-library.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maistro library ')), ok = t => console.log('PASS ' + t), A = 'C:\\Games\\Harbor', B = 'C:/Games/Other';
let L = await openLibrary(dir);
try {
  L.saveAll({ root: A, project: 'Harbor', items: [
    { ref: 'job:1', kind: 'job', state: 'waiting', title: 'Add 12 amber lamps on the dock posts', body: 'Add 12 amber lamps' },
    { ref: 'note:1', root: '', project: '', kind: 'note', title: 'Lamps must never be brighter than 300 lumens', body: 'Lamps must never be brighter than 300 lumens' },
    { kind: 'chat', title: 'Which engine?', body: 'Use this key sk-abcdefghijklmnopqrstuvwx and password: hunter2000' },
    { root: B, project: 'Other', kind: 'job', state: 'done', title: 'Add lamps in the cave', body: 'cave lamps' }, { kind: 'fact', title: 'The player is called Mira', body: 'The player is called Mira', pin: 1 }] });
  L.save({ ref: 'job:1', state: 'done', tokens: 900, data: { result: 'Added 12 lamps', steps: [{ tool: 'add' }] } }); L.save({ ref: 'job:1', data: { result: 'Added 12 amber lamps' }, pic: 'data:image/jpeg;base64,AAAA' });
  const r = L.search({ text: 'amber lamp', root: 'c:/games/harbor/' }); assert.equal(r.total, 1); const j = L.read(r.list[0].id);
  assert.deepEqual([j.state, j.tokens, j.data.result, j.data.steps.length, j.pic, L.picture(j.id).length], ['done', 900, 'Added 12 amber lamps', 1, true, 3]); assert.equal(L.search({}).total, 5); ok('every entry is kept once, updated and found again');
  assert.ok(!/abcdefghij|hunter2000/.test(JSON.stringify(L.all()))); ok('keys and passwords are not kept');
  const c = L.context({ text: 'How bright may a lamp be?', root: A }); assert.match(c.text, /Mira/); assert.match(c.text, /300 lumens/); assert.match(c.text, /12 amber lamps/); assert.doesNotMatch(c.text, /cave/);
  for (let i = 0; i < 300; i++) L.save({ kind: 'job', state: 'done', title: 'Lamp number ' + i + ' ' + 'x'.repeat(90), body: 'lamp' }); assert.ok(L.context({ text: 'bright lamp', root: A, max: 200 }).tokens <= 200); assert.equal(L.context({ text: 'lamp', root: A, max: 0 }).text, ''); ok('the AI gets what matters from this project, inside the limit');
  assert.doesNotMatch(L.context({ text: 'amber lamps', root: A, skip: ['Add 12 amber lamps on the dock posts'] }).text, /12 amber/); L.save({ ref: 'job:1', state: 'undone' }); assert.doesNotMatch(L.context({ text: 'amber lamps dock posts', root: A, max: 4000 }).text, /12 amber/); ok('nothing is said twice, and undone work is not told');
  const k = L.hash('chat', ['Claude'], [{ role: 'user', content: 'hi' }]); assert.equal(L.recall(k), null); L.keep(k, { kind: 'chat', who: 'Claude', text: 'Hello', tokens: 40 }); assert.equal(L.recall(k).text, 'Hello'); assert.deepEqual([L.stats().saved, L.stats().hits], [40, 1]); assert.notEqual(k, L.hash('chat', ['Grok'], [{ role: 'user', content: 'hi' }])); ok('the same question is answered without an AI, and the savings are counted');
  L.remove(j.id); L.save({ ref: 'job:1', kind: 'job', title: 'Add 12 amber lamps', body: 'x' }); assert.equal(L.search({ text: 'amber' }).total, 0); ok('what the person deletes stays deleted');
  const t = levelText({ level: 'Main', count: 2, things: [{ name: 'Crate', type: 'StaticMeshActor', at: [1, 2, 3], size: [9, 9, 9], rotate: [0, 0, 45] }, { name: 'Lamp', type: 'PointLight', at: [0, 0, 5], brightness: 120 }], more: 4 }); for (const x of ['Crate | StaticMeshActor | 1,2,3 | 9,9,9 | rotate 0,0,45', 'Lamp | PointLight | 0,0,5 |  | brightness 120', '4 more']) assert.ok(t.includes(x), x);
  assert.match(resultText('add', { items: [{ name: 'a' }, { name: 'b' }, { name: 'c' }] }, { added: ['a', 'b', 'c2'] }), /c2/); ok('the short level text loses nothing');
  L.close(); L = await openLibrary(dir); assert.ok(L.search({}).total > 300); L.close(); for (const x of ['-wal', '-shm']) fs.rmSync(path.join(dir, 'library.db' + x), { force: true }); fs.writeFileSync(path.join(dir, 'library.db'), 'this is not a database'.repeat(400));
  L = await openLibrary(dir); assert.ok(L.search({}).total > 0); assert.ok(fs.readdirSync(dir).some(f => f.startsWith('library.broken-'))); ok('it survives a restart, and a damaged file is replaced by the daily copy');
} finally { try { L.close(); } catch {} fs.rmSync(dir, { recursive: true, force: true }); }

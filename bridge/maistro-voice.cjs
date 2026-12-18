// Speech for Maistro, made on this computer: text to speech with Kokoro, speech to text with Whisper. No account, no key, nothing is sent away.
// The parts are downloaded the first time they are needed. Each file has a fixed version and is checked against the SHA-256 below.
// The bridge uses the functions at the end. The models run in a second process (this same file), so they never slow the bridge down.
// Credits: Kokoro-82M and kokoro-js (Apache 2.0), Whisper and Transformers.js (Apache 2.0), ONNX Runtime (MIT), phonemizer.js with eSpeak NG (GPL 3).
'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), { spawn } = require('node:child_process');
const DIR = process.env.MAISTRO_VOICE || path.join(__dirname, 'voice');
const FROM = { U: 'https://unpkg.com/', K: 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/', W: 'https://huggingface.co/onnx-community/whisper-base/resolve/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/' };
// [file on disk, where it comes from, bytes, SHA-256]
const FILES = {
  engine: [
    ['node_modules/onnxruntime-common/backend-impl.js', 'U/onnxruntime-common@1.21.0/dist/cjs/backend-impl.js', 5608, '3d25321895995f7e9480570b9a88f121049adf152e1829d0ecb11218da02d487'],
    ['node_modules/onnxruntime-common/backend.js', 'U/onnxruntime-common@1.21.0/dist/cjs/backend.js', 433, '325aaee7a2649ea27629666f3ca01c0d80b9751e704ce502e43a8352390749b4'],
    ['node_modules/onnxruntime-common/env-impl.js', 'U/onnxruntime-common@1.21.0/dist/cjs/env-impl.js', 969, '35cd8cac33973538eab471b68622c86c35a6896f4307d1a74c9ca0eda7abbac6'],
    ['node_modules/onnxruntime-common/env.js', 'U/onnxruntime-common@1.21.0/dist/cjs/env.js', 366, '22c7647f8ca1c1b83b437a92b95fee1457fcb72866fa029616b8f146dc609be8'],
    ['node_modules/onnxruntime-common/index.js', 'U/onnxruntime-common@1.21.0/dist/cjs/index.js', 1955, 'd7dd6cc9790e87299099fcd1b0ccb4969c01591d7eec0383a1c64dbea133dd1a'],
    ['node_modules/onnxruntime-common/inference-session-impl.js', 'U/onnxruntime-common@1.21.0/dist/cjs/inference-session-impl.js', 8574, 'c22095b969a6e4e7c3f0c4361b903f32d343ee6a91c92dd3ebdefe94dc0cf54f'],
    ['node_modules/onnxruntime-common/inference-session.js', 'U/onnxruntime-common@1.21.0/dist/cjs/inference-session.js', 467, '458be26f316c5068d32a56ddbc30ca0aa687c636e079b3d161a69f0f14a683f1'],
    ['node_modules/onnxruntime-common/onnx-model.js', 'U/onnxruntime-common@1.21.0/dist/cjs/onnx-model.js', 211, '667f5fdac4b6df25e17f8a864d4dc619507f541f9fa0aafb6d3572fcca1e25e5'],
    ['node_modules/onnxruntime-common/onnx-value.js', 'U/onnxruntime-common@1.21.0/dist/cjs/onnx-value.js', 211, '8446854766f4955ce438a7338216f49223767ecc508bb502b73a3dc1a1f1998e'],
    ['node_modules/onnxruntime-common/tensor-conversion-impl.js', 'U/onnxruntime-common@1.21.0/dist/cjs/tensor-conversion-impl.js', 8153, 'c99276518d66de5826798a3c488166ed827fcd0db2372ca3ace06338cef27e5a'],
    ['node_modules/onnxruntime-common/tensor-conversion.js', 'U/onnxruntime-common@1.21.0/dist/cjs/tensor-conversion.js', 218, '28cc462d4a9ea556ecc86c0e6d16a51d61b58d5bc5b4b7b48976b14bc8035bdc'],
    ['node_modules/onnxruntime-common/tensor-factory-impl.js', 'U/onnxruntime-common@1.21.0/dist/cjs/tensor-factory-impl.js', 11656, 'a3204838a2c14416e4e61c968dc17c663ab3c9b8b2c4a8b7f2a1c5b06e3e5173'],
    ['node_modules/onnxruntime-common/tensor-factory.js', 'U/onnxruntime-common@1.21.0/dist/cjs/tensor-factory.js', 215, '13b8d735350b828a49bda8aeec50b1dac888cf42268006efc4312f50a88b6906'],
    ['node_modules/onnxruntime-common/tensor-impl-type-mapping.js', 'U/onnxruntime-common@1.21.0/dist/cjs/tensor-impl-type-mapping.js', 2995, '333110edbbffdb7575ea340cb341bcaf691862d6594a649db28097f7d8cb19b7'],
    ['node_modules/onnxruntime-common/tensor-impl.js', 'U/onnxruntime-common@1.21.0/dist/cjs/tensor-impl.js', 16458, '11645352ba5d08971344717d3339f86aac560f84f29229b2ebe07f1ec8aa8905'],
    ['node_modules/onnxruntime-common/tensor-utils-impl.js', 'U/onnxruntime-common@1.21.0/dist/cjs/tensor-utils-impl.js', 2213, 'e7b1db989d33d54bdd1807b080a0989ff0b10d5f7dd8c93b92bbf293103aa4d5'],
    ['node_modules/onnxruntime-common/tensor-utils.js', 'U/onnxruntime-common@1.21.0/dist/cjs/tensor-utils.js', 213, 'd3f577e90dc2257c72ac728e5e6355c34af0342d971158d9f22b69d22aa97b8d'],
    ['node_modules/onnxruntime-common/tensor.js', 'U/onnxruntime-common@1.21.0/dist/cjs/tensor.js', 393, '9097114de356750f36f28776fa6ccd08d13694f0f9aac9e7669c30b6c43153f7'],
    ['node_modules/onnxruntime-common/trace.js', 'U/onnxruntime-common@1.21.0/dist/cjs/trace.js', 1783, 'f7b21eb2aa4c44bf85274c58b803ae49689a929911e103297fb26220e39e11e6'],
    ['node_modules/onnxruntime-common/type-helper.js', 'U/onnxruntime-common@1.21.0/dist/cjs/type-helper.js', 212, '7f786da8d2a611ad751c70a74edf4d9acfccd26be8e5c6b1cb730f982892bf32'],
    ['node_modules/onnxruntime-common/version.js', 'U/onnxruntime-common@1.21.0/dist/cjs/version.js', 361, 'e6d53dc54d8afbb5330bac1dfd244ca3ee41538cb9f878b8599a9063f194a2d6'],
    ['node_modules/onnxruntime-node/dist/backend.js', 'U/onnxruntime-node@1.21.0/dist/backend.js', 4013, '35e464b195c0e9d32c6c789664f83e6104b2eacb19cbe342c7fa7da0b163db41'],
    ['node_modules/onnxruntime-node/dist/binding.js', 'U/onnxruntime-node@1.21.0/dist/binding.js', 1507, '266a182fa5802f8f76c93979663eb572e0164577f4f59bd70bbb92c4accb83aa'],
    ['node_modules/onnxruntime-node/dist/index.js', 'U/onnxruntime-node@1.21.0/dist/index.js', 1602, '019eb02133b94b1f7fdf2d89eb93b590ce1288d271f7b280647fb3978e6391fa'],
    ['node_modules/onnxruntime-node/dist/version.js', 'U/onnxruntime-node@1.21.0/dist/version.js', 361, 'e6d53dc54d8afbb5330bac1dfd244ca3ee41538cb9f878b8599a9063f194a2d6'],
    ['node_modules/onnxruntime-node/bin/napi-v3/win32/x64/onnxruntime.dll', 'U/onnxruntime-node@1.21.0/bin/napi-v3/win32/x64/onnxruntime.dll', 16021504, 'cf96b2b7de5328adafe79f9b1d818abdc04931cbcb39c6a6c9ae2ddc872ef63b'],
    ['node_modules/onnxruntime-node/bin/napi-v3/win32/x64/onnxruntime_binding.node', 'U/onnxruntime-node@1.21.0/bin/napi-v3/win32/x64/onnxruntime_binding.node', 280632, '05c102e658b33f0d8294b11ded5a53d4c3266182cf27eee60742e42ddf5c9462'],
    ['node_modules/@huggingface/transformers/index.js', 'U/@huggingface/transformers@3.8.1/dist/transformers.node.min.cjs', 426274, '3e2c516de6718c30ecd9798e611cdf519be133e964936c51d46ac2e044e1aab9']
  ],
  say: [
    ['node_modules/phonemizer/index.js', 'U/phonemizer@1.2.1/dist/phonemizer.cjs', 1322383, '24d24f118e44dc60af797881617415be24d84de53c1fc1a8f7f9974ab52531cc'],
    ['kokoro/kokoro.js', 'U/kokoro-js@1.2.1/dist/kokoro.cjs', 10967, '689a92b6168b56f19b0bebf795371803807073835e3b39110a530d143ad4052d'],
    ['models/kokoro/config.json', 'K/config.json', 44, 'df34b4f930b23447cd4dc410fabfb42eb3f24e803e6c3f97d618fb359380a36f'],
    ['models/kokoro/tokenizer.json', 'K/tokenizer.json', 3497, '77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34'],
    ['models/kokoro/tokenizer_config.json', 'K/tokenizer_config.json', 113, 'be1cb066d6ef6b074b3f15e6a6dd21ac88ff3cdaedf325f0aaed686c70f75d20'],
    ['models/kokoro/onnx/model_q4.onnx', 'K/onnx/model_q4.onnx', 305215966, '04cf570cf9c4153694f76347ed4b9a48c1b59ff1de0999e6605d123966b197c7']
  ],
  hear: [
    ['models/whisper/config.json', 'W/config.json', 2243, 'f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b'],
    ['models/whisper/generation_config.json', 'W/generation_config.json', 3832, '61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0'],
    ['models/whisper/preprocessor_config.json', 'W/preprocessor_config.json', 339, 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d'],
    ['models/whisper/tokenizer.json', 'W/tokenizer.json', 2480466, '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566'],
    ['models/whisper/tokenizer_config.json', 'W/tokenizer_config.json', 282682, '2e036e4dbacfdeb7242c7d4ec4149f4a16e86026048f94d1637e3a8ee9c6a573'],
    ['models/whisper/onnx/encoder_model_quantized.onnx', 'W/onnx/encoder_model_quantized.onnx', 23201314, '5862993336bf33acd23736071aae2b32261d3b1b2f37780194460d4ef974dd46'],
    ['models/whisper/onnx/decoder_model_merged_quantized.onnx', 'W/onnx/decoder_model_merged_quantized.onnx', 53693315, 'fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b']
  ]
};
const VOICES = {
  af_alloy: 'c4a6b876047fd7fb472edf4ebd63cfac7c3b958a7cae7c106e8f038ca6308c45',
  af_aoede: '4a004c33430762e2461eedb2013fad808ef4ab3121f5300f554476caf58d8361',
  af_bella: 'f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b',
  af_heart: 'd583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b',
  af_jessica: 'a240a5e3c15b43563d6e923bdca8ef5613a23471d9b77653694012435df23bd8',
  af_kore: '9be5221b6a941c04b561959b8ff0b06e809444dcc4ab7e75a7b23606f691819e',
  af_nicole: 'cd2191ab31b914ed7b318416b0e4440fdf392ddad9106a060819aa600a64f59a',
  af_nova: '18778272caa0d0eebaea251c35fd635f038434f9eee5e691d02a174bd328414f',
  af_river: '00a2bcf82b1d86e8f19902ede58c65ccf6c0e43b44b7d74fad54e5d8933c9c30',
  af_sarah: '4409fbc125afabacc615d94db5398d847006a737b0247d6892b7a9a0007a2f0a',
  af_sky: '4435255c9744f3f31659e0d714ab7689bf65d9e77ec1cce060f083912614f0b9',
  am_adam: '162b035ed91cfc48b6046982184c645f72edcdd1b82843347f605d7bf7b15716',
  am_echo: '3968b92c3c4cd1c4416dbded36c13eaa388a90d5788d02a13e4d781f5f8cf3c3',
  am_eric: 'e8b5be17edd1e3636901ce7598baafe2dc8dd8ff707a0c23bf9e461add7e2832',
  am_fenrir: 'c27989f741f7ee34d273a39d8a595cc0837d35f5ced9a29b7cc162614616df43',
  am_liam: '52403be32fd047c6a44517cb0bcd6b134f2a18baa73e70ef41651e0eab921ade',
  am_michael: '1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1',
  am_onyx: 'da5d135b424164916d75a68ffb4c2abce3d7d5ccc82dd1ee6cf447ce286145e6',
  am_puck: 'fcf73c989033e9233e0b98713eca600c8c74dcc1614b37009d5450ff4a2274a0',
  am_santa: '61150cf726ab6c5ed7a99f90a304f91f5a72c00c592e89ec94e5df11c319227a',
  bf_alice: '08afa6ba24da61ea5e8efa139e5aadc938d83f0a6da5a900adaf763ac1da5573',
  bf_emma: '669fe0647f9dd04fcab92f1439a40eeb4c8b4ab1f82e4996fe3d918ce4a63b73',
  bf_isabella: '3754352c4aaa46d17f27654ab7518d65b62ad6163a0f55a5f4330c2da2c4e94f',
  bf_lily: '5e0ee32ebe64a467124976b14e69590746f1c4ce41a12b587a50c862edfea335',
  bm_daniel: '6b3194bbceffb746733cbc22c8f593dd44e401a71d53895a2dca891bc595a1e8',
  bm_fable: 'f889083196807b4adb15e9204252165f503b8d33d3982e681c52443c49d798f1',
  bm_george: 'c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc',
  bm_lewis: 'b8f671cef828c30e66fdf0b0756a76bba58f6bb3398cbbf27058642acbcedb97'
};
const OWN = { // small files that only tie the parts together
  'node_modules/onnxruntime-node/package.json': '{"name":"onnxruntime-node","main":"dist/index.js"}',
  'node_modules/sharp/index.js': 'module.exports = function () {}; // for pictures, which Maistro does not use here\n'
};
const at = f => path.join(DIR, f), fits = (f, size) => { try { return fs.statSync(at(f)).size === size; } catch { return false; } };
const need = (part, voice) => [...FILES.engine, ...FILES[part], ...(part === 'say' ? [voiceFile(voice)] : [])].filter(([f, , size]) => !fits(f, size));
const voiceOf = v => VOICES[v] ? v : 'af_heart';
const voiceFile = v => { v = voiceOf(v); return ['voices/' + v + '.bin', 'K/voices/' + v + '.bin', 522240, VOICES[v]]; };

/* ---------- download ---------- */
const JOBS = {}; // say / hear -> { done, total, err, promise }
async function get([file, from, size, sha], tick) {
  const url = FROM[from[0]] + from.slice(2), part = at(file) + '.part'; let why;
  for (let i = 0; i < 4; i++) {
    let got = 0; const stop = new AbortController(); let idle;
    try {
      if (i) await new Promise(r => setTimeout(r, 1500 * i));
      fs.mkdirSync(path.dirname(part), { recursive: true });
      const alive = () => { clearTimeout(idle); idle = setTimeout(() => stop.abort(), 45000); }; alive();
      const r = await fetch(url, { signal: stop.signal }); if (!r.ok) throw new Error('the server answered ' + r.status);
      const hash = crypto.createHash('sha256'), out = fs.openSync(part, 'w');
      try { for await (const c of r.body) { alive(); fs.writeSync(out, c); hash.update(c); got += c.length; tick(c.length); } } finally { fs.closeSync(out); }
      if (hash.digest('hex') !== sha) throw new Error('the download was damaged');
      return fs.renameSync(part, at(file));
    } catch (e) { tick(-got); why = e.name === 'AbortError' ? 'the download stopped' : e.message; fs.rmSync(part, { force: true }); } finally { clearTimeout(idle); }
  }
  throw new Error(why);
}
function install(part, voice) {
  if (process.platform !== 'win32' || process.arch !== 'x64') return Promise.reject(new Error('This voice only works on Windows with an Intel or AMD processor.'));
  const key = part === 'say' ? 'say:' + voiceOf(voice) : part, list = need(part, voice); if (!list.length) return Promise.resolve();
  if (JOBS[key] && !JOBS[key].err) return JOBS[key].promise;
  const j = JOBS[key] = { done: 0, total: list.reduce((a, f) => a + f[2], 0), err: '' };
  for (const [f, t] of Object.entries(OWN)) { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), t); }
  return j.promise = (async () => {
    const todo = [...list]; await Promise.all([0, 1, 2, 3, 4, 5].map(async () => { for (let f; (f = todo.shift());) await get(f, n => { j.done += n; }); }));
    delete JOBS[key];
  })().catch(e => { j.err = e.message; throw new Error('The voice could not be downloaded: ' + e.message + '. Check the internet connection and try again.'); });
}

/* ---------- the second process ---------- */
let child = null, idle = null, n = 0; const WAIT = new Map();
function drop(why) { if (child) { const c = child; child = null; try { c.kill(); } catch {} } for (const w of WAIT.values()) w.no(new Error(why)); WAIT.clear(); }
function run(msg, ms) {
  if (!child) {
    const exe = process.env.MAISTRO_EXE, c = child = spawn(exe || process.execPath, exe ? ['--voice'] : [__filename], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], serialization: 'advanced', windowsHide: true, env: { ...process.env, MAISTRO_VOICE: DIR, MAISTRO_VOICE_RUN: '1' } });
    let err = ''; c.stderr.on('data', d => { err = (err + d).slice(-2000); });
    c.on('message', m => { const w = WAIT.get(m.id); if (!w) return; WAIT.delete(m.id); m.err ? w.no(new Error(m.err)) : w.ok(m); });
    c.on('error', e => { if (child === c) drop('The voice could not start: ' + e.message); });
    c.on('exit', () => { if (child === c) drop('The voice stopped. ' + (err.trim().split('\n').pop() || '').slice(0, 200)); });
  }
  clearTimeout(idle); idle = setTimeout(() => { if (!WAIT.size) drop(''); }, 600000); idle.unref(); // gives the memory back after ten quiet minutes
  const id = ++n, c = child;
  return new Promise((ok, no) => { const t = setTimeout(() => { if (WAIT.delete(id)) { no(new Error('The voice took too long.')); if (child === c) drop('The voice took too long.'); } }, ms); WAIT.set(id, { ok: v => { clearTimeout(t); ok(v); }, no: e => { clearTimeout(t); no(e); } }); c.send({ ...msg, id }); });
}
// What you see on the screen is not always what should be read out.
const spoken = t => String(t).replace(/```[\s\S]*?```/g, ' (code) ').replace(/https?:\/\/\S+/g, 'link').replace(/^\s*(?:#{1,6}|[-*>\u2022]|\d+[.)])\s+/gm, '').replace(/[*_`~|#]+/g, ' ').replace(/([^.!?:;,\s])[ \t]*\n+/g, '$1. ').replace(/\s+/g, ' ').trim();
// Kokoro reads up to about 30 seconds at a time, so long text goes in sentence by sentence.
function pieces(t, max = 280) {
  const out = []; let cur = '';
  for (let s of t.match(/[^.!?]+[.!?]*["')\]]*\s*/g) || []) { while (s.length > max) { let i = Math.max(s.lastIndexOf(', ', max), s.lastIndexOf('; ', max)); if (i < 80) i = s.lastIndexOf(' ', max); if (i < 1) i = max - 1; if (cur) { out.push(cur); cur = ''; } out.push(s.slice(0, i + 1)); s = s.slice(i + 1); } if (cur && cur.length + s.length > max) { out.push(cur); cur = ''; } cur += s; }
  if (cur.trim()) out.push(cur); return out.map(x => x.trim()).filter(x => /[\p{L}\p{N}]/u.test(x));
}
function wav(pcm, rate) { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]); }

module.exports = {
  voices: Object.keys(VOICES), pieces, spoken,
  status(voice) { const f = p => { const key = p === 'say' ? 'say:' + voiceOf(voice) : p, j = JOBS[key], l = need(p, voice); return { ready: !l.length, loading: !!(j && !j.err), done: j ? j.done : 0, total: j ? j.total : l.reduce((a, x) => a + x[2], 0), err: j ? j.err : '' }; }; return { say: f('say'), hear: f('hear'), running: !!child }; },
  install,
  async say({ text, voice, speed }) {
    const list = pieces(spoken(String(text || '').slice(0, 20000))); if (!list.length) throw new Error('There is nothing to read.');
    voice = voiceOf(voice); await install('say', voice); const out = []; let rate = 24000;
    for (const t of list) { const r = await run({ op: 'say', text: t, voice, speed: Math.min(2, Math.max(.5, +speed || 1)) }, 180000); rate = r.rate; if (out.length) out.push(Buffer.alloc(7200)); out.push(Buffer.from(r.pcm)); }
    return wav(Buffer.concat(out), rate);
  },
  // pcm: 16-bit, 16000 a second, one channel
  async hear({ pcm, lang }) { await install('hear'); const r = await run({ op: 'hear', pcm, lang: /^[a-z]{2}/i.test(lang || '') ? lang.slice(0, 2).toLowerCase() : 'en' }, 1800000); return { text: r.text, parts: r.parts }; },
  stop() { drop('stopped'); }
};

if (process.env.MAISTRO_VOICE_RUN && process.send) { // we are the second process
  try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
  const load = require('node:module').createRequire(path.join(DIR, 'x.js')); let tts, asr, q = Promise.resolve();
  const lib = () => { const t = load('@huggingface/transformers'); t.env.allowRemoteModels = false; t.env.allowLocalModels = true; t.env.localModelPath = path.join(DIR, 'models') + path.sep; t.env.useFSCache = false; return t; };
  const ops = {
    async say(m) {
      if (!tts) { lib(); tts = load('./kokoro/kokoro.js').KokoroTTS.from_pretrained('kokoro', { dtype: 'q4', device: 'cpu' }); tts.catch(() => { tts = null; }); }
      const r = await (await tts).generate(m.text, { voice: m.voice, speed: m.speed }), a = r.audio, b = Buffer.alloc(a.length * 2);
      for (let i = 0; i < a.length; i++) { if (a[i] !== a[i]) throw new Error('the voice model gave no sound'); b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(a[i] * 32767))), i * 2); }
      return { pcm: b, rate: r.sampling_rate };
    },
    async hear(m) {
      if (!asr) { asr = lib().pipeline('automatic-speech-recognition', 'whisper', { dtype: 'q8', device: 'cpu' }); asr.catch(() => { asr = null; }); }
      const b = Buffer.from(m.pcm), a = new Float32Array(b.length >> 1); let top = 0; for (let i = 0; i < a.length; i++) { a[i] = b.readInt16LE(i * 2) / 32768; top = Math.max(top, Math.abs(a[i])); }
      if (top < .004) return { text: '', parts: [] }; // silence: Whisper would invent words
      const r = await (await asr)(a, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true, language: m.lang, task: 'transcribe' });
      return { text: String(r.text || '').trim(), parts: (r.chunks || []).map(c => ({ at: c.timestamp[0], text: c.text.trim() })) };
    }
  };
  process.on('message', m => { q = q.then(async () => { let r; try { r = await ops[m.op](m); } catch (e) { r = { err: e.message || String(e) }; } process.send({ ...r, id: m.id }); }); });
  process.on('disconnect', () => process.exit(0));
}

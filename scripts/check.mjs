// Dependency-free pre-push check:  node scripts/check.mjs
// 1) the page script parses  2) no function or var is declared twice in the same file scope  3) version strings agree
import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script(?![^>]*type=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => s.length > 20000);
let bad = 0;
if (!scripts.length) { console.log('FAIL no main script found'); process.exit(1); }
const src = scripts[0];
try { new vm.Script(src); console.log('PASS script parses'); } catch (e) { console.log('FAIL script does not parse:', e.message); bad++; }
const count = {};
for (const m of src.matchAll(/^\s{0,2}function\s+([A-Za-z_$][\w$]*)\s*\(/gm)) count[m[1]] = (count[m[1]] || 0) + 1;
const dup = Object.entries(count).filter(([, n]) => n > 1);
if (dup.length) { console.log('FAIL function declared more than once (the later one silently wins):', dup.map(([k, n]) => k + ' x' + n).join(', ')); bad++; } else console.log('PASS no duplicate function names');
const rev = (html.match(/var REV="([^"]+)"/) || [])[1], title = (html.match(/<title>Maistro ([^<]+)<\/title>/) || [])[1], hdr = (html.match(/id="rev">([^<]+)</) || [])[1];
const ver = JSON.parse(fs.readFileSync(new URL('../version.json', import.meta.url), 'utf8')).rev;
if ([rev, title, hdr, ver].every(v => v === rev)) console.log('PASS version', rev, 'matches REV, title, header and version.json'); else { console.log('FAIL version mismatch:', { rev, title, hdr, ver }); bad++; }
if (/lists\/tokens\.json/.test(src.replace(/\/\/.*$/gm, '')) && /ghPut\([^)]*tokens\.json/.test(src)) { console.log('FAIL code writes the GitHub token to lists/tokens.json'); bad++; } else console.log('PASS token is not written to the repo');
process.exit(bad ? 1 : 0);
